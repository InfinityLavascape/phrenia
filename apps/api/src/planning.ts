import { and, eq, inArray } from "drizzle-orm";
import {
  ancestors, applyResolutions, diffPlans, findSchedulingConflicts, listUnresolved, mergeBase,
  threeWayMerge, type CommitGraph, type Plan, type TaskPlan,
} from "@phrenia/planning-engine";
import type {
  BranchDto, CommitDto, CommitInput, MergeInput, MergePreviewDto, PlanFieldsInput, PlanDto,
} from "@phrenia/shared";
import { canonicalJson, hashFields } from "./canonical";
import type { Db } from "./db";
import { branches, commits, taskPlanVersions, tasks, user } from "./db/schema";
import { uuidv7 } from "./ids";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Q = Db | Tx;
export type BranchRow = typeof branches.$inferSelect;
export type CommitRow = typeof commits.$inferSelect;

export class PlanError extends Error {
  constructor(public status: 400 | 403 | 404 | 409 | 412, message: string, public extra: object = {}) { super(message); }
}

const short = (id: string) => id.slice(-4);

/** Every project has a main branch with an empty starting commit. Safe to call any time. */
export async function ensureMainBranch(q: Q, projectId: string, userId: string): Promise<BranchRow> {
  const find = async () => (await q.select().from(branches).where(and(eq(branches.projectId, projectId), eq(branches.isMain, true))).limit(1))[0];
  const existing = await find();
  if (existing) return existing;
  const rootId = uuidv7();
  await q.insert(commits).values({ id: rootId, projectId, parentIds: [], authorId: userId, message: "start", plan: {}, changes: [] });
  const [created] = await q.insert(branches).values({
    id: uuidv7(), projectId, name: "main", createdBy: userId, baseCommitId: rootId, headCommitId: rootId, isMain: true,
  }).onConflictDoNothing().returning();
  return created ?? (await find())!;
}

export async function loadGraph(q: Q, projectId: string): Promise<CommitGraph> {
  const rows = await q.select({ id: commits.id, parentIds: commits.parentIds, createdAt: commits.createdAt }).from(commits).where(eq(commits.projectId, projectId));
  return Object.fromEntries(rows.map((r) => [r.id, { id: r.id, parents: r.parentIds, createdAt: r.createdAt.getTime() }]));
}

export async function planOf(q: Q, map: Record<string, string>): Promise<Plan> {
  const versionIds = Object.values(map);
  if (versionIds.length === 0) return {};
  const rows = await q.select({ id: taskPlanVersions.id, taskId: taskPlanVersions.taskId, fields: taskPlanVersions.fields }).from(taskPlanVersions).where(inArray(taskPlanVersions.id, versionIds));
  const plan: Plan = {};
  for (const r of rows) plan[r.taskId] = r.fields as TaskPlan;
  return plan;
}

export function toBranchDto(b: BranchRow, graph: CommitGraph): BranchDto {
  return {
    id: b.id, projectId: b.projectId, name: b.name, description: b.description, status: b.status, isMain: b.isMain,
    baseCommitId: b.baseCommitId, headCommitId: b.headCommitId, headShort: short(b.headCommitId),
    commitCount: Math.max(0, ancestors(graph, b.headCommitId).size - 1),
    createdBy: b.createdBy, createdAt: b.createdAt.toISOString(),
  };
}

export async function getPlanDto(q: Q, projectId: string, branch: BranchRow): Promise<PlanDto> {
  const [head] = await q.select().from(commits).where(eq(commits.id, branch.headCommitId)).limit(1);
  const plan = await planOf(q, head!.plan);
  const ids = Object.keys(head!.plan);
  const rows = ids.length ? await q.select().from(tasks).where(and(eq(tasks.projectId, projectId), inArray(tasks.id, ids))) : [];
  rows.sort((a, b) => a.id.localeCompare(b.id));
  const graph = await loadGraph(q, projectId);
  return {
    branch: toBranchDto(branch, graph),
    tasks: rows.map((t) => ({
      task: { id: t.id, title: t.title, description: t.description, source: t.source, createdAt: t.createdAt.toISOString() },
      fields: (plan[t.id] ?? {}) as Record<string, string | number | boolean | string[]>,
    })),
  };
}

const asMs = (s: string) => Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s);

/** Sets or clears fields. null clears. Rejects a window that ends before it starts. */
function applyFields(old: TaskPlan, input: PlanFieldsInput | undefined): TaskPlan {
  const out: TaskPlan = { ...old };
  for (const [k, v] of Object.entries(input ?? {})) {
    if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) delete out[k];
    else out[k] = v as TaskPlan[string];
  }
  if (typeof out.windowStart === "string" && typeof out.windowEnd === "string" && asMs(out.windowEnd) < asMs(out.windowStart))
    throw new PlanError(400, "The window cannot end before it starts");
  return out;
}

function describe(summary: { taskId: string; change: string; fields?: string[] }[], titles: Map<string, string>): string {
  if (summary.length === 1) {
    const s = summary[0]!, t = `"${titles.get(s.taskId) ?? "task"}"`;
    if (s.change === "added") return `added ${t}`;
    if (s.change === "removed") return `removed ${t} from the plan`;
    return `changed ${t}${s.fields?.length ? ` (${s.fields.join(", ")})` : ""}`;
  }
  return `${summary.length} changes`;
}

/**
 * Applies a set of changes to a branch as ONE new commit. Everything happens in a transaction, and the
 * branch only moves if it is still where the client last saw it (compare and swap).
 */
export async function commitChanges(db: Db, o: { projectId: string; branchId: string; userId: string; input: CommitInput }) {
  return db.transaction((tx) => commitChangesInTransaction(tx, o));
}

export async function commitChangesInTransaction(
  tx: Tx,
  o: { projectId: string; branchId: string; userId: string; input: CommitInput; taskSource?: "manual" | "canvas" },
) {
    const stale = (current?: string) => new PlanError(412, "This branch changed since you loaded it", { currentHeadCommitId: current });
    const [branch] = await tx.select().from(branches).where(and(eq(branches.id, o.branchId), eq(branches.projectId, o.projectId))).limit(1);
    if (!branch) throw new PlanError(404, "Branch not found");
    if (branch.headCommitId !== o.input.baseCommitId) throw stale(branch.headCommitId);

    const [parent] = await tx.select().from(commits).where(eq(commits.id, branch.headCommitId)).limit(1);
    const oldMap = parent!.plan;
    const oldPlan = await planOf(tx, oldMap);
    const working: Plan = structuredClone(oldPlan);
    const titles = new Map<string, string>();
    const createdTaskIds: string[] = [];

    for (const op of o.input.changes) {
      if (op.op === "add_task") {
        const id = uuidv7();
        await tx.insert(tasks).values({
          id, projectId: o.projectId, title: op.title, description: op.description ?? "",
          createdBy: o.userId, source: o.taskSource ?? "manual",
        });
        createdTaskIds.push(id);
        titles.set(id, op.title);
        working[id] = applyFields({}, op.fields);
      } else {
        const [row] = await tx.select().from(tasks).where(and(eq(tasks.id, op.taskId), eq(tasks.projectId, o.projectId))).limit(1);
        if (!row) throw new PlanError(404, "Task not found");
        titles.set(row.id, row.title);
        if (op.op === "add_to_plan") {
          if (working[row.id]) throw new PlanError(400, `"${row.title}" is already in this plan`);
          working[row.id] = applyFields({}, op.fields);
        } else if (op.op === "set_fields") {
          if (!working[row.id]) throw new PlanError(400, `"${row.title}" is not in this plan`);
          working[row.id] = applyFields(working[row.id]!, op.fields);
        } else {
          if (!working[row.id]) throw new PlanError(400, `"${row.title}" is not in this plan`);
          delete working[row.id];
        }
      }
    }

    // One immutable version per changed task. Identical field sets share a version.
    const newMap: Record<string, string> = {};
    for (const [taskId, fields] of Object.entries(working)) {
      if (oldMap[taskId] && canonicalJson(oldPlan[taskId]) === canonicalJson(fields)) { newMap[taskId] = oldMap[taskId]!; continue; }
      const contentHash = hashFields(fields);
      const [found] = await tx.select().from(taskPlanVersions).where(and(eq(taskPlanVersions.taskId, taskId), eq(taskPlanVersions.contentHash, contentHash))).limit(1);
      if (found) newMap[taskId] = found.id;
      else {
        const id = uuidv7();
        await tx.insert(taskPlanVersions).values({ id, taskId, fields, contentHash });
        newMap[taskId] = id;
      }
    }
    if (canonicalJson(newMap) === canonicalJson(oldMap)) throw new PlanError(400, "Nothing changed");

    const summary = diffPlans(oldPlan, working).map((c) => ({ taskId: c.taskId, change: c.change, ...(c.fields ? { fields: c.fields } : {}) }));
    const commitId = uuidv7();
    const message = o.input.message?.trim() || describe(summary, titles);
    const [commit] = await tx.insert(commits).values({ id: commitId, projectId: o.projectId, parentIds: [branch.headCommitId], authorId: o.userId, message, plan: newMap, changes: summary }).returning();

    const moved = await tx.update(branches).set({ headCommitId: commitId }).where(and(eq(branches.id, branch.id), eq(branches.headCommitId, o.input.baseCommitId))).returning();
    if (moved.length === 0) throw stale();
    return { commit: commit!, createdTaskIds };
}

export async function historyOf(q: Q, projectId: string, headId: string, limit: number): Promise<CommitDto[]> {
  const graph = await loadGraph(q, projectId);
  const keep = ancestors(graph, headId);
  const rows = (await q.select().from(commits).where(eq(commits.projectId, projectId))).filter((c) => keep.has(c.id));
  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
  const top = rows.slice(0, limit);
  const authorIds = [...new Set(top.map((c) => c.authorId))];
  const people = authorIds.length ? await q.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, authorIds)) : [];
  const nameBy = new Map(people.map((p) => [p.id, p.name]));
  return top.map((c) => toCommitDto(c, nameBy.get(c.authorId) ?? "someone"));
}

export function toCommitDto(c: CommitRow, authorName: string): CommitDto {
  return { id: c.id, parentIds: c.parentIds, authorId: c.authorId, authorName, message: c.message, createdAt: c.createdAt.toISOString(), changes: c.changes };
}
