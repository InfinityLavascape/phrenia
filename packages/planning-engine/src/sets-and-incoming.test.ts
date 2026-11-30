import { describe, expect, it } from "vitest";
import { applyResolutions, listUnresolved, resolveAll, threeWayMerge, type Plan } from "./index";

describe("dependencies merge as sets", () => {
  const base: Plan = { a: { dependsOn: ["x", "y"] } };
  it("keeps additions and removals from both sides", () => {
    const ours: Plan = { a: { dependsOn: ["x", "y", "z"] } };   // added z
    const theirs: Plan = { a: { dependsOn: ["y", "w"] } };       // removed x, added w
    const r = threeWayMerge(base, ours, theirs);
    expect(r.conflicts).toEqual([]);
    expect(r.merged.a!.dependsOn).toEqual(["w", "y", "z"]);
  });
  it("a removal on one side wins over keeping on the other", () => {
    const r = threeWayMerge(base, { a: { dependsOn: ["x"] } }, base);
    expect(r.merged.a!.dependsOn).toEqual(["x"]);
  });
  it("treats an empty set and a missing set as the same", () => {
    const r = threeWayMerge({ a: { priority: "p1" } }, { a: { priority: "p1", dependsOn: [] } }, { a: { priority: "p1" } });
    expect(r.conflicts).toEqual([]);
    expect(r.merged).toEqual({ a: { priority: "p1" } });
  });
  it("is the same whichever side is ours", () => {
    const ours: Plan = { a: { dependsOn: ["x", "y", "z"] } };
    const theirs: Plan = { a: { dependsOn: ["y", "w"] } };
    expect(threeWayMerge(base, theirs, ours).merged).toEqual(threeWayMerge(base, ours, theirs).merged);
  });
});

describe("incoming changes (what 'combine automatically' counts)", () => {
  const base: Plan = {
    geo: { deadline: "2026-12-12", windowStart: "2026-12-03", windowEnd: "2026-12-12" },
    poster: { plannedMinutes: 120 },
  };
  it("marks clean changes applied and clashing ones conflict", () => {
    const ours: Plan = { ...base, geo: { ...base.geo!, deadline: "2026-12-14" }, poster: { plannedMinutes: 180 } };
    const { poster, ...withoutPoster } = base;
    const theirs: Plan = { ...withoutPoster, geo: { deadline: "2026-12-17", windowStart: "2026-12-06", windowEnd: "2026-12-17" }, calc: { plannedMinutes: 240 } };
    const r = threeWayMerge(base, ours, theirs);
    expect(poster).toBeDefined();
    const key = (i: (typeof r.incoming)[number]) => `${i.taskId}${i.field ? ":" + i.field : ""}:${i.kind}=${i.status}`;
    expect(r.incoming.map(key)).toEqual([
      "calc:added=applied",
      "geo:deadline:changed=conflict",
      "geo:windowEnd:changed=applied",
      "geo:windowStart:changed=applied",
      "poster:removed=conflict",
    ]);
  });
});

describe("resolution helpers", () => {
  const base: Plan = { geo: { deadline: "d0" }, poster: { plannedMinutes: 1 } };
  const ours: Plan = { geo: { deadline: "d1" }, poster: { plannedMinutes: 2 } };
  const theirs: Plan = { geo: { deadline: "d2" } };
  it("lists what still needs a choice", () => {
    const r = threeWayMerge(base, ours, theirs);
    expect(listUnresolved(r, {})).toEqual(["geo:deadline", "poster"]);
    expect(listUnresolved(r, { "geo:deadline": "ours" })).toEqual(["poster"]);
  });
  it("resolveAll picks one side everywhere", () => {
    const r = threeWayMerge(base, ours, theirs);
    expect(resolveAll(r, "ours")).toEqual(ours);
    expect(resolveAll(r, "theirs")).toEqual(theirs);
  });
  it("rejects a delete choice on a field conflict", () => {
    const r = threeWayMerge({ a: { x: 1 } }, { a: { x: 2 } }, { a: { x: 3 } });
    expect(() => applyResolutions(r, { "a:x": "delete" })).toThrow(/Invalid/);
  });
  it("is deterministic: same inputs, same output", () => {
    expect(JSON.stringify(threeWayMerge(base, ours, theirs))).toBe(JSON.stringify(threeWayMerge(base, ours, theirs)));
  });
});
