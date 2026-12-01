import { and, eq } from "drizzle-orm";
import type { Role } from "@phrenia/shared";
import type { Db } from "./db";
import { projectAccess, projects, workspaceMembers } from "./db/schema";

/** Loads a project only if the user belongs to its workspace. Others get nothing, so ids reveal nothing. */
export async function loadProject(db: Db, userId: string, projectId: string) {
  const rows = await db
    .select({ project: projects, role: workspaceMembers.role })
    .from(projects)
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, projects.workspaceId), eq(workspaceMembers.userId, userId)))
    .innerJoin(projectAccess, and(eq(projectAccess.projectId, projects.id), eq(projectAccess.userId, userId)))
    .where(eq(projects.id, projectId))
    .limit(1);
  const row = rows[0];
  return row ? { project: row.project, role: row.role as Role } : undefined;
}
