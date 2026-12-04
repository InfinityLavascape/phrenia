import type { ZodType } from "zod";
import { ProblemDto } from "@phrenia/shared";

export class ApiError extends Error {
  constructor(public status: number, public title: string, public detail?: string, public body?: unknown) {
    super(detail ? `${title}: ${detail}` : title);
  }
}

/** Calls the API with the sign-in cookie, and checks the answer's shape. */
export async function api<T>(path: string, schema: ZodType<T>, init: RequestInit & { json?: unknown; ifMatch?: number | string } = {}, doFetch: typeof fetch = fetch): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.json !== undefined) headers.set("content-type", "application/json");
  if (init.ifMatch !== undefined) headers.set("if-match", `"${init.ifMatch}"`);
  const res = await doFetch(path, {
    ...init,
    headers,
    credentials: "same-origin",
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const p = ProblemDto.safeParse(body);
    throw new ApiError(res.status, p.success ? p.data.title : `Request failed (${res.status})`, p.success ? p.data.detail : undefined, body);
  }
  if (res.status === 204) return schema.parse(undefined);
  return schema.parse(await res.json());
}

/** Better Auth answers errors as { message }. Turns them into a sentence for the screen. */
export async function authCall(path: string, body?: unknown, doFetch: typeof fetch = fetch): Promise<unknown> {
  const res = await doFetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    credentials: "same-origin",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null) as { message?: string } | null;
  if (!res.ok) throw new ApiError(res.status, data?.message ?? "Something went wrong. Try again.");
  return data;
}
