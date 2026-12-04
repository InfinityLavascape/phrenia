import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { Hono } from "hono";
import {
  CanvasReviewDto, CreateBacklogTask, CreateSprint, CreateUserStory, SprintScopeInput, SprintTaskChange,
  UpdateRetrospective, UpdateSprint,
} from "@phrenia/shared";
import { loadProject } from "./access";
import { can } from "./authz";
import type { Db } from "./db";
import {
  activity, branches, commits, integrationConnections, integrationObjects, projects, sprintTasks, sprints,
  storyTasks, subtasks, taskExecution, taskExecutionEvents, tasks, userStories,
} from "./db/schema";
import { problem, type AppEnv } from "./http";
import { hashFields } from "./canonical";
import { parseCanvasSnapshot } from "./integrations/canvas-sync";
import { uuidv7 } from "./ids";
import { commitChanges, commitChangesInTransaction, ensureMainBranch, getPlanDto, planOf } from "./planning";

const taskDto = (task: typeof tasks.$inferSelect) => ({
  id: task.id, title: task.title, description: task.description, source: task.source,
  createdAt: task.createdAt.toISOString(),
});

export function registerAgileRoutes(app: Hono<AppEnv>, db: Db) {
  const projectFor = async (c: Parameters<typeof loadProject>[0] extends never ? never : any, projectId: string) =>
    loadProject(db, c.get("user").id, projectId);

  const sprintDto = async (projectId: string, sprint: typeof sprints.$inferSelect, useStoryPoints: boolean) => {
    const members = await db.select({ points: sprintTasks.storyPointsAtScope })
      .from(sprintTasks).where(and(eq(sprintTasks.sprintId, sprint.id), isNull(sprintTasks.removedAt)));
    return {
      id: sprint.id, projectId, name: sprint.name, goal: sprint.goal,
      startsAt: sprint.startsAt.toISOString(), endsAt: sprint.endsAt.toISOString(),
      status: sprint.status, retrospective: sprint.retrospective, version: sprint.version,
      taskCount: members.length,
      storyPoints: useStoryPoints ? members.reduce((sum, member) => sum + (member.points ?? 0), 0) : 0,
      createdAt: sprint.createdAt.toISOString(),
    };
  };

  app.get("/api/v1/projects/:id/backlog", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const main = await ensureMainBranch(db, found.project.id, c.get("user").id);
    const [head] = await db.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
    const mainPlan = await planOf(db, head!.plan);
    const [taskRows, executionRows, storyRows, sprintRows, mappings, objectRows] = await Promise.all([
      db.select().from(tasks).where(eq(tasks.projectId, found.project.id)).orderBy(asc(tasks.createdAt)),
      db.select().from(taskExecution).where(eq(taskExecution.projectId, found.project.id)),
      db.select().from(userStories).where(eq(userStories.projectId, found.project.id)),
      db.select().from(sprints).where(eq(sprints.projectId, found.project.id)).orderBy(asc(sprints.startsAt)),
      db.select().from(storyTasks),
      db.select({ object: integrationObjects, task: tasks })
        .from(integrationObjects)
        .innerJoin(tasks, eq(integrationObjects.taskId, tasks.id))
        .innerJoin(integrationConnections, eq(integrationObjects.connectionId, integrationConnections.id))
        .where(and(
          eq(integrationConnections.projectId, found.project.id),
          eq(integrationConnections.provider, "canvas"),
          eq(integrationObjects.status, "needs_review"),
        )),
    ]);
    const activeSprints = await db.select({ sprintId: sprintTasks.sprintId, taskId: sprintTasks.taskId })
      .from(sprintTasks).innerJoin(sprints, eq(sprints.id, sprintTasks.sprintId))
      .where(and(isNull(sprintTasks.removedAt), ne(sprints.status, "completed")));
    const executionByTask = new Map(executionRows.map((row) => [row.taskId, row]));
    const sprintByTask = new Map(activeSprints.map((row) => [row.taskId, row.sprintId]));
    const storiesByTask = new Map<string, string[]>();
    for (const link of mappings) storiesByTask.set(link.taskId, [...(storiesByTask.get(link.taskId) ?? []), link.storyId]);
    const backlogTasks = taskRows.filter((task) => !mainPlan[task.id]).map((task) => ({
      task: taskDto(task),
      fields: {},
      status: executionByTask.get(task.id)?.status ?? "backlog",
      storyIds: storiesByTask.get(task.id) ?? [],
      activeSprintId: sprintByTask.get(task.id) ?? null,
    }));
    const canvasReviews = objectRows.map(({ object, task }) => {
      const previous = parseCanvasSnapshot(object.sourceSnapshot);
      const incoming = parseCanvasSnapshot(object.pendingSnapshot);
      const review = {
        objectId: object.id,
        version: hashFields(incoming),
        taskId: task.id,
        taskTitle: task.title,
        previousTitle: previous.title,
        incomingTitle: incoming.title,
        currentDeadline: typeof mainPlan[task.id]?.deadline === "string" ? mainPlan[task.id]!.deadline as string : null,
        previousDeadline: previous.dueAt,
        incomingDeadline: incoming.dueAt,
      };
      return CanvasReviewDto.parse(review);
    });
    const stories = storyRows.map((story) => ({
      id: story.id, projectId: story.projectId, title: story.title, description: story.description,
      taskIds: mappings.filter((link) => link.storyId === story.id).map((link) => link.taskId),
      createdAt: story.createdAt.toISOString(),
    }));
    const sprintDtos = await Promise.all(sprintRows.map((sprint) => sprintDto(found.project.id, sprint, found.project.useStoryPoints)));
    return c.json({ tasks: backlogTasks, stories, sprints: sprintDtos, canvasReviews });
  });

  app.post("/api/v1/projects/:id/backlog/tasks", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "plan:edit")) return problem(c, 403, "Your role cannot add tasks");
    const parsed = CreateBacklogTask.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid task", parsed.error.issues[0]?.message);
    const now = new Date();
    const created = await db.transaction(async (tx) => {
      const [task] = await tx.insert(tasks).values({
        id: uuidv7(), projectId: found.project.id, title: parsed.data.title,
        description: parsed.data.description, createdBy: c.get("user").id,
      }).returning();
      await tx.insert(taskExecution).values({ taskId: task!.id, projectId: found.project.id, status: "backlog" });
      await tx.insert(activity).values({
        id: uuidv7(), projectId: found.project.id, kind: "plan", source: c.get("user").name,
        title: `added ${task!.title} to backlog`, detail: "backlog task", occurredAt: now,
      });
      return task!;
    });
    return c.json({ task: taskDto(created), fields: {}, status: "backlog", storyIds: [], activeSprintId: null }, 201);
  });

  app.post("/api/v1/projects/:id/backlog/tasks/:tid/plan", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "plan:edit")) return problem(c, 403, "Your role cannot plan tasks");
    const [task] = await db.select().from(tasks).where(and(eq(tasks.id, c.req.param("tid")), eq(tasks.projectId, found.project.id))).limit(1);
    if (!task) return problem(c, 404, "Task not found");
    const main = await ensureMainBranch(db, found.project.id, c.get("user").id);
    try {
      const result = await db.transaction(async (tx) => {
        const [head] = await tx.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
        const { commit } = await commitChangesInTransaction(tx, {
          projectId: found.project.id, branchId: main.id, userId: c.get("user").id,
          input: { baseCommitId: head!.id, message: `planned "${task.title}"`, changes: [{ op: "add_to_plan", taskId: task.id }] },
        });
        const [execution] = await tx.select().from(taskExecution).where(eq(taskExecution.taskId, task.id)).limit(1);
        if (!execution || execution.status === "backlog") {
          await tx.insert(taskExecution).values({
            taskId: task.id, projectId: found.project.id, status: "planned",
            version: (execution?.version ?? 0) + 1, updatedAt: new Date(),
          }).onConflictDoUpdate({
            target: taskExecution.taskId, set: { status: "planned", version: (execution?.version ?? 1) + 1, updatedAt: new Date() },
          });
          await tx.insert(taskExecutionEvents).values({
            id: uuidv7(), projectId: found.project.id, taskId: task.id, userId: c.get("user").id,
            fromStatus: execution?.status ?? "backlog", toStatus: "planned",
          });
        }
        return { commit };
      });
      return c.json({ taskId: task.id, commitId: result.commit.id }, 201);
    } catch (error) {
      if (error instanceof Error && "status" in error && typeof error.status === "number") {
        return problem(c, error.status as 400 | 404 | 409 | 412, "Could not plan task", error.message);
      }
      throw error;
    }
  });

  app.post("/api/v1/projects/:id/sprints", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot create sprints");
    if (!found.project.useSprints) return problem(c, 409, "Sprints are off", "Enable sprints in project settings first");
    const parsed = CreateSprint.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid sprint", parsed.error.issues[0]?.message);
    const [sprint] = await db.insert(sprints).values({
      id: uuidv7(), projectId: found.project.id, createdBy: c.get("user").id,
      ...parsed.data, startsAt: new Date(parsed.data.startsAt), endsAt: new Date(parsed.data.endsAt),
    }).returning();
    return c.json(await sprintDto(found.project.id, sprint!, found.project.useStoryPoints), 201);
  });

  app.patch("/api/v1/projects/:id/sprints/:sid", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot update sprints");
    const [sprint] = await db.select().from(sprints).where(and(eq(sprints.id, c.req.param("sid")), eq(sprints.projectId, found.project.id))).limit(1);
    if (!sprint) return problem(c, 404, "Sprint not found");
    const parsed = UpdateSprint.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid sprint", parsed.error.issues[0]?.message);
    const version = Number(c.req.header("if-match")?.replace(/"/g, ""));
    if (!Number.isInteger(version)) return problem(c, 428, "If-Match header required", "Send the sprint version");
    if (version !== sprint.version) return problem(c, 412, "Sprint changed", "Reload and try again");
    const startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : sprint.startsAt;
    const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : sprint.endsAt;
    if (endsAt < startsAt) return problem(c, 400, "Invalid sprint dates", "Sprint end must be on or after its start");
    const update = {
      ...parsed.data, startsAt, endsAt, version: sprint.version + 1, updatedAt: new Date(),
    };
    const [saved] = await db.update(sprints).set(update)
      .where(and(eq(sprints.id, sprint.id), eq(sprints.version, version))).returning();
    if (!saved) return problem(c, 412, "Sprint changed", "Reload and try again");
    return c.json(await sprintDto(found.project.id, saved, found.project.useStoryPoints));
  });

  app.post("/api/v1/projects/:id/sprints/:sid/scope", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot change sprint scope");
    const [sprint] = await db.select().from(sprints).where(and(eq(sprints.id, c.req.param("sid")), eq(sprints.projectId, found.project.id))).limit(1);
    if (!sprint) return problem(c, 404, "Sprint not found");
    const parsed = SprintScopeInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid sprint scope", parsed.error.issues[0]?.message);
    const version = Number(c.req.header("if-match")?.replace(/"/g, ""));
    if (!Number.isInteger(version)) return problem(c, 428, "If-Match header required", "Send the sprint version");
    if (version !== sprint.version) return problem(c, 412, "Sprint changed", "Reload and try again");
    const taskIds = [...new Set(parsed.data.changes.map((item) => item.taskId))];
    const projectTasks = await db.select().from(tasks).where(and(eq(tasks.projectId, found.project.id), inArray(tasks.id, taskIds)));
    if (projectTasks.length !== taskIds.length) return problem(c, 404, "Task not found");
    const main = await ensureMainBranch(db, found.project.id, c.get("user").id);
    const [head] = await db.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
    const currentPlan = await planOf(db, head!.plan);
    try {
      const saved = await db.transaction(async (tx) => {
        for (const change of parsed.data.changes) {
          const [member] = await tx.select().from(sprintTasks).where(and(
            eq(sprintTasks.sprintId, sprint.id), eq(sprintTasks.taskId, change.taskId), isNull(sprintTasks.removedAt),
          )).limit(1);
          if (change.action === "add") {
            if (member) continue;
            const [other] = await tx.select({ sprint: sprints }).from(sprintTasks)
              .innerJoin(sprints, eq(sprints.id, sprintTasks.sprintId))
              .where(and(eq(sprintTasks.taskId, change.taskId), isNull(sprintTasks.removedAt), ne(sprints.status, "completed"))).limit(1);
            if (other) throw new Error("Task is already scoped to another sprint");
            const existingPoints = currentPlan[change.taskId]?.storyPoints;
            const value: number | null = change.storyPointsAtScope === undefined
              ? (found.project.useStoryPoints && typeof existingPoints === "number" ? existingPoints : null)
              : change.storyPointsAtScope;
            if (!found.project.useStoryPoints && value !== null) throw new Error("Story points are turned off for this project");
            await tx.insert(sprintTasks).values({
              id: uuidv7(), projectId: found.project.id, sprintId: sprint.id,
              taskId: change.taskId, addedBy: c.get("user").id, storyPointsAtScope: value,
            });
          } else {
            if (!member) continue;
            await tx.update(sprintTasks).set({ removedAt: new Date() }).where(eq(sprintTasks.id, member.id));
          }
        }
        const [updated] = await tx.update(sprints).set({ version: sprint.version + 1, updatedAt: new Date() })
          .where(and(eq(sprints.id, sprint.id), eq(sprints.version, version))).returning();
        if (!updated) throw new Error("Sprint changed");
        return updated;
      });
      return c.json(await sprintDto(found.project.id, saved, found.project.useStoryPoints));
    } catch (error) {
      if (error instanceof Error && error.message === "Sprint changed") return problem(c, 412, "Sprint changed", "Reload and try again");
      if (error instanceof Error && error.message === "Task is already scoped to another sprint") return problem(c, 409, error.message);
      if (error instanceof Error && error.message === "Story points are turned off for this project") return problem(c, 409, error.message);
      throw error;
    }
  });

  app.get("/api/v1/projects/:id/sprints/:sid", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found || !can(found.role, "execution:read")) return problem(c, 404, "Project not found");
    const [sprint] = await db.select().from(sprints).where(and(eq(sprints.id, c.req.param("sid")), eq(sprints.projectId, found.project.id))).limit(1);
    if (!sprint) return problem(c, 404, "Sprint not found");
    const scope = await db.select().from(sprintTasks).where(eq(sprintTasks.sprintId, sprint.id)).orderBy(asc(sprintTasks.addedAt));
    const taskIds = [...new Set(scope.map((row) => row.taskId))];
    const [taskRows, executionRows, eventRows] = await Promise.all([
      taskIds.length ? db.select().from(tasks).where(inArray(tasks.id, taskIds)) : [],
      taskIds.length ? db.select().from(taskExecution).where(inArray(taskExecution.taskId, taskIds)) : [],
      taskIds.length ? db.select().from(taskExecutionEvents).where(inArray(taskExecutionEvents.taskId, taskIds)).orderBy(asc(taskExecutionEvents.occurredAt)) : [],
    ]);
    const tasksById = new Map(taskRows.map((task) => [task.id, task]));
    const statusById = new Map(executionRows.map((execution) => [execution.taskId, execution.status]));
    const eventByTask = new Map<string, typeof eventRows>();
    for (const event of eventRows) eventByTask.set(event.taskId, [...(eventByTask.get(event.taskId) ?? []), event]);
    const main = await ensureMainBranch(db, found.project.id, c.get("user").id);
    const [head] = await db.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
    const plan = await planOf(db, head!.plan);
    const taskDetails = scope.flatMap((member) => {
      const task = tasksById.get(member.taskId);
      return task ? [{
        task: taskDto(task), fields: plan[task.id] ?? {}, status: statusById.get(task.id) ?? "backlog",
        storyPointsAtScope: member.storyPointsAtScope,
        addedAt: member.addedAt.toISOString(), removedAt: member.removedAt?.toISOString() ?? null,
      }] : [];
    });
    const scopeChanges = scope.flatMap((member) => {
      const task = tasksById.get(member.taskId);
      if (!task) return [];
      return [
        { action: "add" as const, taskId: task.id, title: task.title, occurredAt: member.addedAt.toISOString() },
        ...(member.removedAt ? [{ action: "remove" as const, taskId: task.id, title: task.title, occurredAt: member.removedAt.toISOString() }] : []),
      ];
    }).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const daily = new Map<string, {
      date: string; tasksRemaining: number; storyPointsRemaining: number; tasksScope: number; storyPointsScope: number;
    }>();
    const start = new Date(sprint.startsAt);
    const end = new Date(sprint.endsAt);
    const firstDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
    for (let day = firstDay; day <= lastDay; day = new Date(day.getTime() + 86_400_000)) {
      const dayEnd = new Date(day.getTime() + 86_400_000).toISOString();
      const scoped = scope.filter((member) => member.addedAt.toISOString() < dayEnd && (!member.removedAt || member.removedAt.toISOString() >= dayEnd));
      let tasksRemaining = 0;
      let storyPointsRemaining = 0;
      for (const member of scoped) {
        const taskEvents = eventByTask.get(member.taskId) ?? [];
        const last = taskEvents.filter((event) => event.occurredAt.toISOString() < dayEnd).at(-1);
        const doneAt = last?.toStatus === "done";
        const fallbackDone = !taskEvents.length && statusById.get(member.taskId) === "done";
        if (!doneAt && !fallbackDone) {
          tasksRemaining += 1;
          storyPointsRemaining += member.storyPointsAtScope ?? 0;
        }
      }
      daily.set(day.toISOString().slice(0, 10), {
        date: day.toISOString().slice(0, 10), tasksRemaining, storyPointsRemaining,
        tasksScope: scoped.length,
        storyPointsScope: scoped.reduce((sum, member) => sum + (member.storyPointsAtScope ?? 0), 0),
      });
    }
    return c.json({
      sprint: await sprintDto(found.project.id, sprint, found.project.useStoryPoints),
      tasks: taskDetails, scopeChanges, burndown: [...daily.values()],
    });
  });

  app.post("/api/v1/projects/:id/user-stories", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "plan:edit")) return problem(c, 403, "Your role cannot edit stories");
    const parsed = CreateUserStory.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid story", parsed.error.issues[0]?.message);
    const ids = [...new Set(parsed.data.taskIds)];
    const projectTasks = ids.length
      ? await db.select().from(tasks).where(and(eq(tasks.projectId, found.project.id), inArray(tasks.id, ids)))
      : [];
    if (projectTasks.length !== ids.length) return problem(c, 404, "Task not found");
    const created = await db.transaction(async (tx) => {
      const [story] = await tx.insert(userStories).values({
        id: uuidv7(), projectId: found.project.id, title: parsed.data.title,
        description: parsed.data.description, createdBy: c.get("user").id,
      }).returning();
      if (ids.length) await tx.insert(storyTasks).values(ids.map((taskId) => ({ storyId: story!.id, taskId })));
      return story!;
    });
    return c.json({
      id: created.id, projectId: created.projectId, title: created.title, description: created.description,
      taskIds: ids, createdAt: created.createdAt.toISOString(),
    }, 201);
  });

  app.patch("/api/v1/projects/:id/sprints/:sid/retrospective", async (c) => {
    const found = await projectFor(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "execution:write")) return problem(c, 403, "Your role cannot edit retrospectives");
    const parsed = UpdateRetrospective.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid retrospective", parsed.error.issues[0]?.message);
    const [sprint] = await db.select().from(sprints).where(and(eq(sprints.id, c.req.param("sid")), eq(sprints.projectId, found.project.id))).limit(1);
    if (!sprint) return problem(c, 404, "Sprint not found");
    const version = Number(c.req.header("if-match")?.replace(/"/g, ""));
    if (!Number.isInteger(version)) return problem(c, 428, "If-Match header required", "Send the sprint version");
    const [saved] = await db.update(sprints).set({
      retrospective: parsed.data.retrospective, version: sprint.version + 1, updatedAt: new Date(),
    }).where(and(eq(sprints.id, sprint.id), eq(sprints.version, version))).returning();
    if (!saved) return problem(c, 412, "Sprint changed", "Reload and try again");
    return c.json(await sprintDto(found.project.id, saved, found.project.useStoryPoints));
  });
}
