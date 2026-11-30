import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError, api, authCall } from "./api";

const res = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("api client", () => {
  it("returns validated data", async () => {
    const f = vi.fn().mockResolvedValue(res({ ok: true }));
    expect(await api("/x", z.object({ ok: z.boolean() }), {}, f as typeof fetch)).toEqual({ ok: true });
  });
  it("sends json and the If-Match version", async () => {
    const f = vi.fn().mockResolvedValue(res({ ok: true }));
    await api("/x", z.object({ ok: z.boolean() }), { method: "PATCH", json: { a: 1 }, ifMatch: 3 }, f as typeof fetch);
    const init = f.mock.calls[0]![1] as RequestInit;
    expect((init.headers as Headers).get("if-match")).toBe('"3"');
    expect(init.body).toBe('{"a":1}');
  });
  it("turns problem responses into ApiError with the status", async () => {
    const f = vi.fn().mockResolvedValue(res({ title: "Changed by someone else", status: 412, detail: "Reload" }, 412));
    await expect(api("/x", z.unknown(), {}, f as typeof fetch)).rejects.toMatchObject({ status: 412, title: "Changed by someone else" });
  });
  it("rejects answers with the wrong shape", async () => {
    const f = vi.fn().mockResolvedValue(res({ nope: 1 }));
    await expect(api("/x", z.object({ ok: z.boolean() }), {}, f as typeof fetch)).rejects.toThrow();
  });
  it("shows the sign-in message from the auth service", async () => {
    const f = vi.fn().mockImplementation(async () => res({ message: "Invalid email or password" }, 401));
    await expect(authCall("/api/auth/sign-in/email", { email: "a", password: "b" }, f as typeof fetch)).rejects.toThrow(ApiError);
    await expect(authCall("/api/auth/sign-in/email", {}, f as typeof fetch)).rejects.toThrow(/Invalid email or password/);
  });
});
