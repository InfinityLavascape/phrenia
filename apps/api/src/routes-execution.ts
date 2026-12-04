import { and, desc, eq, lt } from "drizzle-orm";
import { Hono } from "hono";
import { AddEvidence, CreateSubtask, PomodoroAction, StartPomodoro, UpdateSubtask, UpdateTaskStatus } from "@phrenia/shared";
import { loadProject } from "./access";
import { can } from "./authz";
import type { Db } from "./db";
import { activity, activityReads, branches, commits, evidence, pomodoroSessions, subtasks, taskExecution, taskExecutionEvents, tasks } from "./db/schema";
import { problem, type AppEnv } from "./http";
import { uuidv7 } from "./ids";
import { ensureMainBranch, planOf } from "./planning";

const taskDto = (t: typeof tasks.$inferSelect) => ({
  id: t.id, title: t.title, description: t.description, source: t.source, createdAt: t.createdAt.toISOString(),
});

export function registerExecutionRoutes(app: Hono<AppEnv>, db: Db) {
  const findProject = async (c: any, projectId: string) => loadProject(db, c.get("user").id, projectId);
  const findTask = async (projectId: string, taskId: string) =>
    db.select().from(tasks).where(and(eq(tasks.projectId, projectId), eq(tasks.id, taskId))).limit(1).then((r) => r[0]);

  app.get("/api/v1/projects/:id/execution/tasks", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    const projectId = found.project.id;
    const rows = await db.select({ task: tasks, execution: taskExecution })
      .from(tasks)
      .leftJoin(taskExecution, eq(taskExecution.taskId, tasks.id))
      .where(eq(tasks.projectId, projectId));
    return c.json(rows.map(({ task, execution }) => ({
      task: taskDto(task),
      status: execution?.status ?? "backlog",
      version: execution?.version ?? 1,
      updatedAt: (execution?.updatedAt ?? task.createdAt).toISOString(),
    })));
  });

  app.put("/api/v1/projects/:id/tasks/:tid/status", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot change task status");
    const task = await findTask(found.project.id, c.req.param("tid"));
    if (!task) return problem(c, 404, "Task not found");
    const parsed = UpdateTaskStatus.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid status", parsed.error.issues[0]?.message);
    const ifMatch = c.req.header("if-match")?.replace(/"/g, "");
    if (!ifMatch) return problem(c, 428, "If-Match header required", "Send the execution version");
    const result = await db.transaction(async (tx) => {
      const [current] = await tx.select().from(taskExecution).where(eq(taskExecution.taskId, task.id)).limit(1);
      const version = current?.version ?? 1;
      if (Number(ifMatch) !== version) return { stale: true as const, current, version };
      const now = new Date();
      const [saved] = await tx.insert(taskExecution).values({
        taskId: task.id, projectId: found.project.id, status: parsed.data.status,
        version: current ? version + 1 : 1, updatedAt: now,
      }).onConflictDoUpdate({
        target: taskExecution.taskId,
        set: { status: parsed.data.status, version: version + 1, updatedAt: now },
        setWhere: eq(taskExecution.version, version),
      }).returning();
      if (!saved) {
        const [latest] = await tx.select().from(taskExecution).where(eq(taskExecution.taskId, task.id)).limit(1);
        return { stale: true as const, current: latest, version: latest?.version ?? 1 };
      }
      if ((current?.status ?? "backlog") !== saved.status) {
        const main = await ensureMainBranch(tx, found.project.id, c.get("user").id);
        const [head] = await tx.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
        const plan = await planOf(tx, head!.plan);
        const points = plan[task.id]?.storyPoints;
        await tx.insert(taskExecutionEvents).values({
          id: uuidv7(), projectId: found.project.id, taskId: task.id, userId: c.get("user").id,
          fromStatus: current?.status ?? "backlog", toStatus: saved.status,
          storyPoints: typeof points === "number" ? points : null,
          occurredAt: now,
        });
        await tx.insert(activity).values({
          id: uuidv7(), projectId: found.project.id, kind: "evidence", source: c.get("user").name,
          title: `changed ${task.title} to ${saved.status.replace("_", " ")}`,
          detail: "task status", occurredAt: now,
        });
      }
      return { stale: false as const, saved };
    });
    if (result.stale) return problem(c, 412, "Status changed", "Reload and try again", {
      current: {
        taskId: task.id, status: result.current?.status ?? "backlog", version: result.version,
        updatedAt: (result.current?.updatedAt ?? task.createdAt).toISOString(),
      },
    });
    return c.json({ taskId: task.id, status: result.saved.status, version: result.saved.version, updatedAt: result.saved.updatedAt.toISOString() });
  });

  app.get("/api/v1/projects/:id/tasks/:tid/subtasks", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    if (!await findTask(found.project.id, c.req.param("tid"))) return problem(c, 404, "Task not found");
    const rows = await db.select().from(subtasks).where(and(eq(subtasks.projectId, found.project.id), eq(subtasks.taskId, c.req.param("tid"))));
    rows.sort((a, b) => a.sort - b.sort || a.createdAt.getTime() - b.createdAt.getTime());
    return c.json(rows.map((s) => ({
      id: s.id, taskId: s.taskId, title: s.title, completed: s.completed, estimatedMinutes: s.estimatedMinutes,
      assigneeId: s.assigneeId, sort: s.sort, version: s.version, createdAt: s.createdAt.toISOString(),
    })));
  });

  app.post("/api/v1/projects/:id/tasks/:tid/subtasks", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot add subtasks");
    const task = await findTask(found.project.id, c.req.param("tid"));
    if (!task) return problem(c, 404, "Task not found");
    const parsed = CreateSubtask.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid subtask", parsed.error.issues[0]?.message);
    const existing = await db.select().from(subtasks).where(eq(subtasks.taskId, task.id));
    const [saved] = await db.insert(subtasks).values({
      id: uuidv7(), projectId: found.project.id, taskId: task.id, title: parsed.data.title,
      estimatedMinutes: parsed.data.estimatedMinutes ?? null, sort: existing.length,
    }).returning();
    return c.json({
      id: saved!.id, taskId: task.id, title: saved!.title, completed: false,
      estimatedMinutes: saved!.estimatedMinutes, assigneeId: null, sort: saved!.sort,
      version: saved!.version, createdAt: saved!.createdAt.toISOString(),
    }, 201);
  });

  app.patch("/api/v1/projects/:id/tasks/:tid/subtasks/:sid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot update subtasks");
    const [current] = await db.select().from(subtasks).where(and(
      eq(subtasks.projectId, found.project.id), eq(subtasks.taskId, c.req.param("tid")), eq(subtasks.id, c.req.param("sid")),
    )).limit(1);
    if (!current) return problem(c, 404, "Subtask not found");
    const parsed = UpdateSubtask.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid subtask", parsed.error.issues[0]?.message);
    const ifMatch = c.req.header("if-match")?.replace(/"/g, "");
    if (!ifMatch) return problem(c, 428, "If-Match header required", "Send the subtask version");
    if (Number(ifMatch) !== current.version) return problem(c, 412, "Subtask changed", "Reload and try again");
    const [saved] = await db.update(subtasks).set({ ...parsed.data, version: current.version + 1 })
      .where(eq(subtasks.id, current.id)).returning();
    return c.json({
      id: saved!.id, taskId: saved!.taskId, title: saved!.title, completed: saved!.completed,
      estimatedMinutes: saved!.estimatedMinutes, assigneeId: saved!.assigneeId, sort: saved!.sort,
      version: saved!.version, createdAt: saved!.createdAt.toISOString(),
    });
  });

  app.delete("/api/v1/projects/:id/tasks/:tid/subtasks/:sid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot delete subtasks");
    const deleted = await db.delete(subtasks).where(and(
      eq(subtasks.projectId, found.project.id), eq(subtasks.taskId, c.req.param("tid")), eq(subtasks.id, c.req.param("sid")),
    )).returning();
    if (!deleted.length) return problem(c, 404, "Subtask not found");
    return c.body(null, 204);
  });

  app.get("/api/v1/projects/:id/tasks/:tid/evidence", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    if (!await findTask(found.project.id, c.req.param("tid"))) return problem(c, 404, "Task not found");
    const rows = await db.select().from(evidence).where(and(eq(evidence.projectId, found.project.id), eq(evidence.taskId, c.req.param("tid")))).orderBy(desc(evidence.occurredAt));
    return c.json(rows.map((e) => ({
      id: e.id, taskId: e.taskId, kind: e.kind, text: e.text, occurredAt: e.occurredAt.toISOString(),
      undoable: e.undoable, createdBy: e.createdBy, createdAt: e.createdAt.toISOString(),
    })));
  });

  app.post("/api/v1/projects/:id/tasks/:tid/evidence", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot add evidence");
    if (!await findTask(found.project.id, c.req.param("tid"))) return problem(c, 404, "Task not found");
    const parsed = AddEvidence.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid evidence", parsed.error.issues[0]?.message);
    const now = new Date();
    const [saved] = await db.insert(evidence).values({
      id: uuidv7(), projectId: found.project.id, taskId: c.req.param("tid"), kind: "manual",
      text: parsed.data.text, occurredAt: now, undoable: true, createdBy: c.get("user").id,
    }).returning();
    await db.insert(activity).values({
      id: uuidv7(), projectId: found.project.id, kind: "evidence", source: c.get("user").name,
      title: "added evidence", detail: parsed.data.text, occurredAt: now,
    });
    return c.json({
      id: saved!.id, taskId: saved!.taskId, kind: saved!.kind, text: saved!.text,
      occurredAt: saved!.occurredAt.toISOString(), undoable: saved!.undoable,
      createdBy: saved!.createdBy, createdAt: saved!.createdAt.toISOString(),
    }, 201);
  });

  app.delete("/api/v1/projects/:id/tasks/:tid/evidence/:eid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot undo evidence");
    const [current] = await db.select().from(evidence).where(and(
      eq(evidence.projectId, found.project.id), eq(evidence.taskId, c.req.param("tid")), eq(evidence.id, c.req.param("eid")),
    )).limit(1);
    if (!current) return problem(c, 404, "Evidence not found");
    if (!current.undoable) return problem(c, 409, "Evidence cannot be undone");
    await db.delete(evidence).where(eq(evidence.id, current.id));
    return c.body(null, 204);
  });

  app.get("/api/v1/projects/:id/pomodoros/current", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    const rows = await db.select().from(pomodoroSessions).where(and(
      eq(pomodoroSessions.projectId, found.project.id), eq(pomodoroSessions.userId, c.get("user").id),
    ));
    const row = [...rows].reverse().find((r) => r.state === "running" || r.state === "paused");
    const active = row && (row.state === "running" || row.state === "paused") ? row : null;
    if (!active) return c.json(null);
    const elapsed = elapsedSeconds(active, new Date());
    return c.json(pomodoroDto(active, elapsed));
  });

  app.post("/api/v1/projects/:id/pomodoros/start", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot start Pomodoro");
    const key = c.req.header("idempotency-key");
    if (!key) return problem(c, 428, "Idempotency-Key required", "Send a key for this start");
    const existing = await db.select().from(pomodoroSessions).where(and(
      eq(pomodoroSessions.userId, c.get("user").id), eq(pomodoroSessions.idempotencyKey, key),
    )).limit(1);
    if (existing[0]) return c.json(pomodoroDto(existing[0], elapsedSeconds(existing[0], new Date())));
    const running = await db.select().from(pomodoroSessions).where(and(
      eq(pomodoroSessions.userId, c.get("user").id),
    ));
    if (running.some((r) => r.state === "running" || r.state === "paused")) return problem(c, 409, "Timer already running");
    const parsed = StartPomodoro.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid Pomodoro", parsed.error.issues[0]?.message);
    if (!await findTask(found.project.id, parsed.data.taskId)) return problem(c, 404, "Task not found");
    const now = new Date();
    const [saved] = await db.insert(pomodoroSessions).values({
      id: uuidv7(), projectId: found.project.id, taskId: parsed.data.taskId,
      subtaskId: parsed.data.subtaskId ?? null, userId: c.get("user").id,
      state: "running", phase: parsed.data.phase, durationSeconds: parsed.data.durationSeconds,
      elapsedSeconds: 0, startedAt: now, idempotencyKey: key,
    }).returning();
    return c.json(pomodoroDto(saved!, 0), 201);
  });

  app.post("/api/v1/projects/:id/pomodoros/:sid/pause", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot pause Pomodoro");
    const [row] = await db.select().from(pomodoroSessions).where(and(eq(pomodoroSessions.id, c.req.param("sid")), eq(pomodoroSessions.projectId, found.project.id), eq(pomodoroSessions.userId, c.get("user").id))).limit(1);
    if (!row) return problem(c, 404, "Pomodoro not found");
    if (row.state !== "running") return problem(c, 409, "Pomodoro is not running");
    const parsed = PomodoroAction.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid Pomodoro action", parsed.error.issues[0]?.message);
    const elapsed = elapsedSeconds(row, new Date());
    const [saved] = await db.update(pomodoroSessions).set({
      state: "paused", elapsedSeconds: elapsed, pausedAt: new Date(), version: row.version + 1,
    }).where(eq(pomodoroSessions.id, row.id)).returning();
    return c.json(pomodoroDto(saved!, elapsed));
  });

  app.post("/api/v1/projects/:id/pomodoros/:sid/resume", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot resume Pomodoro");
    const [row] = await db.select().from(pomodoroSessions).where(and(eq(pomodoroSessions.id, c.req.param("sid")), eq(pomodoroSessions.projectId, found.project.id), eq(pomodoroSessions.userId, c.get("user").id))).limit(1);
    if (!row) return problem(c, 404, "Pomodoro not found");
    if (row.state !== "paused") return problem(c, 409, "Pomodoro is not paused");
    const now = new Date();
    const [saved] = await db.update(pomodoroSessions).set({
      state: "running", startedAt: now, pausedAt: null, version: row.version + 1,
    }).where(eq(pomodoroSessions.id, row.id)).returning();
    return c.json(pomodoroDto(saved!, saved!.elapsedSeconds));
  });

  app.post("/api/v1/projects/:id/pomodoros/:sid/finish", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot finish Pomodoro");
    const key = c.req.header("idempotency-key");
    if (!key) return problem(c, 428, "Idempotency-Key required", "Send a key for this finish");
    const [row] = await db.select().from(pomodoroSessions).where(and(eq(pomodoroSessions.id, c.req.param("sid")), eq(pomodoroSessions.projectId, found.project.id), eq(pomodoroSessions.userId, c.get("user").id))).limit(1);
    if (!row) return problem(c, 404, "Pomodoro not found");
    if (row.finishKey === key) return c.json(pomodoroDto(row, row.elapsedSeconds));
    if (row.state === "completed" || row.state === "cancelled") return problem(c, 409, "Pomodoro already ended");
    const parsed = PomodoroAction.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid Pomodoro action", parsed.error.issues[0]?.message);
    const elapsed = elapsedSeconds(row, new Date());
    const now = new Date();
    const [saved] = await db.update(pomodoroSessions).set({
      state: "completed", elapsedSeconds: elapsed, completedAt: now, finishKey: key, version: row.version + 1,
    }).where(eq(pomodoroSessions.id, row.id)).returning();
    const minutes = Math.max(1, Math.round(elapsed / 60));
    const text = parsed.data.note?.trim() || `${minutes} min, completed`;
    await db.insert(evidence).values({
      id: uuidv7(), projectId: found.project.id, taskId: row.taskId, kind: "pomodoro",
      text, occurredAt: now, undoable: true, createdBy: c.get("user").id,
    });
    await db.insert(activity).values({
      id: uuidv7(), projectId: found.project.id, kind: "pomodoro", source: "pomodoro",
      title: `session completed · ${minutes} min`, detail: text, occurredAt: now,
    });
    return c.json(pomodoroDto(saved!, elapsed));
  });

  app.post("/api/v1/projects/:id/pomodoros/:sid/cancel", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot cancel Pomodoro");
    const [row] = await db.select().from(pomodoroSessions).where(and(eq(pomodoroSessions.id, c.req.param("sid")), eq(pomodoroSessions.projectId, found.project.id), eq(pomodoroSessions.userId, c.get("user").id))).limit(1);
    if (!row) return problem(c, 404, "Pomodoro not found");
    if (row.state === "completed" || row.state === "cancelled") return problem(c, 409, "Pomodoro already ended");
    const elapsed = elapsedSeconds(row, new Date());
    const [saved] = await db.update(pomodoroSessions).set({
      state: "cancelled", elapsedSeconds: elapsed, completedAt: new Date(), version: row.version + 1,
    }).where(eq(pomodoroSessions.id, row.id)).returning();
    await db.insert(evidence).values({
      id: uuidv7(), projectId: found.project.id, taskId: row.taskId, kind: "pomodoro",
      text: `${Math.round(elapsed / 60)} min, interrupted`, occurredAt: new Date(), undoable: true, createdBy: c.get("user").id,
    });
    return c.json(pomodoroDto(saved!, elapsed));
  });

  app.get("/api/v1/projects/:id/activity", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    const rawLimit = Number(c.req.query("limit") ?? "30");
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 100 ? rawLimit : 30;
    const cursor = c.req.query("cursor");
    const [read] = await db.select().from(activityReads).where(and(eq(activityReads.projectId, found.project.id), eq(activityReads.userId, c.get("user").id))).limit(1);
    let query = db.select().from(activity).where(eq(activity.projectId, found.project.id)).orderBy(desc(activity.occurredAt));
    if (cursor) query = db.select().from(activity).where(and(eq(activity.projectId, found.project.id), lt(activity.occurredAt, new Date(cursor)))).orderBy(desc(activity.occurredAt));
    const rows = await query.limit(limit + 1);
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    return c.json({
      items: items.map((a) => ({
        id: a.id, projectId: a.projectId, kind: a.kind, source: a.source, title: a.title, detail: a.detail,
        unread: !read || !a.occurredAt || a.occurredAt > read.lastReadAt,
        occurredAt: a.occurredAt.toISOString(),
      })),
      nextCursor: hasMore ? items[items.length - 1]?.occurredAt.toISOString() ?? null : null,
    });
  });

  app.post("/api/v1/projects/:id/activity/read", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    const now = new Date();
    await db.insert(activityReads).values({ projectId: found.project.id, userId: c.get("user").id, lastReadAt: now })
      .onConflictDoUpdate({ target: [activityReads.projectId, activityReads.userId], set: { lastReadAt: now } });
    return c.json({ lastReadAt: now.toISOString() });
  });
}

function elapsedSeconds(row: typeof pomodoroSessions.$inferSelect, now: Date) {
  if (row.state === "paused") return row.elapsedSeconds;
  if (row.state === "running") return row.elapsedSeconds + Math.max(0, Math.floor((now.getTime() - row.startedAt.getTime()) / 1000));
  return row.elapsedSeconds;
}

function pomodoroDto(row: typeof pomodoroSessions.$inferSelect, elapsed: number) {
  const remaining = Math.max(0, row.durationSeconds - elapsed);
  return {
    id: row.id, projectId: row.projectId, taskId: row.taskId, subtaskId: row.subtaskId,
    state: row.state, phase: row.phase, durationSeconds: row.durationSeconds,
    elapsedSeconds: elapsed, remainingSeconds: remaining,
    startedAt: row.startedAt.toISOString(), pausedAt: row.pausedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null, version: row.version,
    createdAt: row.createdAt.toISOString(),
  };
}
