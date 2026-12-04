import { describe, expect, it } from "vitest";
import { AiPermissions, CreateProject, NAV_TABS, PlanFields, SignUpInput, UpdateProject, defaultAiPermissions } from "./index";

describe("shared schemas", () => {
  it("AI is off by default and every field is off", () => {
    const p = defaultAiPermissions();
    expect(p.enabled).toBe(false);
    expect(Object.values(p).every((v) => v === false)).toBe(true);
  });
  it("plan fields get safe defaults", () => {
    const f = PlanFields.parse({});
    expect(f.inPlan).toBe(true);
    expect(f.dependsOn).toEqual([]);
    expect(f.priorityLocked).toBe(false);
  });
  it("rejects unknown ai permission types", () => {
    expect(() => AiPermissions.parse({ enabled: "yes" })).toThrow();
  });
  it("keeps the mockup tab order", () => {
    expect(NAV_TABS[0]).toBe("timeline");
    expect(NAV_TABS.at(-1)).toBe("settings");
  });
  it("validates project input", () => {
    expect(CreateProject.parse({ name: "  term project " })).toEqual({
      name: "term project", description: "", useSprints: false, useStoryPoints: false,
    });
    expect(() => CreateProject.parse({ name: "   " })).toThrow();
    expect(() => UpdateProject.parse({})).toThrow();
    expect(UpdateProject.parse({ status: "archived" })).toEqual({ status: "archived" });
  });
  it("validates sign-up input", () => {
    expect(() => SignUpInput.parse({ name: "you", email: "nope", password: "12345678" })).toThrow();
    expect(() => SignUpInput.parse({ name: "you", email: "a@b.co", password: "short" })).toThrow();
    expect(SignUpInput.parse({ name: "you", email: "a@b.co", password: "12345678" }).email).toBe("a@b.co");
  });
});
