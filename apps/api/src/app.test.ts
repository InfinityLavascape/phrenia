import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { loadConfig } from "./config";
import { createDb, schema, type DbHandle } from "./db";
import { uuidv7 } from "./ids";

const ORIGIN = "http://localhost:5173";
const config = loadConfig({});
let h: DbHandle;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  h = await createDb();
  app = createApp({ db: h.db, auth: createAuth(h.db, config), config });
});
afterAll(async () => { await h.close(); });

const json = (body: unknown, extra: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: ORIGIN, ...extra },
});

async function signUp(email: string, name = "Test Person") {
  const res = await app.request("/api/auth/sign-up/email", json({ name, email, password: "correct-horse-battery" }));
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  expect(cookie).toContain("session_token");
  return cookie;
}
const as = (cookie: string, extra: Record<string, string> = {}) => ({ cookie, origin: ORIGIN, ...extra });
const createProject = async (cookie: string, name = "term project") => {
  const res = await app.request("/api/v1/projects", json({ name }, { cookie }));
  return { res, body: (await res.json()) as any };
};

describe("accounts", () => {
  it("signs up, then reads the profile with the session", async () => {
    const cookie = await signUp("ann@example.test", "Ann");
    const me = await app.request("/api/v1/me", { headers: as(cookie) });
    expect(me.status).toBe(200);
    expect((await me.json() as any).user).toMatchObject({ name: "Ann", email: "ann@example.test" });
  });
  it("signs in again with the password and rejects a wrong one", async () => {
    await signUp("bob@example.test");
    const ok = await app.request("/api/auth/sign-in/email", json({ email: "bob@example.test", password: "correct-horse-battery" }));
    expect(ok.status).toBe(200);
    const bad = await app.request("/api/auth/sign-in/email", json({ email: "bob@example.test", password: "wrong-password-1" }));
    expect(bad.status).toBeGreaterThanOrEqual(400);
  });
  it("answers 401 without a session", async () => {
    const res = await app.request("/api/v1/me");
    expect(res.status).toBe(401);
    expect(res.headers.get("content-type")).toContain("application/problem+json");
  });
  it("blocks writes from an unknown origin", async () => {
    const cookie = await signUp("eve@example.test");
    const res = await app.request("/api/v1/projects", { method: "POST", body: JSON.stringify({ name: "x" }), headers: { "content-type": "application/json", cookie, origin: "https://evil.example" } });
    expect(res.status).toBe(403);
  });
  it("reports whether Google sign-in is on", async () => {
    expect(await (await app.request("/api/v1/config")).json()).toEqual({ googleEnabled: false, geminiEnabled: false });
  });
});

describe("planning API", () => {
  it("creates main with an empty start commit", async () => {
    const cookie = await signUp("planning-main@example.test");
    const { body: project } = await createProject(cookie, "planning");
    const branches = await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) });
    expect(branches.status).toBe(200);
    const rows = await branches.json() as any[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "main", isMain: true, headShort: expect.any(String), commitCount: 0 });
  });

  it("creates branches and keeps branch edits separate from main", async () => {
    const cookie = await signUp("branch-isolation@example.test");
    const { body: project } = await createProject(cookie, "isolation");
    const branchesRes = await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) });
    const [main] = await branchesRes.json() as any[];

    const addOnMain = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, message: "add lit", changes: [{ op: "add_task", title: "lit worksheet", fields: { windowStart: "2026-12-10", windowEnd: "2026-12-14", plannedMinutes: 180, priority: "p1" } }] }, as(cookie)),
      method: "POST",
    });
    expect(addOnMain.status).toBe(201);
    const mainCommit = await addOnMain.json() as any;

    const createBranch = await app.request(`/api/v1/projects/${project.id}/branches`, {
      ...json({ name: "exam-week", fromCommitId: mainCommit.commit.id }, as(cookie)),
      method: "POST",
    });
    expect(createBranch.status).toBe(201);
    const branch = await createBranch.json() as any;
    expect(branch.name).toBe("exam-week");

    const beforeMain = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/plan`, { headers: as(cookie) });
    const mainPlan = await beforeMain.json() as any;
    const task = mainPlan.tasks[0].task;
    const editBranch = await app.request(`/api/v1/projects/${project.id}/branches/${branch.id}/commits`, {
      ...json({ baseCommitId: branch.headCommitId, message: "move lit", changes: [{ op: "set_fields", taskId: task.id, fields: { windowStart: "2026-12-12", windowEnd: "2026-12-16" } }] }, as(cookie)),
      method: "POST",
    });
    expect(editBranch.status).toBe(201);

    const branchPlanRes = await app.request(`/api/v1/projects/${project.id}/branches/${branch.id}/plan`, { headers: as(cookie) });
    const branchPlan = await branchPlanRes.json() as any;
    expect(branchPlan.tasks[0].fields.windowStart).toBe("2026-12-12");
    const mainPlanRes = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/plan`, { headers: as(cookie) });
    const mainAfter = await mainPlanRes.json() as any;
    expect(mainAfter.tasks[0].fields.windowStart).toBe("2026-12-10");
  });

  it("rejects stale commits without creating a task", async () => {
    const cookie = await signUp("planning-stale@example.test");
    const { body: project } = await createProject(cookie, "stale");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const first = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "first task" }] }, as(cookie)),
      method: "POST",
    });
    expect(first.status).toBe(201);
    const stale = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "rolled back task" }] }, as(cookie)),
      method: "POST",
    });
    expect(stale.status).toBe(412);
    expect(((await stale.json()) as any).currentHeadCommitId).toBeTruthy();
    const tasks = await app.request(`/api/v1/projects/${project.id}/tasks`, { headers: as(cookie) });
    expect((await tasks.json() as any[]).map((t) => t.title)).toEqual(["first task"]);
  });

  it("clears fields and removes tasks from plans without deleting tasks", async () => {
    const cookie = await signUp("planning-clear@example.test");
    const { body: project } = await createProject(cookie, "clear");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const add = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "remove me", fields: { deadline: "2026-12-14", priority: "p2" } }] }, as(cookie)),
      method: "POST",
    });
    const added = await add.json() as any;
    const taskId = added.plan.tasks[0].task.id;
    const clear = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: added.commit.id, changes: [{ op: "set_fields", taskId, fields: { deadline: null } }] }, as(cookie)),
      method: "POST",
    });
    expect(clear.status).toBe(201);
    const cleared = await clear.json() as any;
    expect(cleared.plan.tasks[0].fields.deadline).toBeUndefined();
    const remove = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: cleared.commit.id, changes: [{ op: "remove_from_plan", taskId }] }, as(cookie)),
      method: "POST",
    });
    expect(remove.status).toBe(201);
    expect((await (await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/plan`, { headers: as(cookie) })).json() as any).tasks).toEqual([]);
    expect((await (await app.request(`/api/v1/projects/${project.id}/tasks`, { headers: as(cookie) })).json() as any[]).map((t) => t.title)).toEqual(["remove me"]);
  });

  it("rejects duplicate, invalid-window and nothing-changed commits", async () => {
    const cookie = await signUp("planning-validation@example.test");
    const { body: project } = await createProject(cookie, "validation");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const add = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "geo", fields: { windowStart: "2026-12-10", windowEnd: "2026-12-14", priority: "p1" } }] }, as(cookie)),
      method: "POST",
    });
    expect(add.status).toBe(201);
    const added = await add.json() as any;
    const duplicateName = await app.request(`/api/v1/projects/${project.id}/branches`, { ...json({ name: "MAIN" }, as(cookie)), method: "POST" });
    expect(duplicateName.status).toBe(409);
    const nothing = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: added.commit.id, changes: [{ op: "set_fields", taskId: added.plan.tasks[0].task.id, fields: { priority: "p1" } }] }, as(cookie)),
      method: "POST",
    });
    expect(nothing.status).toBe(400);
    expect((await nothing.json() as any).title).toBe("Nothing changed");
    const badWindow = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: added.commit.id, changes: [{ op: "set_fields", taskId: added.plan.tasks[0].task.id, fields: { windowStart: "2026-12-15", windowEnd: "2026-12-14" } }] }, as(cookie)),
      method: "POST",
    });
    expect(badWindow.status).toBe(400);
  });

  it("hides outsiders and lets viewers read but not write", async () => {
    const owner = await signUp("planning-owner@example.test");
    const { body: project } = await createProject(owner, "roles");
    const viewer = await signUp("planning-viewer@example.test");
    const me = await (await app.request("/api/v1/me", { headers: as(viewer) })).json() as any;
    await h.db.insert(schema.workspaceMembers).values({ workspaceId: project.workspaceId, userId: me.user.id, role: "viewer" });
    await h.db.insert(schema.projectAccess).values({ projectId: project.id, userId: me.user.id });
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(viewer) })).json() as any[];
    expect((await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(viewer) })).status).toBe(200);
    const write = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "no" }] }, as(viewer)),
      method: "POST",
    });
    expect(write.status).toBe(403);
    const outsider = await signUp("planning-outsider@example.test");
    expect((await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(outsider) })).status).toBe(404);
  });
});

describe("execution API", () => {
  it("stores task status, subtasks and evidence outside branch plans", async () => {
    const cookie = await signUp("execution-status@example.test");
    const { body: project } = await createProject(cookie, "execution");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const add = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "lit worksheet" }] }, as(cookie)),
      method: "POST",
    });
    const added = await add.json() as any;
    const taskId = added.plan.tasks[0].task.id;

    const status = await app.request(`/api/v1/projects/${project.id}/tasks/${taskId}/status`, {
      ...json({ status: "in_progress" }, as(cookie, { "if-match": '"1"' })),
      method: "PUT",
    });
    expect(status.status).toBe(200);

    const subtask = await app.request(`/api/v1/projects/${project.id}/tasks/${taskId}/subtasks`, {
      ...json({ title: "read poems", estimatedMinutes: 30 }, as(cookie)),
      method: "POST",
    });
    expect(subtask.status).toBe(201);
    const sub = await subtask.json() as any;
    const toggle = await app.request(`/api/v1/projects/${project.id}/tasks/${taskId}/subtasks/${sub.id}`, {
      ...json({ completed: true }, as(cookie, { "if-match": '"1"' })),
      method: "PATCH",
    });
    expect(toggle.status).toBe(200);

    const note = await app.request(`/api/v1/projects/${project.id}/tasks/${taskId}/evidence`, {
      ...json({ text: "finished the first section" }, as(cookie)),
      method: "POST",
    });
    expect(note.status).toBe(201);
    const evidenceRows = await app.request(`/api/v1/projects/${project.id}/tasks/${taskId}/evidence`, { headers: as(cookie) });
    expect((await evidenceRows.json() as any[])[0].text).toBe("finished the first section");

    const execution = await app.request(`/api/v1/projects/${project.id}/execution/tasks`, { headers: as(cookie) });
    expect((await execution.json() as any[])[0]).toMatchObject({ status: "in_progress", task: { id: taskId } });
  });

  it("starts, pauses, resumes and finishes one user Pomodoro with idempotency", async () => {
    const cookie = await signUp("execution-pomodoro@example.test");
    const { body: project } = await createProject(cookie, "focus");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const add = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "focus task" }] }, as(cookie)),
      method: "POST",
    });
    const added = await add.json() as any;
    const taskId = added.plan.tasks[0].task.id;
    const start = await app.request(`/api/v1/projects/${project.id}/pomodoros/start`, {
      ...json({ taskId, durationSeconds: 1500 }, as(cookie, { "idempotency-key": "start-1" })),
      method: "POST",
    });
    expect(start.status).toBe(201);
    const session = await start.json() as any;
    expect(session.state).toBe("running");

    const pause = await app.request(`/api/v1/projects/${project.id}/pomodoros/${session.id}/pause`, {
      ...json({}, as(cookie)), method: "POST",
    });
    expect(pause.status).toBe(200);
    expect((await pause.json() as any).state).toBe("paused");
    const resume = await app.request(`/api/v1/projects/${project.id}/pomodoros/${session.id}/resume`, {
      ...json({}, as(cookie)), method: "POST",
    });
    expect(resume.status).toBe(200);
    expect((await resume.json() as any).state).toBe("running");
    const finish = await app.request(`/api/v1/projects/${project.id}/pomodoros/${session.id}/finish`, {
      ...json({ note: "section finished" }, as(cookie, { "idempotency-key": "finish-1" })),
      method: "POST",
    });
    expect(finish.status).toBe(200);
    expect((await finish.json() as any).state).toBe("completed");
  });

  it("hides outsiders and lets viewers read but not write execution data", async () => {
    const owner = await signUp("execution-owner@example.test");
    const { body: project } = await createProject(owner, "roles");
    const viewer = await signUp("execution-viewer@example.test");
    const me = await (await app.request("/api/v1/me", { headers: as(viewer) })).json() as any;
    await h.db.insert(schema.workspaceMembers).values({ workspaceId: project.workspaceId, userId: me.user.id, role: "viewer" });
    await h.db.insert(schema.projectAccess).values({ projectId: project.id, userId: me.user.id });
    expect((await app.request(`/api/v1/projects/${project.id}/execution/tasks`, { headers: as(viewer) })).status).toBe(200);
    expect((await app.request(`/api/v1/projects/${project.id}/activity`, { headers: as(viewer) })).status).toBe(200);
    const outsider = await signUp("execution-outsider@example.test");
    expect((await app.request(`/api/v1/projects/${project.id}/execution/tasks`, { headers: as(outsider) })).status).toBe(404);
  });
});

describe("collaboration API", () => {
  it("lists members, creates and accepts a pending invite", async () => {
    const owner = await signUp("collab-owner@example.test", "Owner");
    const { body: project } = await createProject(owner, "collaboration");
    const members = await app.request(`/api/v1/projects/${project.id}/members`, { headers: as(owner) });
    expect(members.status).toBe(200);
    expect((await members.json() as any[])[0].role).toBe("owner");

    const invited = await app.request(`/api/v1/projects/${project.id}/invites`, {
      ...json({ email: "collab-member@example.test", role: "editor" }, as(owner)),
      method: "POST",
    });
    expect(invited.status).toBe(201);
    const invite = await invited.json() as any;
    const pending = await app.request(`/api/v1/projects/${project.id}/invites`, { headers: as(owner) });
    expect((await pending.json() as any[]).map((i) => i.email)).toContain("collab-member@example.test");

    const member = await signUp("collab-member@example.test", "Member");
    const accept = await app.request(`/api/v1/workspaces/${project.workspaceId}/invites/${invite.id}/accept`, {
      ...json({}, as(member)), method: "POST",
    });
    expect(accept.status).toBe(200);
    const after = await app.request(`/api/v1/projects/${project.id}/members`, { headers: as(owner) });
    expect((await after.json() as any[]).map((m) => m.email)).toContain("collab-member@example.test");
  });

  it("changes roles and project access with optimistic versions", async () => {
    const owner = await signUp("collab-role-owner@example.test");
    const { body: project } = await createProject(owner, "role project");
    const invited = await signUp("collab-role-member@example.test");
    const me = await (await app.request("/api/v1/me", { headers: as(invited) })).json() as any;
    await h.db.insert(schema.workspaceMembers).values({ workspaceId: project.workspaceId, userId: me.user.id, role: "viewer" });
    await h.db.insert(schema.projectAccess).values({ projectId: project.id, userId: me.user.id });

    const change = await app.request(`/api/v1/projects/${project.id}/members/${me.user.id}`, {
      ...json({ role: "editor" }, as(owner, { "if-match": '"1"' })),
      method: "PATCH",
    });
    expect(change.status).toBe(200);
    expect((await change.json() as any).role).toBe("editor");

    const stale = await app.request(`/api/v1/projects/${project.id}/members/${me.user.id}`, {
      ...json({ role: "viewer" }, as(owner, { "if-match": '"1"' })),
      method: "PATCH",
    });
    expect(stale.status).toBe(412);

    const access = await app.request(`/api/v1/projects/${project.id}/access`, {
      ...json({ userId: me.user.id, allowed: false }, as(owner)),
      method: "PUT",
    });
    expect(access.status).toBe(200);
    expect((await app.request(`/api/v1/projects/${project.id}`, { headers: as(invited) })).status).toBe(404);
  });

  it("lets only the owner transfer ownership and records audit", async () => {
    const owner = await signUp("collab-transfer-owner@example.test");
    const { body: project } = await createProject(owner, "transfer");
    const editor = await signUp("collab-transfer-editor@example.test");
    const me = await (await app.request("/api/v1/me", { headers: as(editor) })).json() as any;
    await h.db.insert(schema.workspaceMembers).values({ workspaceId: project.workspaceId, userId: me.user.id, role: "editor" });
    await h.db.insert(schema.projectAccess).values({ projectId: project.id, userId: me.user.id });

    const transfer = await app.request(`/api/v1/projects/${project.id}/ownership`, {
      ...json({ userId: me.user.id }, as(owner)),
      method: "POST",
    });
    expect(transfer.status).toBe(200);
    expect((await transfer.json() as any).ownerId).toBe(me.user.id);

    const audit = await app.request(`/api/v1/projects/${project.id}/audit`, { headers: as(editor) });
    expect(audit.status).toBe(200);
    expect((await audit.json() as any[]).some((entry) => entry.action === "ownership.transferred")).toBe(true);
  });

  it("hides outsiders and rejects viewer collaboration writes", async () => {
    const owner = await signUp("collab-outsider-owner@example.test");
    const { body: project } = await createProject(owner, "private");
    const viewer = await signUp("collab-viewer@example.test");
    const me = await (await app.request("/api/v1/me", { headers: as(viewer) })).json() as any;
    await h.db.insert(schema.workspaceMembers).values({ workspaceId: project.workspaceId, userId: me.user.id, role: "viewer" });
    await h.db.insert(schema.projectAccess).values({ projectId: project.id, userId: me.user.id });
    const invite = await app.request(`/api/v1/projects/${project.id}/invites`, {
      ...json({ email: "no@example.test" }, as(viewer)),
      method: "POST",
    });
    expect(invite.status).toBe(403);
    const outsider = await signUp("collab-no-access@example.test");
    expect((await app.request(`/api/v1/projects/${project.id}/members`, { headers: as(outsider) })).status).toBe(404);
  });
});

describe("merge API", () => {
  it("merges a clean branch and creates a two-parent merge commit", async () => {
    const cookie = await signUp("merge-clean@example.test");
    const { body: project } = await createProject(cookie, "merge clean");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];

    const create = await app.request(`/api/v1/projects/${project.id}/branches`, {
      ...json({ name: "feature", description: "" }, as(cookie)), method: "POST",
    });
    const feature = await create.json() as any;
    const add = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/commits`, {
      ...json({ baseCommitId: feature.headCommitId, changes: [{ op: "add_task", title: "calc revision", fields: { plannedMinutes: 240 } }] }, as(cookie)), method: "POST",
    });
    expect(add.status).toBe(201);
    const added = await add.json() as any;

    const preview = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/compare?target=${main.id}`, { headers: as(cookie) });
    expect(preview.status).toBe(200);
    expect((await preview.json() as any).conflicts).toEqual([]);

    const merge = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/merge`, {
      ...json({ targetBranchId: main.id, baseCommitId: main.headCommitId, resolutions: {}, message: "merge feature" }, as(cookie)),
      method: "POST",
    });
    expect(merge.status).toBe(201);
    const merged = await merge.json() as any;
    expect(merged.commit.parentIds).toHaveLength(2);
    expect(merged.commit.parentIds).toContain(main.headCommitId);
    expect(merged.commit.parentIds).toContain(added.commit.id);
    expect(merged.source.status).toBe("merged");
    expect(merged.plan.tasks.map((x: any) => x.task.title)).toContain("calc revision");
  });

  it("requires field conflict resolution and applies the chosen side", async () => {
    const cookie = await signUp("merge-conflict@example.test");
    const { body: project } = await createProject(cookie, "merge conflict");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];

    const baseAdd = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "geo exam thesis", fields: { deadline: "2026-12-12" } }] }, as(cookie)),
      method: "POST",
    });
    const base = await baseAdd.json() as any;
    const taskId = base.plan.tasks[0].task.id;

    const create = await app.request(`/api/v1/projects/${project.id}/branches`, {
      ...json({ name: "exam-week", description: "" }, as(cookie)), method: "POST",
    });
    const feature = await create.json() as any;
    const mainEdit = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: base.commit.id, changes: [{ op: "set_fields", taskId, fields: { deadline: "2026-12-14" } }] }, as(cookie)), method: "POST",
    });
    expect(mainEdit.status).toBe(201);
    const mainAfter = await mainEdit.json() as any;
    const featureEdit = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/commits`, {
      ...json({ baseCommitId: feature.headCommitId, changes: [{ op: "set_fields", taskId, fields: { deadline: "2026-12-17" } }] }, as(cookie)), method: "POST",
    });
    expect(featureEdit.status).toBe(201);

    const preview = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/compare?target=${main.id}`, { headers: as(cookie) });
    const data = await preview.json() as any;
    expect(data.conflicts).toContainEqual(expect.objectContaining({ kind: "field", taskId, field: "deadline" }));

    const unresolved = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/merge`, {
      ...json({ targetBranchId: main.id, baseCommitId: mainAfter.commit.id, resolutions: {} }, as(cookie)), method: "POST",
    });
    expect(unresolved.status).toBe(400);
    expect((await unresolved.json() as any).unresolved).toContain(`${taskId}:deadline`);

    const resolved = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/merge`, {
      ...json({ targetBranchId: main.id, baseCommitId: mainAfter.commit.id, resolutions: { [`${taskId}:deadline`]: "theirs" } }, as(cookie)), method: "POST",
    });
    expect(resolved.status).toBe(201);
    const merged = await resolved.json() as any;
    expect(merged.plan.tasks.find((x: any) => x.task.id === taskId).fields.deadline).toBe("2026-12-17");
  });

  it("detects delete versus edit and refuses a stale target head", async () => {
    const cookie = await signUp("merge-delete@example.test");
    const { body: project } = await createProject(cookie, "merge delete");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const baseAdd = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: main.headCommitId, changes: [{ op: "add_task", title: "poster draft", fields: { plannedMinutes: 120 } }] }, as(cookie)), method: "POST",
    });
    const base = await baseAdd.json() as any;
    const taskId = base.plan.tasks[0].task.id;
    const create = await app.request(`/api/v1/projects/${project.id}/branches`, { ...json({ name: "feature", description: "" }, as(cookie)), method: "POST" });
    const feature = await create.json() as any;
    const remove = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/commits`, {
      ...json({ baseCommitId: feature.headCommitId, changes: [{ op: "remove_from_plan", taskId }] }, as(cookie)), method: "POST",
    });
    expect(remove.status).toBe(201);
    const mainEdit = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({ baseCommitId: base.commit.id, changes: [{ op: "set_fields", taskId, fields: { plannedMinutes: 180 } }] }, as(cookie)), method: "POST",
    });
    expect(mainEdit.status).toBe(201);
    const mainAfter = await mainEdit.json() as any;
    const preview = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/compare?target=${main.id}`, { headers: as(cookie) });
    expect((await preview.json() as any).conflicts).toContainEqual(expect.objectContaining({ kind: "edit_delete", taskId }));

    const stale = await app.request(`/api/v1/projects/${project.id}/branches/${feature.id}/merge`, {
      ...json({ targetBranchId: main.id, baseCommitId: base.commit.id, resolutions: { [taskId]: "keep" } }, as(cookie)), method: "POST",
    });
    expect(stale.status).toBe(412);
    expect((await stale.json() as any).currentHeadCommitId).toBe(mainAfter.commit.id);
  });
});

describe("projects", () => {
  it("creates a workspace once, then projects inside it", async () => {
    const cookie = await signUp("cara@example.test", "Cara");
    const first = await createProject(cookie, "term project");
    const second = await createProject(cookie, "essay series");
    expect(first.res.status).toBe(201);
    expect(first.body).toMatchObject({ name: "term project", role: "owner", status: "active", version: 1 });
    expect(second.body.workspaceId).toBe(first.body.workspaceId);
    const list = (await (await app.request("/api/v1/projects", { headers: as(cookie) })).json()) as any[];
    expect(list.map((p) => p.name).sort()).toEqual(["essay series", "term project"]);
  });
  it("rejects an empty name", async () => {
    const cookie = await signUp("dan@example.test");
    const { res } = await createProject(cookie, "   ");
    expect(res.status).toBe(400);
  });
  it("hides other people's projects: 404, never 403", async () => {
    const owner = await signUp("fay@example.test");
    const stranger = await signUp("gus@example.test");
    const { body } = await createProject(owner);
    expect((await app.request(`/api/v1/projects/${body.id}`, { headers: as(stranger) })).status).toBe(404);
    expect((await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "mine now" }, as(stranger)), method: "PATCH" })).status).toBe(404);
    const list = (await (await app.request("/api/v1/projects", { headers: as(stranger) })).json()) as any[];
    expect(list).toEqual([]);
  });
  it("updates with the right version and bumps it", async () => {
    const cookie = await signUp("hal@example.test");
    const { body } = await createProject(cookie);
    const res = await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "renamed" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "renamed", version: 2 });
    expect(res.headers.get("etag")).toBe('"2"');
  });
  it("asks for If-Match, and returns the current copy on a stale write", async () => {
    const cookie = await signUp("ian@example.test");
    const { body } = await createProject(cookie);
    const missing = await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "a" }, as(cookie)), method: "PATCH" });
    expect(missing.status).toBe(428);
    await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "first" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    const stale = await app.request(`/api/v1/projects/${body.id}`, { ...json({ name: "second" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    expect(stale.status).toBe(412);
    expect(((await stale.json()) as any).current).toMatchObject({ name: "first", version: 2 });
  });
  it("archives and restores projects, which are never deleted", async () => {
    const cookie = await signUp("joy@example.test");
    const { body } = await createProject(cookie);
    const archived = await app.request(`/api/v1/projects/${body.id}`, { ...json({ status: "archived" }, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
    expect(((await archived.json()) as any).status).toBe("archived");
    expect(((await (await app.request("/api/v1/projects", { headers: as(cookie) })).json()) as any[])).toEqual([]);
    expect(((await (await app.request("/api/v1/projects?status=archived", { headers: as(cookie) })).json()) as any[])).toHaveLength(1);
    expect((await app.request(`/api/v1/projects/${body.id}`, { method: "DELETE", headers: as(cookie) })).status).toBe(404);
  });
  it("applies roles: viewers cannot edit, editors cannot archive", async () => {
    const owner = await signUp("kim@example.test");
    const { body } = await createProject(owner);
    for (const [email, role] of [["viewer@example.test", "viewer"], ["editor@example.test", "editor"]] as const) {
      const cookie = await signUp(email);
      const me = (await (await app.request("/api/v1/me", { headers: as(cookie) })).json()) as any;
      await h.db.insert(schema.workspaceMembers).values({ workspaceId: body.workspaceId, userId: me.user.id, role });
      await h.db.insert(schema.projectAccess).values({ projectId: body.id, userId: me.user.id });
      const patch = (b: object) => app.request(`/api/v1/projects/${body.id}`, { ...json(b, as(cookie, { "if-match": '"1"' })), method: "PATCH" });
      if (role === "viewer") {
        expect((await app.request(`/api/v1/projects/${body.id}`, { headers: as(cookie) })).status).toBe(200);
        expect((await patch({ name: "nope" })).status).toBe(403);
      } else {
        expect((await patch({ status: "archived" })).status).toBe(403);
        expect((await patch({ name: "editor rename" })).status).toBe(200);
      }
    }
    expect(uuidv7()).toBeTruthy();
  });
});

describe("AI API", () => {
  it("keeps AI off by default, minimizes inputs, and applies a suggestion only after acceptance", async () => {
    const cookie = await signUp("ai-opt-in@example.test");
    const { body: project } = await createProject(cookie, "AI opt in");
    const [main] = await (await app.request(`/api/v1/projects/${project.id}/branches`, { headers: as(cookie) })).json() as any[];
    const added = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/commits`, {
      ...json({
        baseCommitId: main.headCommitId,
        changes: [{ op: "add_task", title: "calc revision", fields: { priority: "p2", deadline: "2026-12-10" } }],
      }, as(cookie)),
      method: "POST",
    });
    const taskId = ((await added.json()) as any).plan.tasks[0].task.id;

    const defaults = await app.request("/api/v1/ai/preferences", { headers: as(cookie) });
    expect(await defaults.json()).toMatchObject({
      permissions: { enabled: false, taskText: false, deadlinesAndEstimates: false },
      provider: "local-ollama",
      dailyLimit: 20,
      usedToday: 0,
    });
    const off = await app.request(`/api/v1/projects/${project.id}/ai/suggestions`, {
      ...json({ kind: "prioritize", taskId }, as(cookie)), method: "POST",
    });
    expect(off.status).toBe(409);

    const enabled = await app.request("/api/v1/ai/preferences", {
      ...json({
        permissions: { enabled: true, taskText: true, deadlinesAndEstimates: false, subtasksAndProgress: false,
          pomodoroHistory: false, canvasGrades: false, calendarBusy: false },
        provider: "local-ollama", localModel: "gemma4:e2b", keepChatText: false,
      }, as(cookie, { "if-match": '"0"' })),
      method: "PUT",
    });
    expect(enabled.status).toBe(200);
    const suggestionResponse = await app.request(`/api/v1/projects/${project.id}/ai/suggestions`, {
      ...json({ kind: "prioritize", taskId }, as(cookie)), method: "POST",
    });
    expect(suggestionResponse.status).toBe(201);
    const prepared = await suggestionResponse.json() as any;
    expect(prepared.input).toEqual({ title: "calc revision", description: "" });
    expect(prepared.input).not.toHaveProperty("deadline");
    expect(prepared.suggestion).toMatchObject({ kind: "prioritize", decision: "open", output: null });

    const beforeAccept = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/plan`, { headers: as(cookie) });
    expect((await beforeAccept.json() as any).tasks[0].fields.priority).toBe("p2");
    const output = await app.request(`/api/v1/projects/${project.id}/ai/suggestions/${prepared.suggestion.id}/output`, {
      ...json({ priority: "p1", reason: "earlier deadline" }, as(cookie)), method: "POST",
    });
    expect(output.status).toBe(200);
    const decided = await app.request(`/api/v1/projects/${project.id}/ai/suggestions/${prepared.suggestion.id}/decision`, {
      ...json({ decision: "accepted" }, as(cookie)), method: "POST",
    });
    expect(decided.status).toBe(200);
    expect(await decided.json()).toMatchObject({ decision: "accepted", output: { priority: "p1" } });
    const afterAccept = await app.request(`/api/v1/projects/${project.id}/branches/${main.id}/plan`, { headers: as(cookie) });
    expect((await afterAccept.json() as any).tasks[0].fields.priority).toBe("p1");
    const me = await (await app.request("/api/v1/me", { headers: as(cookie) })).json() as any;
    await h.db.insert(schema.aiDailyUsage).values({
      userId: me.user.id, day: new Date().toISOString().slice(0, 10), used: 20,
    }).onConflictDoUpdate({
      target: [schema.aiDailyUsage.userId, schema.aiDailyUsage.day],
      set: { used: 20 },
    });
    const limited = await app.request(`/api/v1/projects/${project.id}/ai/suggestions`, {
      ...json({ kind: "prioritize", taskId }, as(cookie)), method: "POST",
    });
    expect(limited.status).toBe(429);
  });
});

describe("Agile API", () => {
  it("keeps backlog status project-level and records sprint scope, stories and burndown", async () => {
    const cookie = await signUp("agile-workflow@example.test");
    const created = await app.request("/api/v1/projects", json({ name: "Agile project", useSprints: true, useStoryPoints: true }, as(cookie)));
    const project = await created.json() as any;
    expect(project).toMatchObject({ useSprints: true, useStoryPoints: true });

    const backlogTaskResponse = await app.request(`/api/v1/projects/${project.id}/backlog/tasks`, {
      ...json({ title: "write literature review" }, as(cookie)), method: "POST",
    });
    expect(backlogTaskResponse.status).toBe(201);
    const backlogTask = await backlogTaskResponse.json() as any;
    const taskId = backlogTask.task.id;
    const story = await app.request(`/api/v1/projects/${project.id}/user-stories`, {
      ...json({ title: "as a student, finish the research", taskIds: [taskId] }, as(cookie)), method: "POST",
    });
    expect(story.status).toBe(201);
    expect((await story.json() as any).taskIds).toEqual([taskId]);

    const startsAt = new Date(Date.now() - 86_400_000).toISOString();
    const endsAt = new Date(Date.now() + 86_400_000).toISOString();
    const sprintResponse = await app.request(`/api/v1/projects/${project.id}/sprints`, {
      ...json({ name: "research week", goal: "finish the first draft", startsAt, endsAt }, as(cookie)), method: "POST",
    });
    expect(sprintResponse.status).toBe(201);
    const sprint = await sprintResponse.json() as any;
    const scope = await app.request(`/api/v1/projects/${project.id}/sprints/${sprint.id}/scope`, {
      ...json({ changes: [{ taskId, action: "add", storyPointsAtScope: 5 }] }, as(cookie, { "if-match": '"1"' })),
      method: "POST",
    });
    expect(scope.status).toBe(200);
    expect(await scope.json()).toMatchObject({ taskCount: 1, storyPoints: 5, version: 2 });

    const backlog = await app.request(`/api/v1/projects/${project.id}/backlog`, { headers: as(cookie) });
    const backlogData = await backlog.json() as any;
    expect(backlogData.tasks[0]).toMatchObject({ task: { id: taskId }, activeSprintId: sprint.id });
    expect(backlogData.tasks[0].storyIds).toHaveLength(1);
    expect(backlogData.stories[0]).toMatchObject({ title: "as a student, finish the research", taskIds: [taskId] });
    const status = await app.request(`/api/v1/projects/${project.id}/tasks/${taskId}/status`, {
      ...json({ status: "done" }, as(cookie, { "if-match": '"1"' })), method: "PUT",
    });
    expect(status.status).toBe(200);
    const detail = await app.request(`/api/v1/projects/${project.id}/sprints/${sprint.id}`, { headers: as(cookie) });
    expect(detail.status).toBe(200);
    const data = await detail.json() as any;
    expect(data.tasks[0]).toMatchObject({ task: { id: taskId }, status: "done", storyPointsAtScope: 5 });
    expect(data.scopeChanges).toEqual([expect.objectContaining({ action: "add", taskId })]);
    expect(data.burndown.at(-1)).toMatchObject({ tasksRemaining: 0, storyPointsRemaining: 0 });

    const planTask = await app.request(`/api/v1/projects/${project.id}/backlog/tasks/${taskId}/plan`, {
      ...json({}, as(cookie)), method: "POST",
    });
    expect(planTask.status).toBe(201);
    const execution = await app.request(`/api/v1/projects/${project.id}/execution/tasks`, { headers: as(cookie) });
    const executionRows = await execution.json() as any[];
    expect(executionRows[0]).toMatchObject({ task: { id: taskId }, status: "done" });
  });
});
