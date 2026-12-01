import { and, asc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { CreateBranch, CommitInput, MergeInput, UpdateBranch } from "@phrenia/shared";
import { loadProject } from "./access";
import { can } from "./authz";
import type { Db } from "./db";
import { branches, commits, tasks } from "./db/schema";
import { problem, type AppEnv } from "./http";
import { uuidv7 } from "./ids";
import {
  PlanError,
  commitChanges,
  ensureMainBranch,
  getPlanDto,
  historyOf,
  loadGraph,
  toBranchDto,
} from "./planning";
import { buildMergePreview, mergeBranch } from "./merge-planning";

export function registerPlanningRoutes(app: Hono<AppEnv>, db: Db) {
  const findProject = async (c: Parameters<typeof loadProject>[0] extends never ? never : any, projectId: string) =>
    loadProject(db, c.get("user").id, projectId);

  app.get("/api/v1/projects/:id/branches", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    await ensureMainBranch(db, found.project.id, c.get("user").id);
    const rows = await db.select().from(branches).where(eq(branches.projectId, found.project.id)).orderBy(asc(branches.createdAt));
    rows.sort((a, b) => (a.isMain === b.isMain ? a.createdAt.getTime() - b.createdAt.getTime() : a.isMain ? -1 : 1));
    const graph = await loadGraph(db, found.project.id);
    return c.json(rows.map((b) => toBranchDto(b, graph)));
  });

  app.post("/api/v1/projects/:id/branches", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "branch:create")) return problem(c, 403, "Your role cannot create branches");
    const parsed = CreateBranch.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid branch", parsed.error.issues[0]?.message);
    const data = parsed.data;
    if (!/^[^\r\n]{1,60}$/.test(data.name)) return problem(c, 400, "Invalid branch", "Use 1 to 60 characters");

    const main = await ensureMainBranch(db, found.project.id, c.get("user").id);
    let start = main.headCommitId;
    if (data.fromCommitId) {
      const [commit] = await db.select().from(commits).where(and(eq(commits.id, data.fromCommitId), eq(commits.projectId, found.project.id))).limit(1);
      if (!commit) return problem(c, 404, "Commit not found");
      start = commit.id;
    }
    const existing = await db.select().from(branches).where(eq(branches.projectId, found.project.id));
    if (existing.some((b) => b.name.toLowerCase() === data.name.toLowerCase())) return problem(c, 409, "Branch name taken");

    const [created] = await db.insert(branches).values({
      id: uuidv7(), projectId: found.project.id, name: data.name, description: data.description,
      createdBy: c.get("user").id, baseCommitId: start, headCommitId: start,
    }).onConflictDoNothing().returning();
    if (!created) return problem(c, 409, "Branch name taken");
    const graph = await loadGraph(db, found.project.id);
    return c.json(toBranchDto(created, graph), 201);
  });

  app.patch("/api/v1/projects/:id/branches/:bid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "branch:update")) return problem(c, 403, "Your role cannot update branches");
    const [branch] = await db.select().from(branches).where(and(eq(branches.id, c.req.param("bid")), eq(branches.projectId, found.project.id))).limit(1);
    if (!branch) return problem(c, 404, "Branch not found");
    const parsed = UpdateBranch.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid branch", parsed.error.issues[0]?.message);
    const data = parsed.data;
    if (data.name !== undefined) {
      if (branch.isMain) return problem(c, 400, "Cannot rename main");
      if (!/^[^\r\n]{1,60}$/.test(data.name)) return problem(c, 400, "Invalid branch", "Use 1 to 60 characters");
      const existing = await db.select().from(branches).where(and(eq(branches.projectId, found.project.id), sql`lower(${branches.name}) = lower(${data.name})`));
      if (existing.some((b) => b.id !== branch.id)) return problem(c, 409, "Branch name taken");
    }
    const [updated] = await db.update(branches).set(data).where(eq(branches.id, branch.id)).returning();
    const graph = await loadGraph(db, found.project.id);
    return c.json(toBranchDto(updated!, graph));
  });

  app.get("/api/v1/projects/:id/branches/:bid/plan", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const [branch] = await db.select().from(branches).where(and(eq(branches.id, c.req.param("bid")), eq(branches.projectId, found.project.id))).limit(1);
    if (!branch) return problem(c, 404, "Branch not found");
    return c.json(await getPlanDto(db, found.project.id, branch));
  });

  app.post("/api/v1/projects/:id/branches/:bid/commits", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "plan:edit")) return problem(c, 403, "Your role cannot edit plans");
    const parsed = CommitInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid commit", parsed.error.issues[0]?.message);
    try {
      const { commit } = await commitChanges(db, {
        projectId: found.project.id, branchId: c.req.param("bid"),
        userId: c.get("user").id, input: parsed.data,
      });
      const [branch] = await db.select().from(branches).where(and(eq(branches.id, c.req.param("bid")), eq(branches.projectId, found.project.id))).limit(1);
      const plan = await getPlanDto(db, found.project.id, branch!);
      const authorName = c.get("user").name;
      const commitDto = {
        id: commit.id, parentIds: commit.parentIds, authorId: commit.authorId, authorName,
        message: commit.message, createdAt: commit.createdAt.toISOString(), changes: commit.changes,
      };
      return c.json({ commit: commitDto, plan }, 201);
    } catch (error) {
      if (error instanceof PlanError) return problem(c, error.status, error.message, undefined, error.extra);
      throw error;
    }
  });

  app.get("/api/v1/projects/:id/branches/:bid/commits", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const [branch] = await db.select().from(branches).where(and(eq(branches.id, c.req.param("bid")), eq(branches.projectId, found.project.id))).limit(1);
    if (!branch) return problem(c, 404, "Branch not found");
    const raw = Number(c.req.query("limit") ?? "30");
    const limit = Number.isInteger(raw) && raw >= 1 && raw <= 100 ? raw : 30;
    return c.json(await historyOf(db, found.project.id, branch.headCommitId, limit));
  });

  app.get("/api/v1/projects/:id/branches/:bid/compare", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const sourceId = c.req.param("bid");
    const targetId = c.req.query("target");
    if (!targetId) return problem(c, 400, "Target branch required");
    const [source] = await db.select().from(branches).where(and(eq(branches.id, sourceId), eq(branches.projectId, found.project.id))).limit(1);
    const [target] = await db.select().from(branches).where(and(eq(branches.id, targetId), eq(branches.projectId, found.project.id))).limit(1);
    if (!source || !target) return problem(c, 404, "Branch not found");
    return c.json(await buildMergePreview(db, found.project.id, source, target));
  });

  app.post("/api/v1/projects/:id/branches/:bid/merge", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "merge:apply")) return problem(c, 403, "Your role cannot merge branches");
    const parsed = MergeInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid merge", parsed.error.issues[0]?.message);
    try {
      return c.json(await mergeBranch(db, {
        projectId: found.project.id,
        sourceBranchId: c.req.param("bid"),
        userId: c.get("user").id,
        input: parsed.data,
      }), 201);
    } catch (error) {
      if (error instanceof PlanError) return problem(c, error.status, error.message, undefined, error.extra);
      throw error;
    }
  });

  app.get("/api/v1/projects/:id/tasks", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "plan:read")) return problem(c, 404, "Project not found");
    const rows = await db.select().from(tasks).where(eq(tasks.projectId, found.project.id)).orderBy(asc(tasks.createdAt));
    return c.json(rows.map((t) => ({
      id: t.id, title: t.title, description: t.description, source: t.source, createdAt: t.createdAt.toISOString(),
    })));
  });
}
