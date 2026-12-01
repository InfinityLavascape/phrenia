import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyResolutions, conflictKey, mergeBase, normalizePlan, normalizeTask, resolveAll, threeWayMerge, type CommitGraph, type Plan, type TaskPlan } from "./index";

const ids = ["t1", "t2", "t3", "t4"];
const task = fc.record({
  deadline: fc.constantFrom("2026-12-01", "2026-12-05", "2026-12-12"),
  priority: fc.constantFrom("p1", "p2", "p3"),
  assigneeId: fc.constantFrom("you", "linh", "minh"),
  plannedMinutes: fc.constantFrom(60, 120, 240),
  dependsOn: fc.subarray(["t1", "t2", "t3", "t4"]).map((a) => [...a].sort()),
}, { requiredKeys: [] }) as fc.Arbitrary<TaskPlan>;
const plan: fc.Arbitrary<Plan> = fc.dictionary(fc.constantFrom(...ids), task);

/** A realistic edit: delete a task, add one, or change some fields of one. */
function mutate(p: Plan): fc.Arbitrary<Plan> {
  return fc.array(fc.tuple(fc.constantFrom(...ids), fc.constantFrom("delete", "set"), task), { maxLength: 3 }).map((edits) => {
    const out: Plan = structuredClone(p);
    for (const [id, op, t] of edits) {
      if (op === "delete") delete out[id];
      else out[id] = { ...(out[id] ?? {}), ...t };
    }
    return out;
  });
}
const triple = plan.chain((base) => fc.tuple(fc.constant(base), mutate(base), mutate(base)));
const runs = { numRuns: 400 };

describe("merge properties", () => {
  it("merging a branch with itself changes nothing", () => {
    fc.assert(fc.property(triple, ([b, a]) => {
      const r = threeWayMerge(b, a, a);
      expect(r.conflicts).toEqual([]);
      expect(r.merged).toEqual(normalizePlan(a));
    }), runs);
  });
  it("if only one side changed, the result is that side (fast forward)", () => {
    fc.assert(fc.property(triple, ([b, a, t]) => {
      expect(threeWayMerge(b, b, t).merged).toEqual(normalizePlan(t));
      expect(threeWayMerge(b, a, b).merged).toEqual(normalizePlan(a));
      expect(threeWayMerge(b, b, t).conflicts).toEqual([]);
    }), runs);
  });
  it("conflicts do not depend on which side is called ours", () => {
    fc.assert(fc.property(triple, ([b, a, t]) => {
      const x = threeWayMerge(b, a, t), y = threeWayMerge(b, t, a);
      expect(x.conflicts.map(conflictKey)).toEqual(y.conflicts.map(conflictKey));
      expect(x.merged).toEqual(y.merged);
    }), runs);
  });
  it("is deterministic", () => {
    fc.assert(fc.property(triple, ([b, a, t]) => {
      expect(JSON.stringify(threeWayMerge(b, a, t))).toBe(JSON.stringify(threeWayMerge(b, a, t)));
    }), runs);
  });
  it("resolving every conflict one way never throws and keeps that side's value", () => {
    fc.assert(fc.property(triple, ([b, a, t]) => {
      const r = threeWayMerge(b, a, t);
      const ours = resolveAll(r, "ours"), theirs = resolveAll(r, "theirs");
      for (const c of r.conflicts) {
        if (c.kind === "field") {
          expect(ours[c.taskId]?.[c.field]).toEqual(c.ours);
          expect(theirs[c.taskId]?.[c.field]).toEqual(c.theirs);
        }
      }
    }), runs);
  });
  it("applying with a missing choice always throws, so nothing is half applied", () => {
    fc.assert(fc.property(triple, ([b, a, t]) => {
      const r = threeWayMerge(b, a, t);
      fc.pre(r.conflicts.length > 0);
      expect(() => applyResolutions(r, {})).toThrow(/Unresolved/);
    }), runs);
  }, 15_000);
  it("edits to different tasks never conflict and both survive", () => {
    fc.assert(fc.property(plan, task, task, (b, x, y) => {
      const a: Plan = { ...b, t1: x };
      const t: Plan = { ...b, t2: y };
      const r = threeWayMerge(b, a, t);
      expect(r.conflicts).toEqual([]);
      expect(r.merged.t1).toEqual(normalizeTask(x));
      expect(r.merged.t2).toEqual(normalizeTask(y));
    }), runs);
  });
  it("never invents or loses tasks: every merged task came from ours or theirs", () => {
    fc.assert(fc.property(triple, ([b, a, t]) => {
      for (const id of Object.keys(threeWayMerge(b, a, t).merged)) expect(id in a || id in t).toBe(true);
    }), runs);
  });
});

describe("merge base properties", () => {
  /** Random history: each commit has one or two earlier commits as parents. */
  const history = fc.array(fc.tuple(fc.nat(), fc.nat(), fc.boolean()), { minLength: 1, maxLength: 12 }).map((rows) => {
    const g: CommitGraph = { c0: { id: "c0", parents: [], createdAt: 0 } };
    rows.forEach(([p, q, two], i) => {
      const n = i + 1;
      const parents = [`c${p % n}`];
      if (two && q % n !== p % n) parents.push(`c${q % n}`);
      g[`c${n}`] = { id: `c${n}`, parents, createdAt: n };
    });
    return g;
  });
  it("the base is an ancestor of both commits, and it is symmetric", () => {
    fc.assert(fc.property(history, fc.nat(), fc.nat(), (g, i, j) => {
      const keys = Object.keys(g);
      const a = keys[i % keys.length]!, b = keys[j % keys.length]!;
      const r = mergeBase(g, a, b);
      expect(r.base).not.toBeNull(); // all histories share c0
      const anc = (x: string) => { const s = new Set<string>(); const st = [x]; while (st.length) { const c = st.pop()!; if (!s.has(c)) { s.add(c); st.push(...g[c]!.parents); } } return s; };
      expect(anc(a).has(r.base!)).toBe(true);
      expect(anc(b).has(r.base!)).toBe(true);
      if (!r.ambiguous) expect(mergeBase(g, b, a).base).toBe(r.base);
    }), runs);
  });
});
