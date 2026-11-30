import { and, eq } from "drizzle-orm";
import {
  applyResolutions, diffPlans, findSchedulingConflicts, listUnresolved, mergeBase,
  threeWayMerge, type Plan,
} from "@phrenia/planning-engine";
import type { MergeInput, MergePreviewDto } from "@phrenia/shared";
import { canonicalJson, hashFields } from "./canonical";
import type { Db } from "./db";
import { branches, commits, taskPlanVersions, user } from "./db/schema";
import { uuidv7 } from "./ids";
import {
  PlanError, getPlanDto, loadGraph, planOf, toBranchDto, toCommitDto,
  type BranchRow,
} from "./planning";

async function plansForCommits(db: Db | Parameters<Parameters<Db["transaction"]>[0]>[0], projectId: string, baseId: string | null, oursId: string, theirsId: string) {
  const base = baseId ? (await db.select().from(commits).where(and(eq(commits.id, baseId), eq(commits.projectId, projectId))).limit(1))[0] : undefined;
  const ours = (await db.select().from(commits).where(and(eq(commits.id, oursId), eq(commits.projectId, projectId))).limit(1))[0];
  const theirs = (await db.select().from(commits).where(and(eq(commits.id, theirsId), eq(commits.projectId, projectId))).limit(1))[0];
  if (!ours || !theirs) throw new PlanError(404, "Commit not found");
  return {
    base: base ? await planOf(db as never, base.plan) : {} as Plan,
    ours: await planOf(db as never, ours.plan),
    theirs: await planOf(db as never, theirs.plan),
  };
}

export async function buildMergePreview(db: Db | Parameters<Parameters<Db["transaction"]>[0]>[0], projectId: string, source: BranchRow, target: BranchRow): Promise<MergePreviewDto> {
  const graph = await loadGraph(db as never, projectId);
  const mb = mergeBase(graph, target.headCommitId, source.headCommitId);
  const plans = await plansForCommits(db, projectId, mb.base, target.headCommitId, source.headCommitId);
  const result = threeWayMerge(plans.base, plans.ours, plans.theirs);
  return {
    source: toBranchDto(source, graph),
    target: toBranchDto(target, graph),
    baseCommitId: mb.base,
    ambiguousBase: mb.ambiguous,
    fastForward: mb.fastForward,
    conflicts: result.conflicts as MergePreviewDto["conflicts"],
    incoming: result.incoming,
    mergedTaskIds: Object.keys(result.merged).sort(),
    warnings: findSchedulingConflicts(result.merged) as MergePreviewDto["warnings"],
  };
}

export async function mergeBranch(db: Db, o: { projectId: string; sourceBranchId: string; userId: string; input: MergeInput }) {
  return db.transaction(async (tx) => {
    const stale = (current?: string) => new PlanError(412, "The target branch changed since you opened it", { currentHeadCommitId: current });
    const [source] = await tx.select().from(branches).where(and(eq(branches.id, o.sourceBranchId), eq(branches.projectId, o.projectId))).limit(1);
    const [target] = await tx.select().from(branches).where(and(eq(branches.id, o.input.targetBranchId), eq(branches.projectId, o.projectId))).limit(1);
    if (!source || !target) throw new PlanError(404, "Branch not found");
    if (target.headCommitId !== o.input.baseCommitId) throw stale(target.headCommitId);

    const preview = await buildMergePreview(tx, o.projectId, source, target);
    const plans = await plansForCommits(tx, o.projectId, preview.baseCommitId, target.headCommitId, source.headCommitId);
    const result = threeWayMerge(plans.base, plans.ours, plans.theirs);
    const resolutions = o.input.resolutions as Parameters<typeof applyResolutions>[1];
    const unresolved = listUnresolved(result, resolutions);
    if (unresolved.length) throw new PlanError(400, "Resolve merge conflicts first", { unresolved });
    const merged = applyResolutions(result, resolutions);

    const targetCommit = (await tx.select().from(commits).where(eq(commits.id, target.headCommitId)).limit(1))[0]!;
    const newMap: Record<string, string> = {};
    for (const [taskId, fields] of Object.entries(merged)) {
      if (plans.ours[taskId] && canonicalJson(plans.ours[taskId]) === canonicalJson(fields) && targetCommit.plan[taskId]) {
        newMap[taskId] = targetCommit.plan[taskId];
        continue;
      }
      const contentHash = hashFields(fields);
      const [found] = await tx.select().from(taskPlanVersions).where(and(eq(taskPlanVersions.taskId, taskId), eq(taskPlanVersions.contentHash, contentHash))).limit(1);
      if (found) newMap[taskId] = found.id;
      else {
        const id = uuidv7();
        await tx.insert(taskPlanVersions).values({ id, taskId, fields, contentHash });
        newMap[taskId] = id;
      }
    }

    const summary = diffPlans(plans.ours, merged).map((c) => ({ taskId: c.taskId, change: c.change, ...(c.fields ? { fields: c.fields } : {}) }));
    const commitId = uuidv7();
    const [commit] = await tx.insert(commits).values({
      id: commitId,
      projectId: o.projectId,
      parentIds: [target.headCommitId, source.headCommitId],
      authorId: o.userId,
      message: o.input.message?.trim() || `merge ${source.name} into ${target.name}`,
      plan: newMap,
      changes: summary,
    }).returning();
    const moved = await tx.update(branches).set({ headCommitId: commitId })
      .where(and(eq(branches.id, target.id), eq(branches.headCommitId, o.input.baseCommitId))).returning();
    if (moved.length === 0) throw stale();
    await tx.update(branches).set({ status: "merged" }).where(eq(branches.id, source.id));

    const graph = await loadGraph(tx, o.projectId);
    const sourceAfter = (await tx.select().from(branches).where(eq(branches.id, source.id)).limit(1))[0]!;
    const person = (await tx.select({ name: user.name }).from(user).where(eq(user.id, o.userId)).limit(1))[0];
    return {
      commit: toCommitDto(commit!, person?.name ?? "someone"),
      plan: await getPlanDto(tx, o.projectId, moved[0]!),
      source: toBranchDto(sourceAfter, graph),
    };
  });
}
