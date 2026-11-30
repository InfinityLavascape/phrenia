import type { Conflict, FieldValue, IncomingChange, MergeResult, Plan, PlanChange, Resolutions, TaskPlan } from "./types";

/** Fields that hold sets. Two people adding or removing different items both win. */
export const SET_FIELDS: ReadonlySet<string> = new Set(["dependsOn"]);

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const sortedIds = (...plans: Plan[]): string[] => [...new Set(plans.flatMap((p) => Object.keys(p)))].sort();
const sortedFields = (...tasks: (TaskPlan | undefined)[]): string[] => [...new Set(tasks.flatMap((t) => (t ? Object.keys(t) : [])))].sort();

export function conflictKey(c: Conflict): string {
  return c.kind === "field" ? `${c.taskId}:${c.field}` : c.taskId;
}

export function diffPlans(a: Plan, b: Plan): PlanChange[] {
  const out: PlanChange[] = [];
  for (const id of sortedIds(a, b)) {
    const x = a[id], y = b[id];
    if (x && !y) out.push({ taskId: id, change: "removed" });
    else if (!x && y) out.push({ taskId: id, change: "added" });
    else if (x && y && !same(x, y)) out.push({ taskId: id, change: "changed", fields: sortedFields(x, y).filter((f) => !same(x[f], y[f])) });
  }
  return out;
}

/** An empty set and a missing set mean the same thing, so plans are compared with empty sets removed. */
export function normalizeTask(t: TaskPlan): TaskPlan {
  const out: TaskPlan = { ...t };
  for (const f of SET_FIELDS) {
    const v = out[f];
    if (Array.isArray(v)) {
      const items = [...new Set(v)].sort();
      if (items.length === 0) delete out[f]; else out[f] = items;
    }
  }
  return out;
}
export const normalizePlan = (p: Plan): Plan => Object.fromEntries(Object.entries(p).map(([id, t]) => [id, normalizeTask(t)]));

function asList(v: FieldValue | undefined): string[] {
  return Array.isArray(v) ? v : [];
}

function mergeSets(base: FieldValue | undefined, ours: FieldValue | undefined, theirs: FieldValue | undefined): FieldValue | undefined {
  const b = new Set(asList(base)), o = new Set(asList(ours)), t = new Set(asList(theirs));
  const out = new Set<string>();
  for (const x of b) if (o.has(x) && t.has(x)) out.add(x);   // kept by both
  for (const x of o) if (!b.has(x)) out.add(x);              // added by ours
  for (const x of t) if (!b.has(x)) out.add(x);              // added by theirs
  return out.size === 0 ? undefined : [...out].sort();
}

/** Which side-of-theirs changes went in. Shown to the user as "combine automatically". */
function incomingChanges(base: Plan, theirs: Plan, conflicts: Conflict[]): IncomingChange[] {
  const bad = new Set(conflicts.map(conflictKey));
  const out: IncomingChange[] = [];
  for (const id of sortedIds(base, theirs)) {
    const b = base[id], t = theirs[id];
    if (!b && t) out.push({ taskId: id, kind: "added", status: bad.has(id) ? "conflict" : "applied" });
    else if (b && !t) out.push({ taskId: id, kind: "removed", status: bad.has(id) ? "conflict" : "applied" });
    else if (b && t) {
      for (const f of sortedFields(b, t)) if (!same(b[f], t[f]))
        out.push({ taskId: id, kind: "changed", field: f, status: bad.has(`${id}:${f}`) || bad.has(id) ? "conflict" : "applied" });
    }
  }
  return out;
}

export function threeWayMerge(rawBase: Plan, rawOurs: Plan, rawTheirs: Plan): MergeResult {
  const base = normalizePlan(rawBase), ours = normalizePlan(rawOurs), theirs = normalizePlan(rawTheirs);
  const merged: Plan = {};
  const conflicts: Conflict[] = [];

  for (const id of sortedIds(base, ours, theirs)) {
    const b = base[id], o = ours[id], t = theirs[id];

    if (same(o, t)) { if (o) merged[id] = o; continue; }

    if (!o || !t) {
      const edited = (o ?? t) as TaskPlan;
      if (!b) { merged[id] = edited; continue; }           // added on one side only
      if (same(edited, b)) continue;                        // removed on one side, untouched on the other
      conflicts.push({ kind: "edit_delete", taskId: id, deletedBy: o ? "theirs" : "ours", base: b, edited });
      continue;
    }

    const bf: TaskPlan = b ?? {};
    const result: TaskPlan = {};
    for (const f of sortedFields(bf, o, t)) {
      const bv = bf[f], ov = o[f], tv = t[f];
      if (same(ov, tv)) { if (ov !== undefined) result[f] = ov; }
      else if (SET_FIELDS.has(f)) { const v = mergeSets(bv, ov, tv); if (v !== undefined) result[f] = v; }
      else if (same(ov, bv)) { if (tv !== undefined) result[f] = tv; }
      else if (same(tv, bv)) { if (ov !== undefined) result[f] = ov; }
      else conflicts.push({ kind: "field", taskId: id, field: f, base: bv, ours: ov, theirs: tv });
    }
    merged[id] = result;
  }
  conflicts.sort((a, b) => conflictKey(a).localeCompare(conflictKey(b)));
  return { merged, conflicts, incoming: incomingChanges(base, theirs, conflicts) };
}

/** Keys of conflicts that still have no choice. The merge button stays off while this is not empty. */
export function listUnresolved(result: MergeResult, choices: Resolutions): string[] {
  return result.conflicts.map(conflictKey).filter((k) => choices[k] === undefined);
}

/** Applies the user's choices. Throws if any conflict has none, so nothing is ever half-applied. */
export function applyResolutions(result: MergeResult, choices: Resolutions): Plan {
  const missing = listUnresolved(result, choices);
  if (missing.length) throw new Error(`Unresolved conflict: ${missing.join(", ")}`);
  const plan: Plan = structuredClone(result.merged);
  for (const c of result.conflicts) {
    const choice = choices[conflictKey(c)]!;
    if (c.kind === "field") {
      let value: FieldValue | undefined;
      if (choice === "ours") value = c.ours;
      else if (choice === "theirs") value = c.theirs;
      else if (typeof choice === "object") value = choice.custom;
      else throw new Error(`Invalid choice for ${conflictKey(c)}`);
      const task = (plan[c.taskId] ??= {});
      if (value === undefined) delete task[c.field]; else task[c.field] = value;
    } else if (choice === "keep") plan[c.taskId] = structuredClone(c.edited);
    else if (choice !== "delete") throw new Error(`Invalid choice for ${conflictKey(c)}`);
  }
  return plan;
}

/** Convenience for tests and tools: resolve every conflict the same way. */
export function resolveAll(result: MergeResult, side: "ours" | "theirs"): Plan {
  const choices: Resolutions = {};
  for (const c of result.conflicts) choices[conflictKey(c)] = c.kind === "field" ? side : (c.deletedBy === side ? "delete" : "keep");
  return applyResolutions(result, choices);
}
