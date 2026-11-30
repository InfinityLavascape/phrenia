import { describe, expect, it } from "vitest";
import { classifyForLane, deadlineToDiamond, makeAxis, packDeadlineLabels, packRows, taskKind, windowToBar } from "./layout";

describe("timeline layout", () => {
  it("creates 2, 4 and 8 week axes", () => {
    expect(makeAxis(new Date(2026, 10, 30), 2).days).toBe(14);
    expect(makeAxis(new Date(2026, 10, 30), 4).days).toBe(28);
    expect(makeAxis(new Date(2026, 10, 30), 8).days).toBe(56);
  });
  it("maps windows and deadlines, clipping bars", () => {
    const axis = makeAxis(new Date(2026, 10, 30), 4);
    expect(windowToBar(new Date(2026, 10, 27), new Date(2026, 11, 3), axis)).not.toBeNull();
    expect(deadlineToDiamond(new Date(2026, 11, 14), axis)).not.toBeNull();
  });
  it("packs overlapping and adjacent rows", () => {
    expect(packRows([{ start: 1, end: 5 }, { start: 2, end: 3 }, { start: 6, end: 8 }]).map((x) => x.row)).toEqual([0, 1, 0]);
  });
  it("packs nearby deadline labels into separate rows", () => {
    expect(packDeadlineLabels([4, 5, 10]).map((x) => x.row)).toEqual([0, 1, 0]);
  });
  it("classifies task kinds", () => {
    expect(taskKind({ windowStart: "2026-12-10", windowEnd: "2026-12-14" })).toBe("window");
    expect(taskKind({ deadline: "2026-12-14" })).toBe("deadline");
    expect(taskKind({})).toBe("none");
  });
  it("classifies branch fields as same, changed or new", () => {
    expect(classifyForLane({ priority: "p1" }, { priority: "p1" })).toBe("same");
    expect(classifyForLane({ priority: "p2" }, { priority: "p1" })).toBe("changed");
    expect(classifyForLane({ priority: "p1" }, {})).toBe("new");
  });
});
