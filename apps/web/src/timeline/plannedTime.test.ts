import { describe, expect, it } from "vitest";
import { parsePlannedTime, plannedTimeText } from "./plannedTime";

describe("planned time", () => {
  it("parses and formats hours and minutes", () => {
    expect(parsePlannedTime("6h")).toBe(360);
    expect(parsePlannedTime("90m")).toBe(90);
    expect(parsePlannedTime("1.5h")).toBe(90);
    expect(plannedTimeText(360)).toBe("6h");
    expect(plannedTimeText(90)).toBe("90m");
  });
});
