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
});
export type CreateProject = z.infer<typeof CreateProject>;

export const UpdateProject = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    status: ProjectStatus.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");
export type UpdateProject = z.infer<typeof UpdateProject>;

export const ProjectDto = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  description: z.string(),
  status: ProjectStatus,
  role: Role,
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ProjectDto = z.infer<typeof ProjectDto>;

export const MeDto = z.object({ user: z.object({ id: z.string(), name: z.string(), email: z.string() }) });
export type MeDto = z.infer<typeof MeDto>;

export const ConfigDto = z.object({ googleEnabled: z.boolean() });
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
