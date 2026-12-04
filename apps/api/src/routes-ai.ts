import { createHash } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  AiPermissions, AiPrepareInput, AiSuggestionDto, RecordAiDecision, UpdateAiPreferences,
  defaultAiPermissions,
} from "@phrenia/shared";
import {
  buildConflictExplanationRequest, buildDraftBranchRequest, buildEstimateRequest,
  buildPriorityRequest, ConflictExplanationOutput, DraftBranchOutput, EstimateOutput, geminiProvider,
  isValidModelTag, minimizeInput, PriorityOutput,
} from "@phrenia/ai-core";
import { loadProject } from "./access";
import { can } from "./authz";
import type { Config } from "./config";
import type { Db } from "./db";
import {
  aiDailyUsage, aiPreferences, aiSuggestions, branches, commits, pomodoroSessions,
  subtasks, taskExecution, tasks,
} from "./db/schema";
import { problem, type AppEnv } from "./http";
import { uuidv7 } from "./ids";
import {
  commitChangesInTransaction, ensureMainBranch, getPlanDto, planOf, PlanError,
} from "./planning";
import { buildMergePreview } from "./merge-planning";

const DAILY_LIMIT = 20;
const utcDay = () => new Date().toISOString().slice(0, 10);

function outputSchema(kind: string) {
  if (kind === "estimate") return EstimateOutput;
  if (kind === "prioritize") return PriorityOutput;
  if (kind === "explain_conflict") return ConflictExplanationOutput;
  return DraftBranchOutput;
}

function suggestionDto(row: typeof aiSuggestions.$inferSelect) {
  return AiSuggestionDto.parse({
    id: row.id, projectId: row.projectId, requesterId: row.requesterId, kind: row.kind,
    taskId: row.taskId, provider: row.provider, decision: row.decision, scopes: row.scopes,
    output: row.output, resultBranchId: row.resultBranchId,
    chatText: row.chatText,
    createdAt: row.createdAt.toISOString(), decidedAt: row.decidedAt?.toISOString() ?? null,
  });
}

export function registerAiRoutes(app: Hono<AppEnv>, db: Db, config: Config) {
  app.get("/api/v1/ai/preferences", async (c) => {
    const userId = c.get("user").id;
    const [saved] = await db.select().from(aiPreferences).where(eq(aiPreferences.userId, userId)).limit(1);
    const [usage] = await db.select().from(aiDailyUsage).where(and(
      eq(aiDailyUsage.userId, userId), eq(aiDailyUsage.day, utcDay()),
    )).limit(1);
    const version = saved?.version ?? 0;
    return c.json({
      permissions: saved?.permissions ?? defaultAiPermissions(),
      provider: saved?.provider ?? "local-ollama",
      localModel: saved?.localModel ?? "gemma4:e2b",
      keepChatText: saved?.keepChatText ?? false,
      version, dailyLimit: saved?.dailyLimit ?? DAILY_LIMIT, usedToday: usage?.used ?? 0,
    }, 200, { etag: `"${version}"` });
  });

  app.put("/api/v1/ai/preferences", async (c) => {
    const userId = c.get("user").id;
    const parsed = UpdateAiPreferences.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid AI preferences", parsed.error.issues[0]?.message);
    if (!isValidModelTag(parsed.data.localModel)) return problem(c, 400, "Invalid local model tag", "Use an Ollama model tag such as gemma4:e2b");
    const match = c.req.header("if-match")?.replace(/"/g, "");
    if (match === undefined) return problem(c, 428, "If-Match header required", "Send the AI preferences version");
    const version = Number(match);
    if (!Number.isInteger(version) || version < 0) return problem(c, 400, "Invalid preferences version");
    const [current] = await db.select().from(aiPreferences).where(eq(aiPreferences.userId, userId)).limit(1);
    if ((current?.version ?? 0) !== version) return problem(c, 412, "AI preferences changed", "Reload and try again");
    const values = {
      userId, permissions: parsed.data.permissions, provider: parsed.data.provider,
      localModel: parsed.data.localModel, keepChatText: parsed.data.keepChatText,
      dailyLimit: DAILY_LIMIT, version: version + 1, updatedAt: new Date(),
    };
    const [saved] = current
      ? await db.update(aiPreferences).set(values).where(and(eq(aiPreferences.userId, userId), eq(aiPreferences.version, version))).returning()
      : await db.insert(aiPreferences).values(values).onConflictDoNothing().returning();
    if (!saved) return problem(c, 412, "AI preferences changed", "Reload and try again");
    const [usage] = await db.select().from(aiDailyUsage).where(and(
      eq(aiDailyUsage.userId, userId), eq(aiDailyUsage.day, utcDay()),
    )).limit(1);
    return c.json({
      permissions: saved.permissions, provider: saved.provider, localModel: saved.localModel,
      keepChatText: saved.keepChatText, version: saved.version, dailyLimit: saved.dailyLimit,
      usedToday: usage?.used ?? 0,
    }, 200, { etag: `"${saved.version}"` });
  });

  app.get("/api/v1/projects/:id/ai/suggestions", async (c) => {
    const found = await loadProject(db, c.get("user").id, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const rows = await db.select().from(aiSuggestions).where(and(
      eq(aiSuggestions.projectId, found.project.id), eq(aiSuggestions.requesterId, c.get("user").id),
    )).orderBy(sql`${aiSuggestions.createdAt} desc`).limit(50);
    return c.json(rows.map(suggestionDto));
  });

  app.post("/api/v1/projects/:id/ai/suggestions", async (c) => {
    const userId = c.get("user").id;
    const found = await loadProject(db, userId, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const parsed = AiPrepareInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid AI request", parsed.error.issues[0]?.message);
    const [saved] = await db.select().from(aiPreferences).where(eq(aiPreferences.userId, userId)).limit(1);
    const permissions = AiPermissions.parse(saved?.permissions ?? defaultAiPermissions());
    if (!permissions.enabled) return problem(c, 409, "AI is off", "Turn on AI suggestions in Settings before requesting one");
    const limit = saved?.dailyLimit ?? DAILY_LIMIT;

    const provider = saved?.provider ?? "local-ollama";
    if (provider === "gemini" && !config.geminiApiKey) return problem(c, 503, "Gemini is not configured", "Set GEMINI_API_KEY on the API server");
    if (provider === "openai-compatible") return problem(c, 503, "Provider is not configured", "Choose Ollama or Gemini in AI settings");

    const main = await ensureMainBranch(db, found.project.id, userId);
    const [head] = await db.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
    const mainPlan = await planOf(db, head!.plan);
    const [task] = parsed.data.taskId
      ? await db.select().from(tasks).where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.projectId, found.project.id))).limit(1)
      : [];
    if (["estimate", "prioritize"].includes(parsed.data.kind) && !task) return problem(c, 404, "Task not found");

    let request;
    let taskId: string | null = task?.id ?? null;
    if (parsed.data.kind === "estimate" || parsed.data.kind === "prioritize") {
      const fields = mainPlan[task!.id] ?? {};
      if (parsed.data.kind === "prioritize" && fields.priorityLocked) {
        return problem(c, 409, "Priority is locked", "Unlock this task's priority before requesting a suggestion");
      }
      const [execution] = await db.select().from(taskExecution).where(eq(taskExecution.taskId, task!.id)).limit(1);
      const childRows = await db.select().from(subtasks).where(eq(subtasks.taskId, task!.id));
      const pomodoros = permissions.pomodoroHistory
        ? await db.select().from(pomodoroSessions).where(and(
          eq(pomodoroSessions.taskId, task!.id), eq(pomodoroSessions.userId, userId),
          eq(pomodoroSessions.state, "completed"),
        ))
        : [];
      const raw = {
        title: task!.title, description: task!.description,
        deadline: typeof fields.deadline === "string" ? fields.deadline : null,
        estimateMinutes: typeof fields.plannedMinutes === "number" ? fields.plannedMinutes : null,
        subtasks: childRows.map((s) => ({ title: s.title, done: s.completed })),
        pomodoroHistory: pomodoros.map((p) => ({ minutes: Math.round(p.elapsedSeconds / 60) })),
        status: execution?.status,
      };
      const minimized = minimizeInput(permissions, raw);
      request = parsed.data.kind === "estimate"
        ? buildEstimateRequest(minimized)
        : buildPriorityRequest(minimized);
    } else if (parsed.data.kind === "draft_branch") {
      const ask = minimizeInput(permissions, { title: "Plan request", description: parsed.data.message ?? "" });
      const tasksInPlan = await Promise.all(Object.keys(mainPlan).map(async (id) => {
        const [row] = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.projectId, found.project.id))).limit(1);
        if (!row) return null;
        const minimized = minimizeInput(permissions, {
          title: row.title, description: row.description,
          deadline: typeof mainPlan[id]?.deadline === "string" ? mainPlan[id]?.deadline as string : null,
          estimateMinutes: typeof mainPlan[id]?.plannedMinutes === "number" ? mainPlan[id]?.plannedMinutes as number : null,
        });
        if (typeof minimized.title !== "string") return null;
        return { taskId: row.id, ...minimized };
      }));
      request = buildDraftBranchRequest({ request: ask, tasks: tasksInPlan.filter(Boolean) });
    } else {
      const sourceId = parsed.data.sourceBranchId;
      const targetId = parsed.data.targetBranchId;
      if (!sourceId || !targetId) return problem(c, 400, "Choose two branches to explain a conflict");
      const [source] = await db.select().from(branches).where(and(eq(branches.id, sourceId), eq(branches.projectId, found.project.id))).limit(1);
      const [target] = await db.select().from(branches).where(and(eq(branches.id, targetId), eq(branches.projectId, found.project.id))).limit(1);
      if (!source || !target) return problem(c, 404, "Branch not found");
      const preview = await buildMergePreview(db, found.project.id, source, target);
      if (!preview.conflicts.length) return problem(c, 400, "No conflicts to explain");
      const taskRows = permissions.taskText
        ? await db.select().from(tasks).where(eq(tasks.projectId, found.project.id))
        : [];
      const titleById = new Map(taskRows.map((row) => [row.id, row.title]));
      const conflicts = preview.conflicts.map((conflict) => ({
        kind: conflict.kind,
        field: conflict.kind === "field" ? conflict.field : "task",
        ...(permissions.taskText && titleById.has(conflict.taskId) ? { title: titleById.get(conflict.taskId) } : {}),
        ...(permissions.deadlinesAndEstimates && conflict.kind === "field" && ["deadline", "windowStart", "windowEnd", "plannedMinutes"].includes(conflict.field)
          ? { base: conflict.base, ours: conflict.ours, theirs: conflict.theirs }
          : {}),
      }));
      request = buildConflictExplanationRequest({ conflicts });
    }

    const requestInput = request.input as Record<string, unknown>;
    const promptHash = createHash("sha256").update(JSON.stringify({ kind: parsed.data.kind, input: requestInput })).digest("hex");
    const scopes = Object.entries(permissions).filter(([key, enabled]) => key !== "enabled" && enabled).map(([key]) => key);
    const today = utcDay();
    const [reservation] = await db.insert(aiDailyUsage).values({ userId, day: today, used: 1 })
      .onConflictDoUpdate({
        target: [aiDailyUsage.userId, aiDailyUsage.day],
        set: { used: sql`${aiDailyUsage.used} + 1` },
        setWhere: sql`${aiDailyUsage.used} < ${limit}`,
      }).returning();
    if (!reservation) return problem(c, 429, "Daily AI limit reached", "Try again tomorrow; the rest of Phrenia is unaffected");
    const [row] = await db.insert(aiSuggestions).values({
      id: uuidv7(), projectId: found.project.id, requesterId: userId, kind: parsed.data.kind,
      taskId, provider, scopes, promptHash,
      chatText: saved?.keepChatText ? parsed.data.message ?? null : null,
    }).returning();
    if (!row) return problem(c, 500, "Could not record AI request");

    if (provider === "local-ollama") {
      return c.json({ suggestion: suggestionDto(row), system: request.system, input: requestInput }, 201);
    }
    try {
      const gemini = geminiProvider({ apiKey: config.geminiApiKey! });
      let output: unknown;
      if (parsed.data.kind === "estimate") output = await gemini.generate(buildEstimateRequest(requestInput));
      else if (parsed.data.kind === "prioritize") output = await gemini.generate(buildPriorityRequest(requestInput));
      else if (parsed.data.kind === "explain_conflict") output = await gemini.generate(buildConflictExplanationRequest(requestInput));
      else output = await gemini.generate(buildDraftBranchRequest(requestInput));
      const [completed] = await db.update(aiSuggestions).set({ output: output as Record<string, unknown> })
        .where(and(eq(aiSuggestions.id, row.id), isNull(aiSuggestions.output))).returning();
      if (!completed) return problem(c, 409, "AI request already completed");
      return c.json(suggestionDto(completed), 201);
    } catch (error) {
      await db.update(aiSuggestions).set({ decision: "failed", decidedAt: new Date() }).where(eq(aiSuggestions.id, row.id));
      console.error("AI provider request failed", error instanceof Error ? error.message : "unknown error");
      return problem(c, 503, "AI provider unavailable", "The suggestion could not be generated; Phrenia data was not changed");
    }
  });

  app.post("/api/v1/projects/:id/ai/suggestions/:sid/output", async (c) => {
    const found = await loadProject(db, c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    const [row] = await db.select().from(aiSuggestions).where(and(
      eq(aiSuggestions.id, c.req.param("sid")), eq(aiSuggestions.projectId, found.project.id),
      eq(aiSuggestions.requesterId, c.get("user").id),
    )).limit(1);
    if (!row) return problem(c, 404, "Suggestion not found");
    if (row.provider !== "local-ollama" || row.output) return problem(c, 409, "Suggestion is not awaiting local output");
    const parsed = outputSchema(row.kind).safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid AI output", parsed.error.issues[0]?.message);
    const [saved] = await db.update(aiSuggestions).set({ output: parsed.data as Record<string, unknown> })
      .where(and(eq(aiSuggestions.id, row.id), isNull(aiSuggestions.output))).returning();
    if (!saved) return problem(c, 409, "Suggestion already has an output");
    return c.json(suggestionDto(saved));
  });

  app.post("/api/v1/projects/:id/ai/suggestions/:sid/decision", async (c) => {
    const found = await loadProject(db, c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    const parsed = RecordAiDecision.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid AI decision", parsed.error.issues[0]?.message);
    const [row] = await db.select().from(aiSuggestions).where(and(
      eq(aiSuggestions.id, c.req.param("sid")), eq(aiSuggestions.projectId, found.project.id),
      eq(aiSuggestions.requesterId, c.get("user").id),
    )).limit(1);
    if (!row) return problem(c, 404, "Suggestion not found");
    if (row.decision === "accepted" || row.decision === "rejected") return problem(c, 409, "Suggestion already decided");
    if (row.decision === "failed" || !row.output) return problem(c, 409, "Suggestion has no usable output");
    const output = parsed.data.output
      ? outputSchema(row.kind).safeParse(parsed.data.output)
      : outputSchema(row.kind).safeParse(row.output);
    if (!output.success) return problem(c, 400, "Invalid suggestion output", output.error.issues[0]?.message);
    const result = output.data as Record<string, unknown>;

    if (parsed.data.decision === "modified") {
      const [updated] = await db.update(aiSuggestions).set({ decision: "modified", output: result, decidedAt: new Date() })
        .where(eq(aiSuggestions.id, row.id)).returning();
      return c.json(suggestionDto(updated!));
    }
    if (parsed.data.decision === "rejected") {
      const [updated] = await db.update(aiSuggestions).set({ decision: "rejected", output: result, decidedAt: new Date() })
        .where(eq(aiSuggestions.id, row.id)).returning();
      return c.json(suggestionDto(updated!));
    }

    let resultBranchId: string | null = null;
    try {
      await db.transaction(async (tx) => {
        if (row.kind === "draft_branch") {
          if (!can(found.role, "branch:create") || !can(found.role, "plan:edit")) throw new PlanError(403, "Your role cannot accept a draft branch");
          const draft = DraftBranchOutput.parse(result);
          const existing = await tx.select().from(branches).where(and(
            eq(branches.projectId, found.project.id), sql`lower(${branches.name}) = lower(${draft.name})`,
          ));
          if (existing.length) throw new PlanError(409, "Branch name taken");
          const main = await ensureMainBranch(tx, found.project.id, c.get("user").id);
          const [branch] = await tx.insert(branches).values({
            id: uuidv7(), projectId: found.project.id, name: draft.name, description: draft.description,
            createdBy: c.get("user").id, baseCommitId: main.headCommitId, headCommitId: main.headCommitId,
          }).returning();
          await commitChangesInTransaction(tx, {
            projectId: found.project.id, branchId: branch!.id, userId: c.get("user").id,
            input: { baseCommitId: main.headCommitId, message: draft.message || "AI draft accepted", changes: draft.changes },
          });
          resultBranchId = branch!.id;
        } else if (row.kind === "prioritize") {
          if (!can(found.role, "plan:edit")) throw new PlanError(403, "Your role cannot edit plans");
          const priority = PriorityOutput.parse(result);
          const main = await ensureMainBranch(tx, found.project.id, c.get("user").id);
          const [head] = await tx.select().from(commits).where(eq(commits.id, main.headCommitId)).limit(1);
          const currentPlan = await planOf(tx, head!.plan);
          if (!row.taskId || !currentPlan[row.taskId]) throw new PlanError(409, "Task is no longer in the main plan");
          if (currentPlan[row.taskId]?.priorityLocked) throw new PlanError(409, "Priority is locked");
          await commitChangesInTransaction(tx, {
            projectId: found.project.id, branchId: main.id, userId: c.get("user").id,
            input: { baseCommitId: main.headCommitId, message: "accepted AI priority", changes: [
              { op: "set_fields", taskId: row.taskId, fields: { priority: priority.priority } },
            ] },
          });
        } else if (row.kind === "estimate") {
          if (!can(found.role, "execution:write")) throw new PlanError(403, "Your role cannot add subtasks");
          const estimate = EstimateOutput.parse(result);
          if (!row.taskId) throw new PlanError(404, "Task not found");
          const [task] = await tx.select().from(tasks).where(and(eq(tasks.id, row.taskId), eq(tasks.projectId, found.project.id))).limit(1);
          if (!task) throw new PlanError(404, "Task not found");
          const current = await tx.select().from(subtasks).where(eq(subtasks.taskId, task.id));
          for (const [index, step] of estimate.steps.entries()) {
            await tx.insert(subtasks).values({
              id: uuidv7(), projectId: found.project.id, taskId: task.id, title: step.title,
              estimatedMinutes: step.minutes, sort: current.length + index,
            });
          }
        }
        await tx.update(aiSuggestions).set({
          decision: "accepted", output: result, decidedAt: new Date(), resultBranchId,
        }).where(and(eq(aiSuggestions.id, row.id), eq(aiSuggestions.decision, row.decision)));
      });
    } catch (error) {
      if (error instanceof PlanError) return problem(c, error.status, error.message, undefined, error.extra);
      throw error;
    }
    const [updated] = await db.select().from(aiSuggestions).where(eq(aiSuggestions.id, row.id)).limit(1);
    return c.json(suggestionDto(updated!));
  });
}
