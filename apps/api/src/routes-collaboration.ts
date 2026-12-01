import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { CreateInvite, TransferOwnership, UpdateMemberRole, UpdateProjectAccess } from "@phrenia/shared";
import { loadProject } from "./access";
import { can } from "./authz";
import type { Db } from "./db";
import { activity, auditLog, invites, projectAccess, projects, user, workspaceMembers, workspaces } from "./db/schema";
import { problem, type AppEnv } from "./http";
import { uuidv7 } from "./ids";

export function registerCollaborationRoutes(app: Hono<AppEnv>, db: Db) {
  const findProject = async (c: any, projectId: string) => loadProject(db, c.get("user").id, projectId);

  async function audit(params: {
    workspaceId: string; projectId?: string; actorId: string; action: string;
    target: string; before?: Record<string, unknown> | null; after?: Record<string, unknown> | null;
  }) {
    await db.insert(auditLog).values({
      id: uuidv7(), workspaceId: params.workspaceId, projectId: params.projectId ?? null,
      actorId: params.actorId, action: params.action, target: params.target,
      before: params.before ?? null, after: params.after ?? null,
    });
  }

  app.get("/api/v1/projects/:id/members", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "members:read")) return problem(c, 404, "Project not found");
    const rows = await db.select({
      member: workspaceMembers,
      person: user,
      access: projectAccess,
    })
      .from(projectAccess)
      .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, projectAccess.userId)))
      .innerJoin(user, eq(user.id, projectAccess.userId))
      .where(eq(projectAccess.projectId, found.project.id));
    return c.json(rows.map((row) => ({
      userId: row.member.userId,
      name: row.person.name,
      email: row.person.email,
      role: row.member.role,
      version: row.member.version,
      createdAt: row.member.createdAt.toISOString(),
    })).sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : a.name.localeCompare(b.name))));
  });

  app.patch("/api/v1/projects/:id/members/:uid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "members:manage")) return problem(c, 403, "Your role cannot manage members");
    const targetId = c.req.param("uid");
    if (targetId === c.get("user").id) return problem(c, 409, "You cannot change your own owner role here");
    const parsed = UpdateMemberRole.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid role", parsed.error.issues[0]?.message);
    const [target] = await db.select().from(workspaceMembers).where(and(
      eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, targetId),
    )).limit(1);
    if (!target) return problem(c, 404, "Member not found");
    if (target.role === "owner") return problem(c, 409, "Transfer ownership before changing the owner");
    const ifMatch = c.req.header("if-match")?.replace(/"/g, "");
    if (!ifMatch) return problem(c, 428, "If-Match header required", "Send the member version");
    if (Number(ifMatch) !== target.version) return problem(c, 412, "Member changed", "Reload and try again", {
      current: { userId: target.userId, role: target.role, version: target.version },
    });
    const [saved] = await db.update(workspaceMembers).set({ role: parsed.data.role, version: target.version + 1 })
      .where(and(eq(workspaceMembers.workspaceId, target.workspaceId), eq(workspaceMembers.userId, target.userId)))
      .returning();
    await audit({
      workspaceId: found.project.workspaceId, projectId: found.project.id, actorId: c.get("user").id,
      action: "member.role_changed", target: target.userId,
      before: { role: target.role }, after: { role: saved!.role },
    });
    await db.insert(activity).values({
      id: uuidv7(), projectId: found.project.id, kind: "members", source: c.get("user").name,
      title: "changed a member role", detail: `${target.role} to ${saved!.role}`, occurredAt: new Date(),
    });
    const [person] = await db.select().from(user).where(eq(user.id, target.userId)).limit(1);
    return c.json({
      userId: saved!.userId, name: person?.name ?? "", email: person?.email ?? "", role: saved!.role,
      version: saved!.version, createdAt: target.createdAt.toISOString(),
    });
  });

  app.delete("/api/v1/projects/:id/members/:uid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "members:manage")) return problem(c, 403, "Your role cannot remove members");
    const targetId = c.req.param("uid");
    if (targetId === c.get("user").id) return problem(c, 409, "Use ownership transfer before leaving this project");
    const [target] = await db.select().from(workspaceMembers).where(and(
      eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, targetId),
    )).limit(1);
    if (!target) return problem(c, 404, "Member not found");
    if (target.role === "owner") return problem(c, 409, "Transfer ownership before removing the owner");
    await db.delete(projectAccess).where(and(eq(projectAccess.projectId, found.project.id), eq(projectAccess.userId, targetId)));
    await audit({
      workspaceId: found.project.workspaceId, projectId: found.project.id, actorId: c.get("user").id,
      action: "member.removed", target: targetId, before: { role: target.role }, after: null,
    });
    return c.body(null, 204);
  });

  app.get("/api/v1/projects/:id/invites", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "members:read")) return problem(c, 404, "Project not found");
    const rows = await db.select().from(invites).where(and(
      eq(invites.workspaceId, found.project.workspaceId),
      eq(invites.status, "pending"),
    )).orderBy(desc(invites.createdAt));
    return c.json(rows.map((i) => ({
      id: i.id, workspaceId: i.workspaceId, email: i.email, role: i.role,
      status: i.status, expiresAt: i.expiresAt.toISOString(), version: i.version, createdAt: i.createdAt.toISOString(),
    })));
  });

  app.post("/api/v1/projects/:id/invites", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "members:invite")) return problem(c, 403, "Your role cannot invite members");
    const parsed = CreateInvite.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid invitation", parsed.error.issues[0]?.message);
    const existing = await db.select().from(invites).where(and(
      eq(invites.workspaceId, found.project.workspaceId),
      eq(invites.email, parsed.data.email.toLowerCase()),
      eq(invites.status, "pending"),
    )).limit(1);
    if (existing[0]) return problem(c, 409, "An invitation is already pending");
    const now = new Date();
    const [saved] = await db.insert(invites).values({
      id: uuidv7(), workspaceId: found.project.workspaceId, email: parsed.data.email.toLowerCase(),
      role: parsed.data.role, invitedBy: c.get("user").id, expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    }).returning();
    await audit({
      workspaceId: found.project.workspaceId, projectId: found.project.id, actorId: c.get("user").id,
      action: "member.invited", target: saved!.email, before: null,
      after: { role: saved!.role, status: saved!.status },
    });
    return c.json({
      id: saved!.id, workspaceId: saved!.workspaceId, email: saved!.email, role: saved!.role,
      status: saved!.status, expiresAt: saved!.expiresAt.toISOString(), version: saved!.version,
      createdAt: saved!.createdAt.toISOString(),
    }, 201);
  });

  app.patch("/api/v1/projects/:id/invites/:iid", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "members:manage")) return problem(c, 403, "Your role cannot manage invitations");
    const [invite] = await db.select().from(invites).where(and(
      eq(invites.id, c.req.param("iid")), eq(invites.workspaceId, found.project.workspaceId),
    )).limit(1);
    if (!invite) return problem(c, 404, "Invite not found");
    const body = await c.req.json().catch(() => null) as { action?: "resend" | "cancel" } | null;
    if (body?.action === "cancel") {
      const [saved] = await db.update(invites).set({ status: "cancelled", version: invite.version + 1 })
        .where(eq(invites.id, invite.id)).returning();
      await audit({
        workspaceId: found.project.workspaceId, projectId: found.project.id, actorId: c.get("user").id,
        action: "member.invite_cancelled", target: invite.email, before: { status: invite.status },
        after: { status: saved!.status },
      });
      return c.json({
        id: saved!.id, workspaceId: saved!.workspaceId, email: saved!.email, role: saved!.role,
        status: saved!.status, expiresAt: saved!.expiresAt.toISOString(), version: saved!.version,
        createdAt: saved!.createdAt.toISOString(),
      });
    }
    if (body?.action === "resend") {
      const now = new Date();
      const [saved] = await db.update(invites).set({
        status: "pending", expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000), version: invite.version + 1,
      }).where(eq(invites.id, invite.id)).returning();
      await audit({
        workspaceId: found.project.workspaceId, projectId: found.project.id, actorId: c.get("user").id,
        action: "member.invite_resend", target: invite.email, before: { status: invite.status },
        after: { status: saved!.status },
      });
      return c.json({
        id: saved!.id, workspaceId: saved!.workspaceId, email: saved!.email, role: saved!.role,
        status: saved!.status, expiresAt: saved!.expiresAt.toISOString(), version: saved!.version,
        createdAt: saved!.createdAt.toISOString(),
      });
    }
    return problem(c, 400, "Invalid invitation action");
  });

  app.post("/api/v1/workspaces/:wid/invites/:iid/accept", async (c) => {
    const [invite] = await db.select().from(invites).where(and(
      eq(invites.id, c.req.param("iid")), eq(invites.workspaceId, c.req.param("wid")), eq(invites.status, "pending"),
    )).limit(1);
    if (!invite) return problem(c, 404, "Invite not found");
    if (invite.email !== c.get("user").email.toLowerCase()) return problem(c, 403, "This invitation belongs to another email");
    if (invite.expiresAt.getTime() < Date.now()) {
      await db.update(invites).set({ status: "expired", version: invite.version + 1 }).where(eq(invites.id, invite.id));
      return problem(c, 409, "Invitation expired");
    }
    await db.transaction(async (tx) => {
      await tx.insert(workspaceMembers).values({
        workspaceId: invite.workspaceId, userId: c.get("user").id, role: invite.role,
      }).onConflictDoUpdate({ target: [workspaceMembers.workspaceId, workspaceMembers.userId], set: { role: invite.role } });
      const rows = await tx.select().from(projects).where(eq(projects.workspaceId, invite.workspaceId));
      if (rows.length) await tx.insert(projectAccess).values(rows.map((p) => ({ projectId: p.id, userId: c.get("user").id }))).onConflictDoNothing();
      await tx.update(invites).set({ status: "accepted", version: invite.version + 1 }).where(eq(invites.id, invite.id));
      await tx.insert(auditLog).values({
        id: uuidv7(), workspaceId: invite.workspaceId, projectId: null, actorId: c.get("user").id,
        action: "member.invite_accepted", target: invite.email, before: { status: "pending" },
        after: { status: "accepted", role: invite.role },
      });
    });
    return c.json({ accepted: true, workspaceId: invite.workspaceId });
  });

  app.get("/api/v1/projects/:id/access", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "members:read")) return problem(c, 404, "Project not found");
    const rows = await db.select({ member: workspaceMembers, person: user, access: projectAccess })
      .from(workspaceMembers)
      .innerJoin(user, eq(user.id, workspaceMembers.userId))
      .leftJoin(projectAccess, and(eq(projectAccess.projectId, found.project.id), eq(projectAccess.userId, workspaceMembers.userId)))
      .where(eq(workspaceMembers.workspaceId, found.project.workspaceId))
      .orderBy(asc(user.name));
    return c.json(rows.map((row) => ({
      projectId: found.project.id,
      userId: row.member.userId,
      name: row.person.name,
      email: row.person.email,
      role: row.member.role,
      version: row.access?.version ?? 0,
      allowed: !!row.access,
    })));
  });

  app.put("/api/v1/projects/:id/access", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "members:manage")) return problem(c, 403, "Your role cannot change project access");
    const parsed = UpdateProjectAccess.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid project access", parsed.error.issues[0]?.message);
    const [member] = await db.select().from(workspaceMembers).where(and(
      eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, parsed.data.userId),
    )).limit(1);
    if (!member) return problem(c, 404, "Member not found");
    if (member.role === "owner" && !parsed.data.allowed) return problem(c, 409, "The owner must keep project access");
    if (parsed.data.allowed) {
      await db.insert(projectAccess).values({ projectId: found.project.id, userId: parsed.data.userId }).onConflictDoNothing();
    } else {
      await db.delete(projectAccess).where(and(eq(projectAccess.projectId, found.project.id), eq(projectAccess.userId, parsed.data.userId)));
    }
    await audit({
      workspaceId: found.project.workspaceId, projectId: found.project.id, actorId: c.get("user").id,
      action: "project.access_changed", target: parsed.data.userId,
      before: { allowed: !parsed.data.allowed }, after: { allowed: parsed.data.allowed },
    });
    return c.json({ projectId: found.project.id, userId: parsed.data.userId, allowed: parsed.data.allowed });
  });

  app.post("/api/v1/projects/:id/ownership", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "ownership:transfer")) return problem(c, 403, "Your role cannot transfer ownership");
    const parsed = TransferOwnership.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid owner", parsed.error.issues[0]?.message);
    if (parsed.data.userId === c.get("user").id) return problem(c, 409, "You already own this workspace");
    const [target] = await db.select().from(workspaceMembers).where(and(
      eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, parsed.data.userId),
    )).limit(1);
    if (!target) return problem(c, 404, "Member not found");
    const [access] = await db.select().from(projectAccess).where(and(
      eq(projectAccess.projectId, found.project.id), eq(projectAccess.userId, target.userId),
    )).limit(1);
    if (!access) return problem(c, 409, "The new owner must have access to this project");
    await db.transaction(async (tx) => {
      const [oldOwner] = await tx.select().from(workspaceMembers).where(and(
        eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, c.get("user").id),
      )).limit(1);
      await tx.update(workspaceMembers).set({ role: "editor", version: (oldOwner?.version ?? 1) + 1 }).where(and(
        eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, c.get("user").id),
      ));
      await tx.update(workspaceMembers).set({ role: "owner", version: target.version + 1 }).where(and(
        eq(workspaceMembers.workspaceId, found.project.workspaceId), eq(workspaceMembers.userId, target.userId),
      ));
      await tx.update(workspaces).set({ ownerId: target.userId }).where(eq(workspaces.id, found.project.workspaceId));
      await tx.insert(auditLog).values({
        id: uuidv7(), workspaceId: found.project.workspaceId, projectId: found.project.id,
        actorId: c.get("user").id, action: "ownership.transferred", target: target.userId,
        before: { userId: c.get("user").id }, after: { userId: target.userId },
      });
    });
    return c.json({ ownerId: target.userId });
  });

  app.get("/api/v1/projects/:id/audit", async (c) => {
    const found = await findProject(c, c.req.param("id"));
    if (!found || !can(found.role, "audit:read")) return problem(c, 404, "Project not found");
    const limitRaw = Number(c.req.query("limit") ?? "30");
    const limit = Number.isInteger(limitRaw) && limitRaw >= 1 && limitRaw <= 100 ? limitRaw : 30;
    const rows = await db.select({ entry: auditLog, person: user })
      .from(auditLog)
      .innerJoin(user, eq(user.id, auditLog.actorId))
      .where(and(eq(auditLog.workspaceId, found.project.workspaceId), eq(auditLog.projectId, found.project.id)))
      .orderBy(desc(auditLog.createdAt))
      .limit(limit);
    return c.json(rows.map((row) => ({
      id: row.entry.id,
      projectId: row.entry.projectId,
      workspaceId: row.entry.workspaceId,
      actorId: row.entry.actorId,
      actorName: row.person.name,
      action: row.entry.action,
      target: row.entry.target,
      before: row.entry.before,
      after: row.entry.after,
      createdAt: row.entry.createdAt.toISOString(),
    })));
  });
}
