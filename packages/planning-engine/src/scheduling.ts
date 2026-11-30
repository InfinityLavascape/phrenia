import { endOf, overlaps, toRange } from "./dates";
import type { Plan } from "./types";

export interface Interval { start: string; end: string }

export interface SchedulingContext {
  /** Busy times by person (assignee id), for example from Google Calendar FreeBusy. */
  busy?: Record<string, Interval[]>;
  /** Sprint dates by task id. Sprint membership is project-level, so the engine only warns. */
  sprintByTask?: Record<string, Interval>;
}

export type SchedulingWarning =
  | { kind: "overlap"; taskIds: [string, string]; assigneeId: string }
  | { kind: "after_deadline"; taskIds: [string] }
  | { kind: "before_dependency"; taskIds: [string, string] } // [task, the task it waits for]
  | { kind: "busy"; taskIds: [string]; assigneeId: string; interval: Interval }
  | { kind: "outside_sprint"; taskIds: [string] };

/** Warnings only. Nothing is ever moved or changed. Date-only values cover their whole day (UTC). */
export function findSchedulingConflicts(plan: Plan, ctx: SchedulingContext = {}): SchedulingWarning[] {
  const out: SchedulingWarning[] = [];
  const ids = Object.keys(plan).filter((id) => plan[id]!.inPlan !== false).sort();
  const ranges = new Map(ids.map((id) => [id, toRange(plan[id]!.windowStart, plan[id]!.windowEnd)] as const));

  for (const id of ids) {
    const t = plan[id]!, r = ranges.get(id);
    if (!r) continue;

    if (typeof t.deadline === "string" && r.end > endOf(t.deadline)) out.push({ kind: "after_deadline", taskIds: [id] });

    for (const dep of Array.isArray(t.dependsOn) ? [...t.dependsOn].sort() : []) {
      const dr = ranges.get(dep);
      if (dr && r.start < dr.end) out.push({ kind: "before_dependency", taskIds: [id, dep] });
    }

    const sprint = ctx.sprintByTask?.[id];
    const sr = sprint && toRange(sprint.start, sprint.end);
    if (sr && (r.start < sr.start || r.end > sr.end)) out.push({ kind: "outside_sprint", taskIds: [id] });

    const who = typeof t.assigneeId === "string" ? t.assigneeId : "";
    for (const iv of who ? ctx.busy?.[who] ?? [] : []) {
      const br = toRange(iv.start, iv.end);
      if (br && overlaps(r, br)) out.push({ kind: "busy", taskIds: [id], assigneeId: who, interval: iv });
    }
  }

  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = plan[ids[i]!]!, b = plan[ids[j]!]!;
    const ra = ranges.get(ids[i]!), rb = ranges.get(ids[j]!);
    if (!ra || !rb || a.assigneeId == null || a.assigneeId !== b.assigneeId) continue;
    if (a.parallel === true || b.parallel === true) continue;
    if (overlaps(ra, rb)) out.push({ kind: "overlap", taskIds: [ids[i]!, ids[j]!], assigneeId: String(a.assigneeId) });
  }
  return out;
}
