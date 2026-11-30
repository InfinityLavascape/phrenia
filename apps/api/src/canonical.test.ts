import { describe, expect, it } from "vitest";
import { canonicalJson, hashFields } from "./canonical";

describe("canonical plan fields", () => {
  it("sorts object keys and drops undefined", () => {
    expect(canonicalJson({ b: 2, a: { z: 1, y: 2 }, c: undefined }))
      .toBe('{"a":{"y":2,"z":1},"b":2}');
  });
  it("produces the same hash for different key insertion order", () => {
    expect(hashFields({ priority: "p1", windowStart: "2026-12-10" }))
      .toBe(hashFields({ windowStart: "2026-12-10", priority: "p1" }));
  });
});
