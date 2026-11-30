export type FieldValue = string | number | boolean | null | string[];
export type TaskPlan = Record<string, FieldValue>;
/** A plan maps task id to that task's plan fields. A missing id means "not in this plan". */
export type Plan = Record<string, TaskPlan>;

export type Conflict =
  | { kind: "field"; taskId: string; field: string; base: FieldValue | undefined; ours: FieldValue | undefined; theirs: FieldValue | undefined }
  | { kind: "edit_delete"; taskId: string; deletedBy: "ours" | "theirs"; base: TaskPlan; edited: TaskPlan };

/** One change made on the incoming (theirs) side, and whether it went in or needs a decision. */
export interface IncomingChange {
  taskId: string;
  kind: "added" | "removed" | "changed";
  field?: string;
  status: "applied" | "conflict";
}

export interface MergeResult {
  /** Everything that merged cleanly. Conflicting fields are left out until resolved. */
  merged: Plan;
  conflicts: Conflict[];
  incoming: IncomingChange[];
}

export type Resolution = "ours" | "theirs" | "keep" | "delete" | { custom: FieldValue };
/** Keys: `${taskId}:${field}` for field conflicts, `${taskId}` for edit/delete conflicts. */
export type Resolutions = Record<string, Resolution>;

export interface PlanChange {
  taskId: string;
  change: "added" | "removed" | "changed";
  fields?: string[];
}
