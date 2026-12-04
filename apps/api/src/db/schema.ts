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
  version: integer("version").notNull().default(1),
  createdAt: ts("created_at"),
}, (t) => [primaryKey({ columns: [t.workspaceId, t.userId] }), index("workspace_members_user_idx").on(t.userId)]);

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** Projects are archived, never deleted: history and evidence stay. */
  status: text("status", { enum: ["active", "archived"] }).notNull().default("active"),
  useSprints: boolean("use_sprints").notNull().default(false),
  useStoryPoints: boolean("use_story_points").notNull().default(false),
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

// ----- Step 5: project-level execution -----
export const taskExecution = pgTable("task_execution", {
  taskId: text("task_id").primaryKey().references(() => tasks.id, { onDelete: "cascade" }),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["backlog", "planned", "in_progress", "review", "done"] }).notNull().default("backlog"),
  version: integer("version").notNull().default(1),
  updatedAt: ts("updated_at"),
}, (t) => [index("task_execution_project_idx").on(t.projectId)]);

export const taskExecutionEvents = pgTable("task_execution_events", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id),
  fromStatus: text("from_status", { enum: ["backlog", "planned", "in_progress", "review", "done"] }),
  toStatus: text("to_status", { enum: ["backlog", "planned", "in_progress", "review", "done"] }).notNull(),
  storyPoints: integer("story_points"),
  occurredAt: ts("occurred_at"),
}, (t) => [index("task_execution_events_sprint_idx").on(t.projectId, t.occurredAt)]);

export const subtasks = pgTable("subtasks", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  completed: boolean("completed").notNull().default(false),
  estimatedMinutes: integer("estimated_minutes"),
  assigneeId: text("assignee_id"),
  sort: integer("sort").notNull().default(0),
  version: integer("version").notNull().default(1),
  createdAt: ts("created_at"),
}, (t) => [index("subtasks_task_idx").on(t.taskId)]);

export const pomodoroSessions = pgTable("pomodoro_sessions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  subtaskId: text("subtask_id").references(() => subtasks.id, { onDelete: "set null" }),
  userId: text("user_id").notNull().references(() => user.id),
  state: text("state", { enum: ["running", "paused", "completed", "cancelled"] }).notNull().default("running"),
  phase: text("phase", { enum: ["work", "break"] }).notNull().default("work"),
  durationSeconds: integer("duration_seconds").notNull().default(1500),
  elapsedSeconds: integer("elapsed_seconds").notNull().default(0),
  startedAt: ts("started_at"),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  finishKey: text("finish_key"),
  idempotencyKey: text("idempotency_key").notNull(),
  version: integer("version").notNull().default(1),
  createdAt: ts("created_at"),
}, (t) => [
  index("pomodoro_project_user_idx").on(t.projectId, t.userId),
  unique("pomodoro_start_key_uq").on(t.userId, t.idempotencyKey),
]);

export const evidence = pgTable("evidence", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["manual", "pomodoro", "docs", "wakatime", "canvas"] }).notNull(),
  text: text("text").notNull(),
  occurredAt: ts("occurred_at"),
  undoable: boolean("undoable").notNull().default(true),
  createdBy: text("created_by").notNull().references(() => user.id),
  createdAt: ts("created_at"),
}, (t) => [index("evidence_task_idx").on(t.taskId), index("evidence_project_idx").on(t.projectId)]);

export const activity = pgTable("activity", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["plan", "evidence", "integration", "members", "pomodoro"] }).notNull(),
  source: text("source").notNull(),
  title: text("title").notNull(),
  detail: text("detail"),
  occurredAt: ts("occurred_at"),
}, (t) => [index("activity_project_idx").on(t.projectId)]);

export const activityReads = pgTable("activity_reads", {
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  lastReadAt: ts("last_read_at"),
}, (t) => [primaryKey({ columns: [t.projectId, t.userId] })]);

// ----- Step 6: invitations, project access and audit -----
export const invites = pgTable("invites", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role", { enum: ["editor", "viewer"] }).notNull(),
  status: text("status", { enum: ["pending", "accepted", "cancelled", "expired"] }).notNull().default("pending"),
  invitedBy: text("invited_by").notNull().references(() => user.id),
  expiresAt: ts("expires_at"),
  version: integer("version").notNull().default(1),
  createdAt: ts("created_at"),
}, (t) => [index("invites_workspace_idx").on(t.workspaceId), index("invites_email_idx").on(t.email)]);

export const projectAccess = pgTable("project_access", {
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  version: integer("version").notNull().default(1),
  createdAt: ts("created_at"),
}, (t) => [primaryKey({ columns: [t.projectId, t.userId] }), index("project_access_user_idx").on(t.userId)]);

export const auditLog = pgTable("audit_log", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => user.id),
  action: text("action").notNull(),
  target: text("target").notNull(),
  before: jsonb("before").$type<Record<string, unknown> | null>(),
  after: jsonb("after").$type<Record<string, unknown> | null>(),
  createdAt: ts("created_at"),
}, (t) => [index("audit_workspace_idx").on(t.workspaceId), index("audit_project_idx").on(t.projectId)]);

// ----- Step 7: external service connections -----
export const integrationConnections = pgTable("integration_connections", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  provider: text("provider", { enum: ["canvas", "google-docs", "wakatime"] }).notNull(),
  status: text("status", { enum: ["connected", "disconnected", "needs_reauthorization", "error"] }).notNull().default("connected"),
  scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  tokenExpiresAt: timestamp("token_expires_at", { withTimezone: true }),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
  lastError: text("last_error"),
  version: integer("version").notNull().default(1),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
}, (t) => [
  unique("integration_connections_owner_provider_uq").on(t.projectId, t.ownerId, t.provider),
  index("integration_connections_project_idx").on(t.projectId),
]);

export const integrationOAuthStates = pgTable("integration_oauth_states", {
  state: text("state").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  provider: text("provider", { enum: ["canvas"] }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: ts("created_at"),
}, (t) => [index("integration_oauth_states_expiry_idx").on(t.expiresAt)]);

export const integrationObjects = pgTable("integration_objects", {
  id: text("id").primaryKey(),
  connectionId: text("connection_id").notNull().references(() => integrationConnections.id, { onDelete: "cascade" }),
  externalId: text("external_id").notNull(),
  kind: text("kind", { enum: ["canvas_assignment", "canvas_quiz", "google_document", "wakatime_project"] }).notNull(),
  taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
  sourceSnapshot: jsonb("source_snapshot").$type<Record<string, unknown>>().notNull(),
  pendingSnapshot: jsonb("pending_snapshot").$type<Record<string, unknown> | null>(),
  contentHash: text("content_hash").notNull(),
  status: text("status", { enum: ["active", "missing", "needs_review"] }).notNull().default("active"),
  lastSeenAt: ts("last_seen_at"),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
}, (t) => [
  unique("integration_objects_external_uq").on(t.connectionId, t.externalId),
  index("integration_objects_task_idx").on(t.taskId),
]);

export const integrationMappings = pgTable("integration_mappings", {
  id: text("id").primaryKey(),
  integrationObjectId: text("integration_object_id").notNull().references(() => integrationObjects.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  createdBy: text("created_by").notNull().references(() => user.id),
  createdAt: ts("created_at"),
}, (t) => [
  unique("integration_mappings_object_uq").on(t.integrationObjectId),
  index("integration_mappings_task_idx").on(t.taskId),
]);

export const integrationSyncRuns = pgTable("integration_sync_runs", {
  id: text("id").primaryKey(),
  connectionId: text("connection_id").notNull().references(() => integrationConnections.id, { onDelete: "cascade" }),
  idempotencyKey: text("idempotency_key"),
  status: text("status", { enum: ["running", "completed", "failed"] }).notNull().default("running"),
  objectsSeen: integer("objects_seen").notNull().default(0),
  objectsCreated: integer("objects_created").notNull().default(0),
  objectsUpdated: integer("objects_updated").notNull().default(0),
  objectsMissing: integer("objects_missing").notNull().default(0),
  error: text("error"),
  startedAt: ts("started_at"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (t) => [
  unique("integration_sync_runs_idempotency_uq").on(t.connectionId, t.idempotencyKey),
  index("integration_sync_runs_connection_idx").on(t.connectionId, t.startedAt),
]);

export const aiPreferences = pgTable("ai_preferences", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  permissions: jsonb("permissions").$type<Record<string, boolean>>().notNull().default({}),
  provider: text("provider", { enum: ["local-ollama", "openai-compatible", "gemini"] }).notNull().default("local-ollama"),
  localModel: text("local_model").notNull().default("gemma4:e2b"),
  keepChatText: boolean("keep_chat_text").notNull().default(false),
  dailyLimit: integer("daily_limit").notNull().default(20),
  version: integer("version").notNull().default(1),
  updatedAt: ts("updated_at"),
});

export const aiDailyUsage = pgTable("ai_daily_usage", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  day: text("day").notNull(),
  used: integer("used").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

export const aiSuggestions = pgTable("ai_suggestions", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  requesterId: text("requester_id").notNull().references(() => user.id),
  kind: text("kind", { enum: ["estimate", "prioritize", "explain_conflict", "draft_branch"] }).notNull(),
  taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
  provider: text("provider", { enum: ["local-ollama", "openai-compatible", "gemini"] }).notNull(),
  decision: text("decision", { enum: ["open", "accepted", "modified", "rejected", "failed"] }).notNull().default("open"),
  scopes: jsonb("scopes").$type<string[]>().notNull().default([]),
  output: jsonb("output").$type<Record<string, unknown> | null>(),
  chatText: text("chat_text"),
  resultBranchId: text("result_branch_id").references(() => branches.id, { onDelete: "set null" }),
  promptHash: text("prompt_hash").notNull(),
  createdAt: ts("created_at"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
}, (t) => [index("ai_suggestions_requester_day_idx").on(t.requesterId, t.createdAt)]);

export const sprints = pgTable("sprints", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  goal: text("goal").notNull().default(""),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  status: text("status", { enum: ["planned", "active", "completed"] }).notNull().default("planned"),
  retrospective: text("retrospective").notNull().default(""),
  version: integer("version").notNull().default(1),
  createdBy: text("created_by").notNull().references(() => user.id),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
}, (t) => [index("sprints_project_dates_idx").on(t.projectId, t.startsAt)]);

export const sprintTasks = pgTable("sprint_tasks", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  sprintId: text("sprint_id").notNull().references(() => sprints.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  addedBy: text("added_by").notNull().references(() => user.id),
  addedAt: ts("added_at"),
  removedAt: timestamp("removed_at", { withTimezone: true }),
  storyPointsAtScope: integer("story_points_at_scope"),
}, (t) => [
  index("sprint_tasks_scope_idx").on(t.sprintId, t.addedAt),
  index("sprint_tasks_project_task_idx").on(t.projectId, t.taskId, t.removedAt),
]);

export const userStories = pgTable("user_stories", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  createdBy: text("created_by").notNull().references(() => user.id),
  createdAt: ts("created_at"),
  updatedAt: ts("updated_at"),
}, (t) => [index("user_stories_project_idx").on(t.projectId)]);

export const storyTasks = pgTable("story_tasks", {
  storyId: text("story_id").notNull().references(() => userStories.id, { onDelete: "cascade" }),
  taskId: text("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
  createdAt: ts("created_at"),
}, (t) => [primaryKey({ columns: [t.storyId, t.taskId] }), index("story_tasks_task_idx").on(t.taskId)]);
