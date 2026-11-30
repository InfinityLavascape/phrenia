import { describe, expect, it } from "vitest";
import { findSchedulingConflicts, type Plan } from "./index";

describe("scheduling warnings", () => {
  it("treats date-only windows as whole days: touching days overlap, adjacent days do not", () => {
    const plan: Plan = {
      a: { assigneeId: "you", windowStart: "2026-12-01", windowEnd: "2026-12-05" },
      b: { assigneeId: "you", windowStart: "2026-12-05", windowEnd: "2026-12-08" },   // starts on a's last day
      c: { assigneeId: "you", windowStart: "2026-12-06", windowEnd: "2026-12-09" },   // starts the day after a
    };
    const w = findSchedulingConflicts(plan).filter((x) => x.kind === "overlap").map((x) => x.taskIds.join("+"));
    expect(w).toEqual(["a+b", "b+c"]);
  });
  it("lets tasks overlap when someone else does them, or when marked parallel", () => {
    const plan: Plan = {
      a: { assigneeId: "you", windowStart: "2026-12-01", windowEnd: "2026-12-05" },
      b: { assigneeId: "linh", windowStart: "2026-12-01", windowEnd: "2026-12-05" },
      c: { assigneeId: "you", parallel: true, windowStart: "2026-12-01", windowEnd: "2026-12-05" },
    };
    expect(findSchedulingConflicts(plan)).toEqual([]);
  });
  it("a date-only deadline allows work through the end of that day", () => {
    const ok = findSchedulingConflicts({ a: { deadline: "2026-12-05", windowStart: "2026-12-01", windowEnd: "2026-12-05" } });
    const late = findSchedulingConflicts({ a: { deadline: "2026-12-05", windowStart: "2026-12-01", windowEnd: "2026-12-06" } });
    expect(ok).toEqual([]);
    expect(late).toEqual([{ kind: "after_deadline", taskIds: ["a"] }]);
  });
  it("warns when a task starts before the task it depends on ends", () => {
    const plan: Plan = {
      a: { windowStart: "2026-12-01", windowEnd: "2026-12-05" },
      b: { dependsOn: ["a"], windowStart: "2026-12-04", windowEnd: "2026-12-08" },
    };
    expect(findSchedulingConflicts(plan)).toEqual([{ kind: "before_dependency", taskIds: ["b", "a"] }]);
  });
  it("ignores a dependency that is not planned", () => {
    expect(findSchedulingConflicts({ b: { dependsOn: ["a"], windowStart: "2026-12-04", windowEnd: "2026-12-08" } })).toEqual([]);
  });
  it("warns about calendar busy times of the assignee only", () => {
    const plan: Plan = { a: { assigneeId: "you", windowStart: "2026-12-01T09:00:00Z", windowEnd: "2026-12-01T12:00:00Z" } };
    const busy = { you: [{ start: "2026-12-01T11:00:00Z", end: "2026-12-01T13:00:00Z" }], linh: [{ start: "2026-12-01T09:00:00Z", end: "2026-12-01T12:00:00Z" }] };
    const w = findSchedulingConflicts(plan, { busy });
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ kind: "busy", assigneeId: "you" });
  });
  it("warns when a task is scheduled outside its sprint, without moving anything", () => {
    const plan: Plan = { a: { windowStart: "2026-12-12", windowEnd: "2026-12-16" } };
    const before = JSON.stringify(plan);
    const w = findSchedulingConflicts(plan, { sprintByTask: { a: { start: "2026-11-30", end: "2026-12-13" } } });
    expect(w).toEqual([{ kind: "outside_sprint", taskIds: ["a"] }]);
    expect(JSON.stringify(plan)).toBe(before);
  });
  it("skips tasks that are not in the plan, and tasks without a readable window", () => {
    const plan: Plan = {
      a: { inPlan: false, assigneeId: "you", windowStart: "2026-12-01", windowEnd: "2026-12-05" },
      b: { assigneeId: "you", windowStart: "2026-12-01", windowEnd: "2026-12-05" },
      c: { assigneeId: "you", windowStart: "not a date", windowEnd: "2026-12-05" },
    };
    expect(findSchedulingConflicts(plan)).toEqual([]);
  });
});
