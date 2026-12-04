import { and, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { LOCAL_MODEL_PRESETS } from "@phrenia/ai-core";
import { CreateProject, UpdateProject, defaultAiPermissions, type ProjectDto, type Role } from "@phrenia/shared";
import type { Auth } from "./auth";
import { trustedOrigins } from "./auth";
import { can, type Action } from "./authz";
import { loadProject } from "./access";
import type { Config } from "./config";
import type { Db } from "./db";
import { projectAccess, projects, workspaceMembers, workspaces } from "./db/schema";
import { uuidv7 } from "./ids";
import { problem } from "./http";
import { ensureMainBranch } from "./planning";
import { registerPlanningRoutes } from "./routes-planning";
import { registerExecutionRoutes } from "./routes-execution";
import { registerCollaborationRoutes } from "./routes-collaboration";
import { registerIntegrationRoutes } from "./routes-integrations";
import { registerAiRoutes } from "./routes-ai";
import { registerAgileRoutes } from "./routes-agile";

interface Deps { db: Db; auth: Auth; config: Config }
type Env = { Variables: { user: { id: string; name: string; email: string } } };

export function createApp({ db, auth, config }: Deps) {
  const app = new Hono<Env>();
  const origins = trustedOrigins(config);

  app.get("/health", (c) => c.json({ ok: true, name: "phrenia-api", version: "0.1.0" }));

  // Sign-in, sign-up, sessions, Google: handled by Better Auth.
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  // Cookie sessions need a same-site check on anything that changes data.
  app.use("/api/v1/*", async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const origin = c.req.header("origin");
      if (!origin || !origins.includes(origin)) return problem(c, 403, "Request blocked", "Unknown or missing Origin header");
    }
    await next();
  });

  app.get("/api/v1/config", (c) => c.json({ googleEnabled: !!config.google, geminiEnabled: !!config.geminiApiKey }));
  app.get("/api/v1/ai/providers", (c) =>
    c.json({
      defaultPermissions: defaultAiPermissions(),
      kinds: ["local-ollama", ...(config.geminiApiKey ? ["gemini"] : [])],
      geminiEnabled: !!config.geminiApiKey,
      localPresets: LOCAL_MODEL_PRESETS,
    }),
  );

  // Everything below needs a signed-in user.
  app.use("/api/v1/*", async (c, next) => {
    if (c.req.path === "/api/v1/config" || c.req.path === "/api/v1/ai/providers") return next();
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return problem(c, 401, "Sign in required");
    c.set("user", { id: session.user.id, name: session.user.name, email: session.user.email });
    await next();
  });

  app.get("/api/v1/me", (c) => c.json({ user: c.get("user") }));

  const toDto = (p: typeof projects.$inferSelect, role: Role): ProjectDto => ({
    id: p.id, workspaceId: p.workspaceId, name: p.name, description: p.description, status: p.status, role,
    useSprints: p.useSprints, useStoryPoints: p.useStoryPoints,
    version: p.version, createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(),
  });

  app.get("/api/v1/projects", async (c) => {
    const user = c.get("user");
    const status = c.req.query("status") ?? "active";
    const memberships = await db.select().from(workspaceMembers).where(eq(workspaceMembers.userId, user.id));
    if (memberships.length === 0) return c.json([]);
    const roleBy = new Map(memberships.map((m) => [m.workspaceId, m.role as Role]));
    const rows = await db.select({ project: projects, role: workspaceMembers.role })
      .from(projects)
      .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, projects.workspaceId), eq(workspaceMembers.userId, user.id)))
      .innerJoin(projectAccess, and(eq(projectAccess.projectId, projects.id), eq(projectAccess.userId, user.id)))
      .where(and(inArray(projects.workspaceId, [...roleBy.keys()]), status === "all" ? undefined : eq(projects.status, status === "archived" ? "archived" : "active")))
      .orderBy(desc(projects.createdAt));
    return c.json(rows.map((row) => toDto(row.project, row.role as Role)));
  });

  app.post("/api/v1/projects", async (c) => {
    const user = c.get("user");
    const parsed = CreateProject.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid project", parsed.error.issues[0]?.message);

    if (!can("owner", "project:create")) return problem(c, 403, "Not allowed");
    const created = await db.transaction(async (tx) => {
      // First project: create the person's own workspace and make them its owner.
      let [own] = await tx.select().from(workspaces).where(eq(workspaces.ownerId, user.id)).limit(1);
      if (!own) {
        const id = uuidv7();
        [own] = await tx.insert(workspaces).values({ id, name: `${user.name}'s workspace`, ownerId: user.id }).returning();
        await tx.insert(workspaceMembers).values({ workspaceId: id, userId: user.id, role: "owner" });
      }
      const [project] = await tx.insert(projects).values({
        id: uuidv7(), workspaceId: own!.id, name: parsed.data.name,
        description: parsed.data.description, createdBy: user.id,
        useSprints: parsed.data.useSprints, useStoryPoints: parsed.data.useStoryPoints,
      }).returning();
      await tx.insert(projectAccess).values({ projectId: project!.id, userId: user.id });
      await ensureMainBranch(tx, project!.id, user.id);
      return project!;
    });
    return c.json(toDto(created!, "owner"), 201, { etag: `"${created!.version}"` });
  });

  app.get("/api/v1/projects/:id", async (c) => {
    const found = await loadProject(db, c.get("user").id, c.req.param("id"));
    if (!found || !can(found.role as Role, "project:read")) return problem(c, 404, "Project not found");
    return c.json(toDto(found.project, found.role as Role), 200, { etag: `"${found.project.version}"` });
  });

  app.patch("/api/v1/projects/:id", async (c) => {
    const found = await loadProject(db, c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    const role = found.role as Role;

    const parsed = UpdateProject.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid update", parsed.error.issues[0]?.message);
    const action: Action = parsed.data.status === "archived" || (parsed.data.status === "active" && found.project.status === "archived") ? "project:archive" : "project:update";
    if (!can(role, action)) return problem(c, 403, "Your role cannot do this");

    const ifMatch = c.req.header("if-match")?.replace(/"/g, "");
    if (!ifMatch) return problem(c, 428, "If-Match header required", "Send the version you based the change on");
    const [updated] = await db.update(projects)
      .set({ ...parsed.data, updatedAt: new Date(), version: found.project.version + 1 })
      .where(and(eq(projects.id, found.project.id), eq(projects.version, Number(ifMatch))))
      .returning();
    if (!updated) {
      // Someone changed it first. Return the current copy so the client can reload or resolve.
      const current = await loadProject(db, c.get("user").id, found.project.id);
      return problem(c, 412, "Changed by someone else", "Reload and try again", { current: current ? toDto(current.project, role) : null });
    }
    return c.json(toDto(updated, role), 200, { etag: `"${updated.version}"` });
  });

  registerPlanningRoutes(app, db);
  registerExecutionRoutes(app, db);
  registerCollaborationRoutes(app, db);
  registerIntegrationRoutes(app, db, config);
  registerAiRoutes(app, db, config);
  registerAgileRoutes(app, db);
  return app;
}
