import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique } from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

// ----- Better Auth tables (names and columns are what the library expects) -----
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (t) => [index("session_user_idx").on(t.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
}, (t) => [index("account_user_idx").on(t.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
});

// ----- Phrenia tables -----
export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: text("owner_id").notNull().references(() => user.id),
  createdAt: ts("created_at"),
});

export const workspaceMembers = pgTable("workspace_members", {
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["owner", "editor", "viewer"] }).notNull(),
  createdAt: ts("created_at"),
}, (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index("workspace_members_user_idx").on(t.userId)]);

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** Projects are archived, never deleted: history and evidence stay. */
  status: text("status", { enum: ["active", "archived"] }).notNull().default("active"),
  createdBy: text("created_by").notNull().references(() => user.id),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
  /** Optimistic concurrency: every update must name the version it was based on. */
  version: integer("version").notNull().default(1),
}, (t) => [index("projects_workspace_idx").on(t.workspaceId)]);

// ----- Step 3: tasks, versioned plans, commits, branches -----
export const tasks = pgTable("tasks", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  /** Identity only. Title and description are not versioned. */
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  source: text("source", { enum: ["manual", "canvas"] }).notNull().default("manual"),
  createdBy: text("created_by").notNull().references(() => user.id),
  createdAt: ts("created_at"),
}, (t) => [index("tasks_project_idx").on(t.projectId)]);

/** Immutable. Identical field sets are stored once per task (same hash). */
export const taskPlanVersions = pgTable("task_plan_versions", {
  id: text("id").primaryKey(),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  fields: jsonb("fields").$type<Record<string, unknown>>().notNull(),
  contentHash: text("content_hash").notNull(),
  createdAt: ts("created_at"),
}, (t) => [unique("task_plan_versions_hash_uq").on(t.taskId, t.contentHash)]);

/** Immutable. `plan` maps task id to a plan version id, like a git tree. */
export const commits = pgTable("commits", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  parentIds: jsonb("parent_ids").$type<string[]>().notNull().default([]),
  authorId: text("author_id").notNull().references(() => user.id),
  message: text("message").notNull(),
  plan: jsonb("plan").$type<Record<string, string>>().notNull(),
  changes: jsonb("changes").$type<{ taskId: string; change: "added" | "removed" | "changed"; fields?: string[] }[]>().notNull().default([]),
  createdAt: ts("created_at"),
}, (t) => [index("commits_project_idx").on(t.projectId)]);

export const branches = pgTable("branches", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  createdBy: text("created_by").notNull().references(() => user.id),
  baseCommitId: text("base_commit_id").notNull().references(() => commits.id),
  /** Moves only by compare-and-swap inside a transaction. */
  headCommitId: text("head_commit_id").notNull().references(() => commits.id),
  status: text("status", { enum: ["active", "merged", "abandoned"] }).notNull().default("active"),
  isMain: boolean("is_main").notNull().default(false),
  createdAt: ts("created_at"),
}, (t) => [unique("branches_project_name_uq").on(t.projectId, t.name), index("branches_project_idx").on(t.projectId)]);
