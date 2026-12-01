import { describe, expect, it } from "vitest";
import { can } from "./authz";

describe("can", () => {
  it("lets every role read, and only owners create and archive", () => {
    for (const r of ["owner", "editor", "viewer"] as const) expect(can(r, "project:read")).toBe(true);
    expect(can("owner", "project:create")).toBe(true);
    expect(can("editor", "project:create")).toBe(false);
    expect(can("owner", "project:archive")).toBe(true);
    expect(can("editor", "project:archive")).toBe(false);
  });
  it("lets editors but not viewers update", () => {
    expect(can("editor", "project:update")).toBe(true);
    expect(can("viewer", "project:update")).toBe(false);
  });
  it("denies people with no role", () => {
    expect(can(null, "project:read")).toBe(false);
    expect(can(undefined, "project:update")).toBe(false);
  });
  it("allows owners and editors to edit plans and branches, but not viewers", () => {
    for (const role of ["owner", "editor"] as const) {
      expect(can(role, "plan:read")).toBe(true);
      expect(can(role, "plan:edit")).toBe(true);
      expect(can(role, "branch:create")).toBe(true);
      expect(can(role, "branch:update")).toBe(true);
    }
    expect(can("viewer", "plan:read")).toBe(true);
    expect(can("viewer", "plan:edit")).toBe(false);
    expect(can("viewer", "branch:create")).toBe(false);
    expect(can("owner", "merge:apply")).toBe(true);
    expect(can("editor", "merge:apply")).toBe(true);
    expect(can("viewer", "merge:apply")).toBe(false);
  });
  it("allows all project roles to read integrations but only owners and editors to manage them", () => {
    for (const role of ["owner", "editor", "viewer"] as const) {
      expect(can(role, "integration:read")).toBe(true);
    }
    expect(can("owner", "integration:manage")).toBe(true);
    expect(can("editor", "integration:manage")).toBe(true);
    expect(can("viewer", "integration:manage")).toBe(false);
  });
});
