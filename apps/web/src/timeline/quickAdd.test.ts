import { describe, expect, it } from "vitest";
import { parseQuickAdd } from "./quickAdd";

const today = new Date(2026, 10, 30, 12);

describe("parseQuickAdd", () => {
  it("parses deadlines and windows", () => {
    expect(parseQuickAdd("lit worksheet #12/14", today)).toMatchObject({ title: "lit worksheet", fields: { deadline: "2026-12-14" }, errors: [] });
    expect(parseQuickAdd("lit #12/10-12/14", today).fields).toMatchObject({ windowStart: "2026-12-10", windowEnd: "2026-12-14" });
    expect(parseQuickAdd("lit #12/10-14", today).fields).toMatchObject({ windowStart: "2026-12-10", windowEnd: "2026-12-14" });
  });
  it("parses relative days and weekday ranges", () => {
    expect(parseQuickAdd("#today read", today).fields.deadline).toBe("2026-11-30");
    expect(parseQuickAdd("#tmrw read", today).fields.deadline).toBe("2026-12-01");
    expect(parseQuickAdd("#mon-fri read", today).fields).toMatchObject({ windowStart: "2026-11-30", windowEnd: "2026-12-04" });
  });
  it("parses estimates and priority anywhere", () => {
    expect(parseQuickAdd("finish ~3h calc #12/10 !p1", today)).toMatchObject({
      title: "finish calc",
      fields: { deadline: "2026-12-10", plannedMinutes: 180, priority: "p1" },
      errors: [],
    });
    expect(parseQuickAdd("work ~90m", today).fields.plannedMinutes).toBe(90);
    expect(parseQuickAdd("work ~1.5h", today).fields.plannedMinutes).toBe(90);
  });
  it("reports unreadable shorthand, people and bad titles", () => {
    expect(parseQuickAdd("read #foo ~x !p9 @linh", today).errors).toEqual([
      "people can be assigned once members exist",
      "unreadable shorthand: #foo",
      "unreadable shorthand: ~x",
      "unreadable shorthand: !p9",
    ]);
    expect(parseQuickAdd("#today", today).errors).toContain("Give the task a title");
  });
  it("rolls year over after 60 past days", () => {
    expect(parseQuickAdd("old #01/10", new Date(2026, 10, 30, 12)).fields.deadline).toBe("2027-01-10");
  });
  it("rejects an end before start", () => {
    expect(parseQuickAdd("bad #12/20-12/14", today).errors).toContain("window end is before window start");
  });
});
