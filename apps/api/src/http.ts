import type { Context } from "hono";

export type AppEnv = { Variables: { user: { id: string; name: string; email: string } } };
export type ProblemStatus = 400 | 401 | 403 | 404 | 409 | 412 | 428 | 429 | 500 | 502 | 503;

/** Errors are sent as problem+json so the web app can show a clear sentence. */
export const problem = (c: Context, status: ProblemStatus, title: string, detail?: string, extra: object = {}) =>
  c.body(JSON.stringify({ title, status, detail, ...extra }), status, { "content-type": "application/problem+json" });
