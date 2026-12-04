import { afterAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createApp } from "../app";
import { createAuth } from "../auth";
import { loadConfig } from "../config";
import { createDb, schema } from "../db";

const origin = "http://localhost:5173";
const config = loadConfig({
  PORT: "8787",
  PUBLIC_URL: origin,
  PUBLIC_API_URL: "http://localhost:8787",
  CANVAS_INSTANCE_URL: "https://school.instructure.com",
  CANVAS_CLIENT_ID: "canvas-client",
  CANVAS_CLIENT_SECRET: "canvas-secret",
  INTEGRATION_ENCRYPTION_KEY: "0123456789abcdef".repeat(4),
});
const dbHandlePromise = createDb();
const db = (await dbHandlePromise).db;
const auth = createAuth(db, config);
const app = createApp({ db, auth, config });
let canvasAssignments: { id: number; title: string; due_at: string | null }[] = [];
let canvasQuizzes: { id: number; title: string; due_at: string | null }[] = [];
let failCanvasQuizzes = false;

afterAll(async () => {
  vi.unstubAllGlobals();
  await (await dbHandlePromise).close();
});

const json = (body: unknown, cookie?: string, method = "POST", extraHeaders: Record<string, string> = {}) => ({
  method,
  body: JSON.stringify(body),
  headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}), ...extraHeaders },
});
const as = (cookie: string) => ({ cookie, origin });

async function signUp(email: string) {
  const response = await app.request("/api/auth/sign-up/email", json({
    name: "Integration Tester", email, password: "correct-horse-battery",
  }));
  expect(response.status).toBe(200);
  return response.headers.getSetCookie().map((item) => item.split(";")[0]).join("; ");
}

describe("Canvas integration API", () => {
  it("uses OAuth, returns courses, protects settings with versions, and clears stored tokens on disconnect", async () => {
    const cookie = await signUp("canvas-owner@example.test");
    const projectResponse = await app.request("/api/v1/projects", json({ name: "Canvas project" }, cookie));
    const project = await projectResponse.json() as { id: string };
    const base = `/api/v1/projects/${project.id}/integrations`;

    const initial = await app.request(base, { headers: as(cookie) });
    expect(initial.status).toBe(200);
    expect(await initial.json()).toMatchObject([
      { provider: "canvas", status: "disconnected", configured: true, version: null },
      { provider: "google-docs", status: "disconnected", configured: false },
      { provider: "wakatime", status: "disconnected", configured: false },
    ]);

    const start = await app.request(`${base}/canvas/connect`, json({}, cookie));
    expect(start.status).toBe(200);
    const { authorizationUrl } = await start.json() as { authorizationUrl: string };
    const authorization = new URL(authorizationUrl);
    expect(authorization.origin).toBe("https://school.instructure.com");
    expect(authorization.pathname).toBe("/login/oauth2/auth");
    expect(authorization.searchParams.get("client_id")).toBe("canvas-client");
    expect(authorization.searchParams.get("scope")).toBe([
      "url:GET|/api/v1/courses",
      "url:GET|/api/v1/courses/:course_id/assignments",
      "url:GET|/api/v1/courses/:course_id/quizzes",
    ].join(" "));
    const state = authorization.searchParams.get("state")!;

    const fetcher = vi.fn<typeof fetch>((input, init) => {
      const url = new URL(input.toString());
      if (url.pathname === "/login/oauth2/token") {
        if (init?.method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
        const grantType = new URLSearchParams(init?.body as URLSearchParams).get("grant_type");
        if (grantType === "refresh_token") {
          return Promise.resolve(new Response(JSON.stringify({
            access_token: "refreshed-access-token", expires_in: 3600,
          }), { headers: { "content-type": "application/json" } }));
        }
        return Promise.resolve(new Response(JSON.stringify({
          access_token: "clear-access-token",
          refresh_token: "clear-refresh-token",
          expires_in: 3600,
          scope: "url:GET|/api/v1/courses",
        }), { headers: { "content-type": "application/json" } }));
      }
      if (url.pathname === "/api/v1/courses") {
        return Promise.resolve(new Response(JSON.stringify([{ id: 11, name: "course one", workflow_state: "available" }]), {
          headers: { "content-type": "application/json" },
        }));
      }
      if (url.pathname === "/api/v1/courses/11/assignments") {
        return Promise.resolve(new Response(JSON.stringify(canvasAssignments), { headers: { "content-type": "application/json" } }));
      }
      if (url.pathname === "/api/v1/courses/11/quizzes") {
        if (failCanvasQuizzes) return Promise.resolve(new Response("Canvas unavailable", { status: 503 }));
        return Promise.resolve(new Response(JSON.stringify(canvasQuizzes), { headers: { "content-type": "application/json" } }));
      }
      return Promise.reject(new Error(`Unexpected external request: ${url.pathname}`));
    });
    vi.stubGlobal("fetch", fetcher);

    const callback = await app.request(`/api/v1/integrations/canvas/callback?state=${state}&code=auth-code`, {
      headers: as(cookie),
    });
    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe(`${origin}/#/integrations`);
    const [stored] = await db.select().from(schema.integrationConnections).where(and(
      eq(schema.integrationConnections.projectId, project.id),
      eq(schema.integrationConnections.provider, "canvas"),
    ));
    expect(stored?.accessToken).not.toContain("clear-access-token");
    expect(stored?.refreshToken).not.toContain("clear-refresh-token");
    expect(JSON.parse(stored!.accessToken!).keyId).toBe("local-v1");
    await db.update(schema.integrationConnections).set({ tokenExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.integrationConnections.id, stored!.id));

    const courses = await app.request(`${base}/canvas/courses`, { headers: as(cookie) });
    expect(courses.status).toBe(200);
    expect(await courses.json()).toEqual([{ id: 11, name: "course one", workflowState: "available" }]);
    expect(fetcher).toHaveBeenCalledTimes(3);

    const settings = { selectedCourseIds: [11], deadlineRule: "ask" };
    const missingVersion = await app.request(`${base}/canvas/settings`, json(settings, cookie, "PUT"));
    expect(missingVersion.status).toBe(428);
    const staleBeforeRefresh = await app.request(`${base}/canvas/settings`, json(settings, cookie, "PUT", { "if-match": '"1"' }));
    expect(staleBeforeRefresh.status).toBe(412);
    const saved = await app.request(`${base}/canvas/settings`, json(settings, cookie, "PUT", { "if-match": '"2"' }));
    expect(saved.status).toBe(200);
    expect(saved.headers.get("etag")).toBe('"3"');
    const stale = await app.request(`${base}/canvas/settings`, json(settings, cookie, "PUT", { "if-match": '"2"' }));
    expect(stale.status).toBe(412);

    const syncWithoutKey = await app.request(`${base}/canvas/sync`, json({}, cookie));
    expect(syncWithoutKey.status).toBe(428);
    canvasAssignments = [{ id: 21, title: "Essay", due_at: "2026-12-01T10:00:00Z" }];
    canvasQuizzes = [{ id: 22, title: "Midterm", due_at: null }];
    const firstSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-first" }));
    expect(firstSync.status).toBe(200);
    const firstResult = await firstSync.json() as { id: string };
    expect(firstResult).toMatchObject({ objectsSeen: 2, objectsCreated: 2, objectsUpdated: 0, missing: 0 });
    const firstReplay = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-first" }));
    expect(firstReplay.status).toBe(200);
    expect(await firstReplay.json()).toMatchObject({ id: firstResult.id, objectsCreated: 2 });
    expect(await db.select().from(schema.integrationSyncRuns).where(eq(schema.integrationSyncRuns.connectionId, stored!.id))).toHaveLength(1);

    failCanvasQuizzes = true;
    canvasAssignments = [];
    const failedSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-failed" }));
    failCanvasQuizzes = false;
    canvasAssignments = [{ id: 21, title: "Essay", due_at: "2026-12-01T10:00:00Z" }];
    expect(failedSync.status).toBe(502);
    const syncHistory = await app.request(`${base}/sync-runs?limit=10`, { headers: as(cookie) });
    expect(syncHistory.status).toBe(200);
    expect(await syncHistory.json()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: firstResult.id, status: "completed", objectsSeen: 2, objectsCreated: 2 }),
      expect.objectContaining({ provider: "canvas", status: "failed" }),
    ]));
    const invalidSyncHistory = await app.request(`${base}/sync-runs?limit=101`, { headers: as(cookie) });
    expect(invalidSyncHistory.status).toBe(400);
    const [failedRun] = await db.select().from(schema.integrationSyncRuns).where(and(
      eq(schema.integrationSyncRuns.connectionId, stored!.id),
      eq(schema.integrationSyncRuns.status, "failed"),
    ));
    expect(failedRun?.status).toBe("failed");
    expect(await db.select().from(schema.integrationObjects).where(and(
      eq(schema.integrationObjects.connectionId, stored!.id), eq(schema.integrationObjects.status, "active"),
    ))).toHaveLength(2);

    const canvasTasks = await db.select().from(schema.tasks).where(and(
      eq(schema.tasks.projectId, project.id), eq(schema.tasks.source, "canvas"),
    ));
    expect(canvasTasks).toHaveLength(2);
    const assignmentTask = canvasTasks.find((task) => task.title === "Essay")!;
    const evidenceId = "docs-evidence-for-essay";
    await db.insert(schema.evidence).values({
      id: evidenceId, projectId: project.id, taskId: assignmentTask.id, kind: "docs",
      text: "document edited 3 times", occurredAt: new Date(), undoable: true, createdBy: stored!.ownerId,
    });
    const integrationEvidence = await app.request(`${base}/evidence`, { headers: as(cookie) });
    expect(integrationEvidence.status).toBe(200);
    expect(await integrationEvidence.json()).toEqual([
      expect.objectContaining({ id: evidenceId, taskId: assignmentTask.id, taskTitle: "Essay", kind: "docs", undoable: true }),
    ]);
    const undoneEvidence = await app.request(
      `/api/v1/projects/${project.id}/tasks/${assignmentTask.id}/evidence/${evidenceId}`,
      { method: "DELETE", headers: as(cookie) },
    );
    expect(undoneEvidence.status).toBe(204);
    const emptyEvidence = await app.request(`${base}/evidence`, { headers: as(cookie) });
    expect(await emptyEvidence.json()).toEqual([]);
    const branchesResponse = await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) });
    const mainBranch = (await branchesResponse.json() as { id: string; headCommitId: string; isMain: boolean }[])
      .find((branch) => branch.isMain)!;
    const editedPlan = await app.request(`/api/v1/projects/${project.id}/branches/${mainBranch.id}/commits`, json({
      baseCommitId: mainBranch.headCommitId,
      changes: [{ op: "set_fields", taskId: assignmentTask.id, fields: {
        deadline: "2026-12-05T10:00:00Z", isDateOnly: false,
      } }],
    }, cookie));
    expect(editedPlan.status).toBe(201);

    canvasAssignments = [{ id: 21, title: "Essay", due_at: "2026-12-02T10:00:00Z" }];
    const conflictSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-conflict" }));
    expect(conflictSync.status).toBe(200);
    expect(await conflictSync.json()).toMatchObject({ objectsSeen: 2, objectsCreated: 0 });
    const [assignmentObject] = await db.select().from(schema.integrationObjects).where(and(
      eq(schema.integrationObjects.connectionId, stored!.id),
      eq(schema.integrationObjects.externalId, "course:11:assignment:21"),
    ));
    expect(assignmentObject).toMatchObject({ status: "needs_review", pendingSnapshot: { dueAt: "2026-12-02T10:00:00Z" } });
    const planAfterConflict = await app.request(`/api/v1/projects/${project.id}/branches/${mainBranch.id}/plan`, { headers: as(cookie) });
    expect((await planAfterConflict.json() as { tasks: { task: { id: string }; fields: { deadline?: string } }[] })
      .tasks.find((task) => task.task.id === assignmentTask.id)?.fields.deadline).toBe("2026-12-05T10:00:00Z");
    const backlogReviewResponse = await app.request(`/api/v1/projects/${project.id}/backlog`, { headers: as(cookie) });
    const backlogReview = await backlogReviewResponse.json() as {
      canvasReviews: {
        objectId: string; version: string; taskId: string; taskTitle: string;
        previousDeadline: string | null; currentDeadline: string | null; incomingDeadline: string | null;
      }[];
    };
    const review = backlogReview.canvasReviews.find((item) => item.objectId === assignmentObject!.id)!;
    expect(review).toMatchObject({
      taskId: assignmentTask.id,
      taskTitle: "Essay",
      previousDeadline: "2026-12-01T10:00:00Z",
      currentDeadline: "2026-12-05T10:00:00Z",
      incomingDeadline: "2026-12-02T10:00:00Z",
    });
    const noReviewVersion = await app.request(
      `${base}/canvas/objects/${review.objectId}/review`,
      json({ decision: "keep_mine" }, cookie),
    );
    expect(noReviewVersion.status).toBe(428);
    const staleReview = await app.request(
      `${base}/canvas/objects/${review.objectId}/review`,
      json({ decision: "keep_mine" }, cookie, "POST", { "if-match": '"stale"' }),
    );
    expect(staleReview.status).toBe(412);
    const keepMine = await app.request(
      `${base}/canvas/objects/${review.objectId}/review`,
      json({ decision: "keep_mine" }, cookie, "POST", { "if-match": `"${review.version}"` }),
    );
    expect(keepMine.status).toBe(200);
    expect(await keepMine.json()).toEqual({ resolved: true });
    const [keptObject] = await db.select().from(schema.integrationObjects).where(eq(schema.integrationObjects.id, review.objectId));
    expect(keptObject).toMatchObject({
      status: "active", pendingSnapshot: null,
      sourceSnapshot: { dueAt: "2026-12-02T10:00:00Z" },
    });
    const planAfterKeepMine = await app.request(`/api/v1/projects/${project.id}/branches/${mainBranch.id}/plan`, { headers: as(cookie) });
    expect((await planAfterKeepMine.json() as { tasks: { task: { id: string }; fields: { deadline?: string } }[] })
      .tasks.find((task) => task.task.id === assignmentTask.id)?.fields.deadline).toBe("2026-12-05T10:00:00Z");

    const repeatedSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-repeat" }));
    expect(repeatedSync.status).toBe(200);
    expect(await db.select().from(schema.tasks).where(and(
      eq(schema.tasks.projectId, project.id), eq(schema.tasks.source, "canvas"),
    ))).toHaveLength(2);
    await db.update(schema.tasks).set({ title: "My essay" }).where(eq(schema.tasks.id, assignmentTask.id));
    canvasAssignments = [{ id: 21, title: "Essay revised", due_at: "2026-12-03T10:00:00Z" }];
    const secondConflictSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-second-conflict" }));
    expect(secondConflictSync.status).toBe(200);
    const secondBacklogResponse = await app.request(`/api/v1/projects/${project.id}/backlog`, { headers: as(cookie) });
    const secondBacklog = await secondBacklogResponse.json() as { canvasReviews: typeof backlogReview.canvasReviews };
    const secondReview = secondBacklog.canvasReviews.find((item) => item.objectId === assignmentObject!.id)!;
    expect(secondReview).toMatchObject({
      taskTitle: "My essay", previousTitle: "Essay", incomingTitle: "Essay revised",
      incomingDeadline: "2026-12-03T10:00:00Z",
    });
    const useCanvasReview = await app.request(
      `${base}/canvas/objects/${secondReview.objectId}/review`,
      json({ decision: "use_canvas" }, cookie, "POST", { "if-match": `"${secondReview.version}"` }),
    );
    expect(useCanvasReview.status).toBe(200);
    const [usedCanvasObject] = await db.select().from(schema.integrationObjects).where(eq(schema.integrationObjects.id, secondReview.objectId));
    expect(usedCanvasObject).toMatchObject({
      status: "active", pendingSnapshot: null,
      sourceSnapshot: { dueAt: "2026-12-03T10:00:00Z" },
    });
    const planAfterManualUse = await app.request(`/api/v1/projects/${project.id}/branches/${mainBranch.id}/plan`, { headers: as(cookie) });
    expect((await planAfterManualUse.json() as { tasks: { task: { id: string }; fields: { deadline?: string } }[] })
      .tasks.find((task) => task.task.id === assignmentTask.id)?.fields.deadline).toBe("2026-12-03T10:00:00Z");
    const [taskAfterManualUse] = await db.select().from(schema.tasks).where(eq(schema.tasks.id, assignmentTask.id));
    expect(taskAfterManualUse?.title).toBe("Essay revised");
    const useCanvasSettings = await app.request(`${base}/canvas/settings`, json(
      { selectedCourseIds: [11], deadlineRule: "use_canvas" }, cookie, "PUT", { "if-match": '"3"' },
    ));
    expect(useCanvasSettings.status).toBe(200);
    canvasAssignments = [{ id: 21, title: "Essay revised", due_at: "2026-12-04T10:00:00Z" }];
    const resolvedSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-resolve" }));
    expect(resolvedSync.status).toBe(200);
    const [resolvedObject] = await db.select().from(schema.integrationObjects).where(eq(schema.integrationObjects.id, assignmentObject!.id));
    expect(resolvedObject).toMatchObject({ status: "active", pendingSnapshot: null });
    const planAfterResolution = await app.request(`/api/v1/projects/${project.id}/branches/${mainBranch.id}/plan`, { headers: as(cookie) });
    expect((await planAfterResolution.json() as { tasks: { task: { id: string }; fields: { deadline?: string } }[] })
      .tasks.find((task) => task.task.id === assignmentTask.id)?.fields.deadline).toBe("2026-12-04T10:00:00Z");

    canvasAssignments = [{ id: 21, title: "Essay revised", due_at: null }];
    const clearedDeadlineSync = await app.request(`${base}/canvas/sync`, json(
      {}, cookie, "POST", { "idempotency-key": "canvas-sync-clear-deadline" },
    ));
    expect(clearedDeadlineSync.status).toBe(200);
    const planAfterDeadlineRemoval = await app.request(`/api/v1/projects/${project.id}/branches/${mainBranch.id}/plan`, { headers: as(cookie) });
    expect((await planAfterDeadlineRemoval.json() as { tasks: { task: { id: string }; fields: { deadline?: string } }[] })
      .tasks.find((task) => task.task.id === assignmentTask.id)?.fields.deadline).toBeUndefined();

    canvasAssignments = [];
    canvasQuizzes = [];
    const missingSync = await app.request(`${base}/canvas/sync`, json({}, cookie, "POST", { "idempotency-key": "canvas-sync-missing" }));
    expect(missingSync.status).toBe(200);
    expect(await missingSync.json()).toMatchObject({ objectsSeen: 0, objectsCreated: 0, missing: 2 });
    const [missingObject] = await db.select().from(schema.integrationObjects).where(eq(schema.integrationObjects.id, assignmentObject!.id));
    expect(missingObject?.status).toBe("missing");
    expect(await db.select().from(schema.tasks).where(and(
      eq(schema.tasks.projectId, project.id), eq(schema.tasks.source, "canvas"),
    ))).toHaveLength(2);

    const outsider = await signUp("canvas-outsider@example.test");
    expect((await app.request(base, { headers: as(outsider) })).status).toBe(404);
    const missingDisconnectVersion = await app.request(`${base}/canvas`, {
      method: "DELETE", headers: { cookie, origin },
    });
    expect(missingDisconnectVersion.status).toBe(428);
    fetcher.mockImplementationOnce(() => Promise.reject(new TypeError("Canvas unavailable")));
    const failedRevocation = await app.request(`${base}/canvas`, {
      method: "DELETE", headers: { cookie, origin, "if-match": '"4"' },
    });
    expect(failedRevocation.status).toBe(502);
    const [stillConnected] = await db.select().from(schema.integrationConnections).where(eq(schema.integrationConnections.id, stored!.id));
    expect(stillConnected?.status).toBe("connected");
    const disconnected = await app.request(`${base}/canvas`, {
      method: "DELETE", headers: { cookie, origin, "if-match": '"4"' },
    });
    expect(disconnected.status).toBe(204);
    const [after] = await db.select().from(schema.integrationConnections).where(eq(schema.integrationConnections.id, stored!.id));
    expect(after).toMatchObject({ status: "disconnected", accessToken: null, refreshToken: null });
    const viewerCookie = await signUp("canvas-viewer@example.test");
    const [viewer] = await db.select().from(schema.user).where(eq(schema.user.email, "canvas-viewer@example.test"));
    const [projectRow] = await db.select().from(schema.projects).where(eq(schema.projects.id, project.id));
    await db.insert(schema.workspaceMembers).values({
      workspaceId: projectRow!.workspaceId, userId: viewer!.id, role: "viewer",
    });
    await db.insert(schema.projectAccess).values({ projectId: project.id, userId: viewer!.id });
    const viewerSync = await app.request(`${base}/canvas/sync`, json(
      {}, viewerCookie, "POST", { "idempotency-key": "viewer-sync" },
    ));
    expect(viewerSync.status).toBe(403);
    const viewerReview = await app.request(
      `${base}/canvas/objects/${assignmentObject!.id}/review`,
      json({ decision: "keep_mine" }, viewerCookie, "POST", { "if-match": '"review-version"' }),
    );
    expect(viewerReview.status).toBe(403);
    const outsiderReview = await app.request(
      `${base}/canvas/objects/${assignmentObject!.id}/review`,
      json({ decision: "keep_mine" }, outsider, "POST", { "if-match": '"review-version"' }),
    );
    expect(outsiderReview.status).toBe(404);
  });
});
