import { z } from "zod";

export const Role = z.enum(["owner", "editor", "viewer"]);
export type Role = z.infer<typeof Role>;

export const TaskStatus = z.enum(["backlog", "planned", "in_progress", "review", "done"]);
export type TaskStatus = z.infer<typeof TaskStatus>;

/** Plan fields live in versioned plan data (per branch). Status and evidence do not. */
export const PlanFields = z.object({
  deadline: z.string().nullable().default(null), // ISO date or date-time
  isDateOnly: z.boolean().default(true),
  windowStart: z.string().nullable().default(null),
  windowEnd: z.string().nullable().default(null),
  plannedMinutes: z.number().int().nonnegative().nullable().default(null),
  storyPoints: z.number().int().nullable().default(null),
  priority: z.enum(["p1", "p2", "p3"]).nullable().default(null),
  priorityLocked: z.boolean().default(false),
  assigneeId: z.string().nullable().default(null),
  dependsOn: z.array(z.string()).default([]),
  inPlan: z.boolean().default(true),
});
export type PlanFields = z.infer<typeof PlanFields>;

/** What the user lets AI see. AI is OFF by default and every field is off until turned on. */
export const AiPermissions = z.object({
  enabled: z.boolean().default(false),
  taskText: z.boolean().default(false),
  deadlinesAndEstimates: z.boolean().default(false),
  subtasksAndProgress: z.boolean().default(false),
  pomodoroHistory: z.boolean().default(false),
  canvasGrades: z.boolean().default(false),
  calendarBusy: z.boolean().default(false),
});
export type AiPermissions = z.infer<typeof AiPermissions>;
export const defaultAiPermissions = (): AiPermissions => AiPermissions.parse({});

export const AiProviderKind = z.enum(["local-ollama", "openai-compatible", "gemini"]);
export type AiProviderKind = z.infer<typeof AiProviderKind>;

export const UpdateAiPreferences = z.object({
  permissions: AiPermissions,
  provider: AiProviderKind,
  localModel: z.string().trim().min(1).max(120),
  keepChatText: z.boolean(),
}).strict();
export type UpdateAiPreferences = z.infer<typeof UpdateAiPreferences>;

export const AiPreferencesDto = UpdateAiPreferences.extend({
  version: z.number().int(),
  dailyLimit: z.number().int().positive(),
  usedToday: z.number().int().nonnegative(),
});
export type AiPreferencesDto = z.infer<typeof AiPreferencesDto>;

export const AiSuggestionDto = z.object({
  id: z.string(),
  projectId: z.string(),
  requesterId: z.string(),
  kind: z.enum(["estimate", "prioritize", "explain_conflict", "draft_branch"]),
  taskId: z.string().nullable(),
  provider: AiProviderKind,
  decision: z.enum(["open", "accepted", "modified", "rejected", "failed"]),
  scopes: z.array(z.string()),
  output: z.record(z.string(), z.unknown()).nullable(),
  chatText: z.string().nullable(),
  resultBranchId: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});
export type AiSuggestionDto = z.infer<typeof AiSuggestionDto>;
export const AiPrepareInput = z.object({
  kind: z.enum(["estimate", "prioritize", "explain_conflict", "draft_branch"]),
  taskId: z.string().optional(),
  sourceBranchId: z.string().optional(),
  targetBranchId: z.string().optional(),
  message: z.string().trim().max(1000).optional(),
}).strict();
export type AiPrepareInput = z.infer<typeof AiPrepareInput>;
export const AiPreparedDto = z.object({
  suggestion: AiSuggestionDto,
  system: z.string(),
  input: z.record(z.string(), z.unknown()),
});
export type AiPreparedDto = z.infer<typeof AiPreparedDto>;
export const RecordAiDecision = z.object({
  decision: z.enum(["accepted", "modified", "rejected"]),
  output: z.record(z.string(), z.unknown()).optional(),
});
export type RecordAiDecision = z.infer<typeof RecordAiDecision>;

export const SprintStatus = z.enum(["planned", "active", "completed"]);
export type SprintStatus = z.infer<typeof SprintStatus>;
export const SprintDto = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
  goal: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: SprintStatus,
  retrospective: z.string(),
  version: z.number().int(),
  taskCount: z.number().int(),
  storyPoints: z.number().int(),
  createdAt: z.string(),
});
export type SprintDto = z.infer<typeof SprintDto>;
export const CreateSprint = z.object({
  name: z.string().trim().min(1).max(60),
  goal: z.string().trim().max(500).default(""),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
}).refine((value) => Date.parse(value.endsAt) >= Date.parse(value.startsAt), {
  message: "Sprint end must be on or after its start",
  path: ["endsAt"],
});
export type CreateSprint = z.infer<typeof CreateSprint>;
export const UpdateSprint = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  goal: z.string().trim().max(500).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  status: SprintStatus.optional(),
  retrospective: z.string().max(4000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Nothing to update");
export type UpdateSprint = z.infer<typeof UpdateSprint>;
export const SprintTaskChange = z.object({
  taskId: z.string(),
  action: z.enum(["add", "remove"]),
  storyPointsAtScope: z.number().int().min(0).max(100).nullable().optional(),
});
export type SprintTaskChange = z.infer<typeof SprintTaskChange>;
export const SprintScopeInput = z.object({ changes: z.array(SprintTaskChange).min(1).max(100) });
export type SprintScopeInput = z.infer<typeof SprintScopeInput>;
export const UpdateRetrospective = z.object({ retrospective: z.string().max(4000) });
export type UpdateRetrospective = z.infer<typeof UpdateRetrospective>;

export const UserStoryDto = z.object({
  id: z.string(),
  projectId: z.string(),
  title: z.string(),
  description: z.string(),
  taskIds: z.array(z.string()),
  createdAt: z.string(),
});
export type UserStoryDto = z.infer<typeof UserStoryDto>;
export const CreateUserStory = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(""),
  taskIds: z.array(z.string()).max(50).default([]),
});
export type CreateUserStory = z.infer<typeof CreateUserStory>;
export const CreateBacklogTask = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).default(""),
});
export type CreateBacklogTask = z.infer<typeof CreateBacklogTask>;

/** Navigation tabs, in the order used by the mockup. */
export const NAV_TABS = [
  "timeline", "kanban", "backlog", "sprints", "pomodoro",
  "activity", "integrations", "members", "settings",
] as const;
export type NavTab = (typeof NAV_TABS)[number];

// ---------- Step 1: accounts, projects ----------
export const ProjectStatus = z.enum(["active", "archived"]);
export type ProjectStatus = z.infer<typeof ProjectStatus>;

export const SignUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name").max(80),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters").max(128),
});
export type SignUpInput = z.infer<typeof SignUpInput>;

export const CreateProject = z.object({
  name: z.string().trim().min(1, "Give the project a name").max(80, "Use 80 characters or fewer"),
  description: z.string().trim().max(500, "Use 500 characters or fewer").default(""),
  useSprints: z.boolean().default(false),
  useStoryPoints: z.boolean().default(false),
});
export type CreateProject = z.infer<typeof CreateProject>;

export const UpdateProject = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    status: ProjectStatus.optional(),
    useSprints: z.boolean().optional(),
    useStoryPoints: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateProject = z.infer<typeof UpdateProject>;

export const ProjectDto = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  description: z.string(),
  status: ProjectStatus,
  useSprints: z.boolean(),
  useStoryPoints: z.boolean(),
  role: Role,
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProjectDto = z.infer<typeof ProjectDto>;

export const MeDto = z.object({ user: z.object({ id: z.string(), name: z.string(), email: z.string() }) });
export type MeDto = z.infer<typeof MeDto>;

export const ConfigDto = z.object({ googleEnabled: z.boolean(), geminiEnabled: z.boolean() });
export type ConfigDto = z.infer<typeof ConfigDto>;

export const ProblemDto = z.object({ title: z.string(), status: z.number(), detail: z.string().optional() });
export type ProblemDto = z.infer<typeof ProblemDto>;

// ---------- Step 3: tasks, plan fields, commits, branches ----------
const isoDay = /^\d{4}-\d{2}-\d{2}$/;
const dateValue = z.string().refine((s) => isoDay.test(s) ? !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) : !Number.isNaN(Date.parse(s)), "Use a date like 2026-12-14");
const nullable = <T extends z.ZodType>(t: T) => t.nullable();

/** Fields a person can set on a task inside a plan. null clears a field. Being in the plan is not a field. */
export const PlanFieldsInput = z.object({
  deadline: nullable(dateValue),
  isDateOnly: nullable(z.boolean()),
  windowStart: nullable(dateValue),
  windowEnd: nullable(dateValue),
  plannedMinutes: nullable(z.number().int().min(0).max(100_000)),
  storyPoints: nullable(z.number().int().min(0).max(100)),
  priority: nullable(z.enum(["p1", "p2", "p3"])),
  priorityLocked: nullable(z.boolean()),
  assigneeId: nullable(z.string().max(64)),
  dependsOn: nullable(z.array(z.string().max(64)).max(50)),
}).partial().strict();
export type PlanFieldsInput = z.infer<typeof PlanFieldsInput>;

export const FieldValueDto = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
export const StoredFields = z.record(z.string(), FieldValueDto);
export type StoredFields = z.infer<typeof StoredFields>;

const taskTitle = z.string().trim().min(1, "Give the task a title").max(120, "Use 120 characters or fewer");

export const ChangeOp = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add_task"), title: taskTitle, description: z.string().trim().max(2000).optional(), fields: PlanFieldsInput.optional() }),
  z.object({ op: z.literal("add_to_plan"), taskId: z.string(), fields: PlanFieldsInput.optional() }),
  z.object({ op: z.literal("set_fields"), taskId: z.string(), fields: PlanFieldsInput }),
  z.object({ op: z.literal("remove_from_plan"), taskId: z.string() }),
]);
export type ChangeOp = z.infer<typeof ChangeOp>;

export const CommitInput = z.object({
  /** The head the client was looking at. If the branch moved, the save is refused so nothing is lost. */
  baseCommitId: z.string(),
  message: z.string().trim().max(200).optional(),
  changes: z.array(ChangeOp).min(1).max(50),
});
export type CommitInput = z.infer<typeof CommitInput>;

export const CreateBranch = z.object({
  name: z.string().trim().min(1, "Give the branch a name").max(60, "Use 60 characters or fewer"),
  description: z.string().trim().max(300).default(""),
  /** Start from this commit. Omit to start from main's latest. */
  fromCommitId: z.string().optional(),
});
export type CreateBranch = z.infer<typeof CreateBranch>;

export const UpdateBranch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(300).optional(),
}).refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const BranchDto = z.object({
  id: z.string(), projectId: z.string(), name: z.string(), description: z.string(),
  status: z.enum(["active", "merged", "abandoned"]), isMain: z.boolean(),
  baseCommitId: z.string(), headCommitId: z.string(), headShort: z.string(), commitCount: z.number().int(),
  createdBy: z.string(), createdAt: z.string(),
});
export type BranchDto = z.infer<typeof BranchDto>;

export const TaskDto = z.object({ id: z.string(), title: z.string(), description: z.string(), source: z.enum(["manual", "canvas"]), createdAt: z.string() });
export type TaskDto = z.infer<typeof TaskDto>;

export const BacklogTaskDto = z.object({
  task: TaskDto,
  fields: StoredFields,
  status: TaskStatus,
  storyIds: z.array(z.string()),
  activeSprintId: z.string().nullable(),
});
export type BacklogTaskDto = z.infer<typeof BacklogTaskDto>;
export const CanvasReviewDto = z.object({
  objectId: z.string(),
  version: z.string(),
  taskId: z.string(),
  taskTitle: z.string(),
  previousTitle: z.string(),
  incomingTitle: z.string(),
  currentDeadline: z.string().nullable(),
  previousDeadline: z.string().nullable(),
  incomingDeadline: z.string().nullable(),
});
export type CanvasReviewDto = z.infer<typeof CanvasReviewDto>;
export const BacklogDto = z.object({
  tasks: z.array(BacklogTaskDto),
  stories: z.array(UserStoryDto),
  sprints: z.array(SprintDto),
  canvasReviews: z.array(CanvasReviewDto),
});
export type BacklogDto = z.infer<typeof BacklogDto>;
export const CanvasReviewDecisionInput = z.object({
  decision: z.enum(["keep_mine", "use_canvas"]),
}).strict();
export type CanvasReviewDecisionInput = z.infer<typeof CanvasReviewDecisionInput>;
export const SprintDetailDto = z.object({
  sprint: SprintDto,
  tasks: z.array(z.object({
    task: TaskDto,
    fields: StoredFields,
    status: TaskStatus,
    storyPointsAtScope: z.number().int().nullable(),
    addedAt: z.string(),
    removedAt: z.string().nullable(),
  })),
  scopeChanges: z.array(z.object({
    action: z.enum(["add", "remove"]),
    taskId: z.string(),
    title: z.string(),
    occurredAt: z.string(),
  })),
  burndown: z.array(z.object({
    date: z.string(),
    tasksRemaining: z.number().int(),
    storyPointsRemaining: z.number().int(),
    tasksScope: z.number().int(),
    storyPointsScope: z.number().int(),
  })),
});
export type SprintDetailDto = z.infer<typeof SprintDetailDto>;

export const PlanTaskDto = z.object({ task: TaskDto, fields: StoredFields });
export type PlanTaskDto = z.infer<typeof PlanTaskDto>;

export const PlanDto = z.object({ branch: BranchDto, tasks: z.array(PlanTaskDto) });
export type PlanDto = z.infer<typeof PlanDto>;

export const CommitChangeDto = z.object({ taskId: z.string(), change: z.enum(["added", "removed", "changed"]), fields: z.array(z.string()).optional() });
export const CommitDto = z.object({
  id: z.string(), parentIds: z.array(z.string()), authorId: z.string(), authorName: z.string(),
  message: z.string(), createdAt: z.string(), changes: z.array(CommitChangeDto),
});
export type CommitDto = z.infer<typeof CommitDto>;
export const CommitResultDto = z.object({ commit: CommitDto, plan: PlanDto });
export type CommitResultDto = z.infer<typeof CommitResultDto>;

// ---------- Step 4: compare and merge ----------
export const MergeConflictDto = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("field"),
    taskId: z.string(),
    field: z.string(),
    base: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
    ours: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
    theirs: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
  }),
  z.object({
    kind: z.literal("edit_delete"),
    taskId: z.string(),
    deletedBy: z.enum(["ours", "theirs"]),
    base: StoredFields,
    edited: StoredFields,
  }),
]);
export type MergeConflictDto = z.infer<typeof MergeConflictDto>;

export const MergeIncomingDto = z.object({
  taskId: z.string(),
  kind: z.enum(["added", "removed", "changed"]),
  field: z.string().optional(),
  status: z.enum(["applied", "conflict"]),
});
export type MergeIncomingDto = z.infer<typeof MergeIncomingDto>;

export const SchedulingWarningDto = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("overlap"), taskIds: z.tuple([z.string(), z.string()]), assigneeId: z.string() }),
  z.object({ kind: z.literal("after_deadline"), taskIds: z.tuple([z.string()]) }),
  z.object({ kind: z.literal("before_dependency"), taskIds: z.tuple([z.string(), z.string()]) }),
  z.object({ kind: z.literal("busy"), taskIds: z.tuple([z.string()]), assigneeId: z.string(), interval: z.object({ start: z.string(), end: z.string() }) }),
  z.object({ kind: z.literal("outside_sprint"), taskIds: z.tuple([z.string()]) }),
]);
export type SchedulingWarningDto = z.infer<typeof SchedulingWarningDto>;

export const MergePreviewDto = z.object({
  source: BranchDto,
  target: BranchDto,
  baseCommitId: z.string().nullable(),
  ambiguousBase: z.boolean(),
  fastForward: z.boolean(),
  conflicts: z.array(MergeConflictDto),
  incoming: z.array(MergeIncomingDto),
  mergedTaskIds: z.array(z.string()),
  warnings: z.array(SchedulingWarningDto),
});
export type MergePreviewDto = z.infer<typeof MergePreviewDto>;

export const MergeResolutionValue = z.union([
  z.enum(["ours", "theirs", "keep", "delete"]),
  z.object({ custom: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]) }),
]);
export type MergeResolutionValue = z.infer<typeof MergeResolutionValue>;

export const MergeInput = z.object({
  targetBranchId: z.string(),
  baseCommitId: z.string(),
  message: z.string().trim().max(200).optional(),
  resolutions: z.record(z.string(), MergeResolutionValue).default({}),
});
export type MergeInput = z.infer<typeof MergeInput>;

export const MergeResultDto = z.object({ commit: CommitDto, plan: PlanDto, source: BranchDto });
export type MergeResultDto = z.infer<typeof MergeResultDto>;

// ---------- Step 5: execution ----------
export const TaskExecutionDto = z.object({
  taskId: z.string(),
  status: TaskStatus,
  version: z.number().int(),
  updatedAt: z.string(),
});
export type TaskExecutionDto = z.infer<typeof TaskExecutionDto>;
export const UpdateTaskStatus = z.object({ status: TaskStatus });
export type UpdateTaskStatus = z.infer<typeof UpdateTaskStatus>;

export const SubtaskDto = z.object({
  id: z.string(),
  taskId: z.string(),
  title: z.string(),
  completed: z.boolean(),
  estimatedMinutes: z.number().int().nullable(),
  assigneeId: z.string().nullable(),
  sort: z.number().int(),
  version: z.number().int(),
  createdAt: z.string(),
});
export type SubtaskDto = z.infer<typeof SubtaskDto>;
export const CreateSubtask = z.object({
  title: z.string().trim().min(1).max(120),
  estimatedMinutes: z.number().int().min(0).max(10_000).nullable().optional(),
});
export type CreateSubtask = z.infer<typeof CreateSubtask>;
export const UpdateSubtask = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  completed: z.boolean().optional(),
  estimatedMinutes: z.number().int().min(0).max(10_000).nullable().optional(),
}).refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateSubtask = z.infer<typeof UpdateSubtask>;

export const PomodoroSessionDto = z.object({
  id: z.string(),
  projectId: z.string(),
  taskId: z.string(),
  subtaskId: z.string().nullable(),
  state: z.enum(["running", "paused", "completed", "cancelled"]),
  phase: z.enum(["work", "break"]),
  durationSeconds: z.number().int(),
  elapsedSeconds: z.number().int(),
  remainingSeconds: z.number().int(),
  startedAt: z.string(),
  pausedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  version: z.number().int(),
  createdAt: z.string(),
});
export type PomodoroSessionDto = z.infer<typeof PomodoroSessionDto>;
export const StartPomodoro = z.object({
  taskId: z.string(),
  subtaskId: z.string().nullable().optional(),
  phase: z.enum(["work", "break"]).default("work"),
  durationSeconds: z.number().int().min(60).max(7_200).default(1500),
});
export type StartPomodoro = z.infer<typeof StartPomodoro>;
export const PomodoroAction = z.object({
  note: z.string().trim().max(500).optional(),
  version: z.number().int().optional(),
});
export type PomodoroAction = z.infer<typeof PomodoroAction>;

export const EvidenceDto = z.object({
  id: z.string(),
  taskId: z.string(),
  kind: z.enum(["manual", "pomodoro", "docs", "wakatime", "canvas"]),
  text: z.string(),
  occurredAt: z.string(),
  undoable: z.boolean(),
  createdBy: z.string(),
  createdAt: z.string(),
});
export type EvidenceDto = z.infer<typeof EvidenceDto>;
export const AddEvidence = z.object({ text: z.string().trim().min(1).max(2_000) });
export type AddEvidence = z.infer<typeof AddEvidence>;

export const ActivityDto = z.object({
  id: z.string(),
  projectId: z.string(),
  kind: z.enum(["plan", "evidence", "integration", "members", "pomodoro"]),
  source: z.string(),
  title: z.string(),
  detail: z.string().nullable(),
  unread: z.boolean(),
  occurredAt: z.string(),
});
export type ActivityDto = z.infer<typeof ActivityDto>;
export const ActivityPageDto = z.object({
  items: z.array(ActivityDto),
  nextCursor: z.string().nullable(),
});

// ---------- Step 7: integrations ----------
export const IntegrationProvider = z.enum(["canvas", "google-docs", "wakatime"]);
export type IntegrationProvider = z.infer<typeof IntegrationProvider>;
export const IntegrationStatus = z.enum(["connected", "disconnected", "needs_reauthorization", "error"]);
export type IntegrationStatus = z.infer<typeof IntegrationStatus>;
export const IntegrationConnectionDto = z.object({
  provider: IntegrationProvider,
  status: IntegrationStatus,
  configured: z.boolean(),
  lastSyncAt: z.string().nullable(),
  lastError: z.string().nullable(),
  version: z.number().int().nullable(),
  settings: z.record(z.string(), z.unknown()),
});
export type IntegrationConnectionDto = z.infer<typeof IntegrationConnectionDto>;
export const IntegrationSyncRunDto = z.object({
  id: z.string(),
  provider: IntegrationProvider,
  status: z.enum(["running", "completed", "failed"]),
  objectsSeen: z.number().int(),
  objectsCreated: z.number().int(),
  objectsUpdated: z.number().int(),
  missing: z.number().int(),
  error: z.string().nullable(),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type IntegrationSyncRunDto = z.infer<typeof IntegrationSyncRunDto>;
export const IntegrationEvidenceDto = z.object({
  id: z.string(),
  taskId: z.string(),
  taskTitle: z.string(),
  kind: z.enum(["docs", "wakatime"]),
  text: z.string(),
  occurredAt: z.string(),
  undoable: z.boolean(),
  createdAt: z.string(),
});
export type IntegrationEvidenceDto = z.infer<typeof IntegrationEvidenceDto>;
export const CanvasCourseDto = z.object({
  id: z.number().int(),
  name: z.string(),
  workflowState: z.string().nullable(),
});
export type CanvasCourseDto = z.infer<typeof CanvasCourseDto>;
export const CanvasSettingsInput = z.object({
  selectedCourseIds: z.array(z.number().int().positive()).max(100),
  deadlineRule: z.enum(["ask", "keep_mine", "use_canvas"]),
});
export type CanvasSettingsInput = z.infer<typeof CanvasSettingsInput>;

// ---------- Step 6: collaboration ----------
export const MemberDto = z.object({
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: Role,
  version: z.number().int(),
  createdAt: z.string(),
});
export type MemberDto = z.infer<typeof MemberDto>;

export const UpdateMemberRole = z.object({ role: z.enum(["editor", "viewer"]) });
export type UpdateMemberRole = z.infer<typeof UpdateMemberRole>;

export const CreateInvite = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254),
  role: z.enum(["editor", "viewer"]).default("editor"),
});
export type CreateInvite = z.infer<typeof CreateInvite>;

export const InviteDto = z.object({
  id: z.string(),
  workspaceId: z.string(),
  email: z.string(),
  role: z.enum(["editor", "viewer"]),
  status: z.enum(["pending", "accepted", "cancelled", "expired"]),
  expiresAt: z.string(),
  version: z.number().int(),
  createdAt: z.string(),
});
export type InviteDto = z.infer<typeof InviteDto>;

export const TransferOwnership = z.object({ userId: z.string() });
export type TransferOwnership = z.infer<typeof TransferOwnership>;

export const ProjectAccessDto = z.object({
  projectId: z.string(),
  userId: z.string(),
  name: z.string(),
  email: z.string(),
  role: Role,
  version: z.number().int(),
  allowed: z.boolean().optional(),
});
export type ProjectAccessDto = z.infer<typeof ProjectAccessDto>;

export const UpdateProjectAccess = z.object({
  userId: z.string(),
  allowed: z.boolean(),
  version: z.number().int().optional(),
});
export type UpdateProjectAccess = z.infer<typeof UpdateProjectAccess>;

export const AuditLogDto = z.object({
  id: z.string(),
  projectId: z.string().nullable(),
  workspaceId: z.string(),
  actorId: z.string(),
  actorName: z.string(),
  action: z.string(),
  target: z.string(),
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string(),
});
export type AuditLogDto = z.infer<typeof AuditLogDto>;
