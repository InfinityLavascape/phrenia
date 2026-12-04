import { and, eq, inArray } from "drizzle-orm";
import type { CanvasSettingsInput } from "@phrenia/shared";
import { commitChangesInTransaction, ensureMainBranch, planOf } from "../planning";
import { canonicalJson, hashFields } from "../canonical";
import type { Db } from "../db";
import {
  branches, commits, integrationMappings, integrationObjects, tasks,
} from "../db/schema";
import { uuidv7 } from "../ids";
import type { CanvasClient, CanvasItem } from "./canvas";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type CanvasSnapshot = {
  courseId: number;
  title: string;
  dueAt: string | null;
  url: string | null;
};

function importedTitle(title: string): string {
  return title.trim().slice(0, 120);
}

function snapshotFor(item: CanvasItem, courseId: number): CanvasSnapshot {
  if (!Number.isSafeInteger(item.id) || item.id < 1 || typeof item.title !== "string" || !item.title.trim()) {
    throw new Error("Canvas returned an assignment or quiz without a valid id and title");
  }
  if (item.due_at != null && (typeof item.due_at !== "string" || !Number.isFinite(Date.parse(item.due_at)))) {
    throw new Error(`Canvas returned an invalid deadline for item ${item.id}`);
  }
  return {
    courseId,
    title: item.title.trim(),
    dueAt: item.due_at ?? null,
    url: typeof item.html_url === "string" ? item.html_url : null,
  };
}

function readSnapshot(value: Record<string, unknown>): CanvasSnapshot | null {
  const { courseId, title, dueAt, url } = value;
  if (
    typeof courseId !== "number" || !Number.isSafeInteger(courseId) || courseId < 1 ||
    typeof title !== "string" || !title.trim() ||
    (dueAt !== null && (typeof dueAt !== "string" || !Number.isFinite(Date.parse(dueAt)))) ||
    (url !== null && typeof url !== "string")
  ) return null;
  return { courseId, title, dueAt, url };
}

export function parseCanvasSnapshot(value: Record<string, unknown> | null): CanvasSnapshot {
  const snapshot = value ? readSnapshot(value) : null;
  if (!snapshot) throw new Error("Stored Canvas snapshot is invalid");
  return snapshot;
}

function externalId(kind: "assignment" | "quiz", courseId: number, itemId: number): string {
  return `course:${courseId}:${kind}:${itemId}`;
}

function planFields(dueAt: string | null) {
  return dueAt ? { deadline: dueAt, isDateOnly: false } : { deadline: null, isDateOnly: null };
}

async function applyItems(
  tx: Tx,
  options: {
    connectionId: string;
    projectId: string;
    userId: string;
    items: { externalId: string; kind: "canvas_assignment" | "canvas_quiz"; snapshot: CanvasSnapshot }[];
    selectedCourseIds: number[];
    deadlineRule: CanvasSettingsInput["deadlineRule"];
  },
) {
  const now = new Date();
  const [main] = await tx.select().from(branches).where(and(
    eq(branches.projectId, options.projectId), eq(branches.isMain, true),
  )).limit(1);
  const branch = main ?? await ensureMainBranch(tx, options.projectId, options.userId);
  const [head] = await tx.select().from(commits).where(eq(commits.id, branch.headCommitId)).limit(1);
  if (!head) throw new Error("Canvas sync could not find the main branch head");
  const oldPlan = await planOf(tx, head.plan);
  const linked = await tx.select().from(integrationObjects).where(eq(integrationObjects.connectionId, options.connectionId));
  const byExternalId = new Map(linked.map((object) => [object.externalId, object]));
  const taskIds = linked.flatMap((object) => object.taskId ? [object.taskId] : []);
  const linkedTasks = taskIds.length
    ? await tx.select().from(tasks).where(and(eq(tasks.projectId, options.projectId), inArray(tasks.id, taskIds)))
    : [];
  const taskById = new Map(linkedTasks.map((task) => [task.id, task]));
  const seen = new Set<string>();
  const changes: Parameters<typeof commitChangesInTransaction>[1]["input"]["changes"] = [];
  const newObjects: { externalId: string; kind: "canvas_assignment" | "canvas_quiz"; snapshot: CanvasSnapshot; taskIndex: number }[] = [];
  const objectUpdates: {
    id: string;
    contentHash: string;
    sourceSnapshot: Record<string, unknown>;
    pendingSnapshot: CanvasSnapshot | null;
    status: "active" | "needs_review";
  }[] = [];
  let objectsUpdated = 0;

  for (const item of options.items) {
    if (seen.has(item.externalId)) continue;
    seen.add(item.externalId);
    const snapshotHash = hashFields(item.snapshot);
    const object = byExternalId.get(item.externalId);
    const task = object?.taskId ? taskById.get(object.taskId) : undefined;
    if (!object || !task) {
      const taskIndex = changes.length;
      changes.push({
        op: "add_task",
        title: importedTitle(item.snapshot.title),
        fields: planFields(item.snapshot.dueAt),
      });
      newObjects.push({ ...item, taskIndex });
      if (object) objectsUpdated += 1;
      continue;
    }

    const previous = readSnapshot(object.sourceSnapshot);
    const oldTitle = previous ? importedTitle(previous.title) : null;
    const titleChangedUpstream = previous !== null && previous.title !== item.snapshot.title;
    const titleEdited = oldTitle !== null && task.title !== oldTitle;
    const titleConflict = titleChangedUpstream && titleEdited &&
      task.title !== importedTitle(item.snapshot.title);
    const plan = oldPlan[task.id];
    const currentDeadline = typeof plan?.deadline === "string" ? plan.deadline : null;
    const deadlineChangedUpstream = previous !== null && previous.dueAt !== item.snapshot.dueAt;
    const deadlineEdited = plan !== undefined && previous !== null && currentDeadline !== previous.dueAt;
    const deadlineConflict = deadlineChangedUpstream && deadlineEdited && currentDeadline !== item.snapshot.dueAt;
    const needsReview = titleConflict || (deadlineConflict && options.deadlineRule === "ask");
    const applyDeadline = plan !== undefined && deadlineChangedUpstream &&
      (!deadlineEdited || options.deadlineRule === "use_canvas");

    if (titleChangedUpstream && !titleEdited) {
      await tx.update(tasks).set({ title: importedTitle(item.snapshot.title) }).where(eq(tasks.id, task.id));
    }
    if (applyDeadline && (currentDeadline !== item.snapshot.dueAt)) {
      changes.push({ op: "set_fields", taskId: task.id, fields: planFields(item.snapshot.dueAt) });
    }

    const sourceSnapshot = needsReview ? object.sourceSnapshot : item.snapshot;
    const pendingSnapshot = needsReview ? item.snapshot : null;
    const nextStatus = needsReview ? "needs_review" : "active";
    if (
      object.contentHash !== (needsReview ? object.contentHash : snapshotHash) ||
      canonicalJson(object.pendingSnapshot) !== canonicalJson(pendingSnapshot) ||
      object.status !== nextStatus
    ) objectsUpdated += 1;
    objectUpdates.push({
      id: object.id,
      contentHash: needsReview ? object.contentHash : snapshotHash,
      sourceSnapshot,
      pendingSnapshot,
      status: nextStatus,
    });
  }

  let createdTaskIds: string[] = [];
  if (changes.length) {
    const result = await commitChangesInTransaction(tx, {
      projectId: options.projectId,
      branchId: branch.id,
      userId: options.userId,
      taskSource: "canvas",
      input: {
        baseCommitId: branch.headCommitId,
        message: "sync Canvas assignments and quizzes",
        changes,
      },
    });
    createdTaskIds = result.createdTaskIds;
  }

  const taskIdsForCreated = new Map<number, string>();
  let nextCreatedTask = 0;
  for (let index = 0; index < changes.length; index += 1) {
    if (changes[index]!.op === "add_task") {
      const taskId = createdTaskIds[nextCreatedTask++];
      if (!taskId) throw new Error("Canvas sync could not associate an imported task with its source item");
      taskIdsForCreated.set(index, taskId);
    }
  }

  for (const object of objectUpdates) {
    await tx.update(integrationObjects).set({
      contentHash: object.contentHash,
      sourceSnapshot: object.sourceSnapshot,
      pendingSnapshot: object.pendingSnapshot,
      status: object.status,
      lastSeenAt: now,
      updatedAt: now,
    }).where(eq(integrationObjects.id, object.id));
  }

  for (const item of newObjects) {
    if (byExternalId.has(item.externalId)) continue;
    const taskId = taskIdsForCreated.get(item.taskIndex);
    if (!taskId) throw new Error("Canvas sync could not find the imported task id");
    const id = uuidv7();
    await tx.insert(integrationObjects).values({
      id,
      connectionId: options.connectionId,
      externalId: item.externalId,
      kind: item.kind,
      taskId,
      sourceSnapshot: item.snapshot,
      contentHash: hashFields(item.snapshot),
      status: "active",
      lastSeenAt: now,
      updatedAt: now,
    });
    await tx.insert(integrationMappings).values({
      id: uuidv7(), integrationObjectId: id, taskId, createdBy: options.userId,
    });
  }

  for (const item of newObjects) {
    const taskId = taskIdsForCreated.get(item.taskIndex)!;
    const existing = byExternalId.get(item.externalId);
    if (!existing) continue;
    await tx.update(integrationObjects).set({
      kind: item.kind,
      taskId,
      sourceSnapshot: item.snapshot,
      pendingSnapshot: null,
      contentHash: hashFields(item.snapshot),
      status: "active",
      lastSeenAt: now,
      updatedAt: now,
    }).where(eq(integrationObjects.id, existing.id));
    await tx.insert(integrationMappings).values({
      id: uuidv7(), integrationObjectId: existing.id, taskId, createdBy: options.userId,
    }).onConflictDoNothing();
  }

  let missing = 0;
  for (const object of linked) {
    if (seen.has(object.externalId)) continue;
    const snapshot = readSnapshot(object.sourceSnapshot);
    if (!snapshot || !options.selectedCourseIds.includes(snapshot.courseId) || object.status === "missing") continue;
    await tx.update(integrationObjects).set({ status: "missing", updatedAt: now })
      .where(eq(integrationObjects.id, object.id));
    missing += 1;
    objectsUpdated += 1;
  }

  return {
    objectsSeen: seen.size,
    objectsCreated: newObjects.filter((item) => !byExternalId.has(item.externalId)).length,
    objectsUpdated,
    missing,
  };
}

export async function syncCanvas(
  db: Db,
  options: {
    connectionId: string;
    projectId: string;
    userId: string;
    settings: CanvasSettingsInput;
    client: CanvasClient;
  },
) {
  const items: { externalId: string; kind: "canvas_assignment" | "canvas_quiz"; snapshot: CanvasSnapshot }[] = [];
  for (const courseId of options.settings.selectedCourseIds) {
    const assignments = await options.client.listAssignments(courseId);
    const quizzes = await options.client.listQuizzes(courseId);
    for (const item of assignments) {
      const snapshot = snapshotFor(item, courseId);
      items.push({
        externalId: externalId("assignment", courseId, item.id),
        kind: "canvas_assignment",
        snapshot,
      });
    }
    for (const item of quizzes) {
      const snapshot = snapshotFor(item, courseId);
      items.push({
        externalId: externalId("quiz", courseId, item.id),
        kind: "canvas_quiz",
        snapshot,
      });
    }
  }
  return db.transaction((tx) => applyItems(tx, {
    connectionId: options.connectionId,
    projectId: options.projectId,
    userId: options.userId,
    items,
    selectedCourseIds: options.settings.selectedCourseIds,
    deadlineRule: options.settings.deadlineRule,
  }));
}
