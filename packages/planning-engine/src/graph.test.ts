import { describe, expect, it } from "vitest";
import { ancestors, isAncestor, mergeBase, type CommitGraph } from "./graph";

// c1 - c2 - c3 (main)
//        \
//         b1 - b2 (branch)
const g: CommitGraph = {
  c1: { id: "c1", parents: [], createdAt: 1 },
  c2: { id: "c2", parents: ["c1"], createdAt: 2 },
  c3: { id: "c3", parents: ["c2"], createdAt: 3 },
  b1: { id: "b1", parents: ["c2"], createdAt: 4 },
  b2: { id: "b2", parents: ["b1"], createdAt: 5 },
};

describe("commit graph", () => {
  it("finds ancestors including the commit itself", () => {
    expect([...ancestors(g, "b2")].sort()).toEqual(["b1", "b2", "c1", "c2"]);
    expect(isAncestor(g, "c2", "b2")).toBe(true);
    expect(isAncestor(g, "c3", "b2")).toBe(false);
  });
  it("merge base of main and a branch is where it branched", () => {
    expect(mergeBase(g, "c3", "b2")).toEqual({ base: "c2", ambiguous: false, fastForward: false });
  });
  it("detects a fast forward", () => {
    expect(mergeBase(g, "c2", "b2")).toMatchObject({ base: "c2", fastForward: true });
  });
  it("after a merge commit the next base is the merge point, not the old branch point", () => {
    const g2: CommitGraph = { ...g, m1: { id: "m1", parents: ["c3", "b2"], createdAt: 6 }, b3: { id: "b3", parents: ["b2"], createdAt: 7 }, c4: { id: "c4", parents: ["m1"], createdAt: 8 } };
    expect(mergeBase(g2, "c4", "b3").base).toBe("b2");
  });
  it("flags two equally good bases (criss-cross merges)", () => {
    const x: CommitGraph = {
      r: { id: "r", parents: [], createdAt: 1 },
      a: { id: "a", parents: ["r"], createdAt: 2 }, b: { id: "b", parents: ["r"], createdAt: 3 },
      m1: { id: "m1", parents: ["a", "b"], createdAt: 4 }, m2: { id: "m2", parents: ["b", "a"], createdAt: 5 },
    };
    const r = mergeBase(x, "m1", "m2");
    expect(r.ambiguous).toBe(true);
    expect(["a", "b"]).toContain(r.base);
  });
  it("returns no base for unrelated histories, and throws on unknown commits", () => {
    const two: CommitGraph = { p: { id: "p", parents: [] }, q: { id: "q", parents: [] } };
    expect(mergeBase(two, "p", "q")).toEqual({ base: null, ambiguous: false, fastForward: false });
    expect(() => mergeBase(g, "nope", "c1")).toThrow(/Unknown commit/);
  });
});
