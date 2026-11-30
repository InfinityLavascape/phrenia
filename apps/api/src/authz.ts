import type { Role } from "@phrenia/shared";

export type Action =
  | "project:read" | "project:create" | "project:update" | "project:archive"
  | "plan:read" | "plan:edit" | "branch:create" | "branch:update" | "merge:apply";

const ALLOWED: Record<Action, readonly Role[]> = {
  "project:read": ["owner", "editor", "viewer"],
  "project:create": ["owner"],
  "project:update": ["owner", "editor"],
  "project:archive": ["owner"],
  "plan:read": ["owner", "editor", "viewer"],
  "plan:edit": ["owner", "editor"],
  "branch:create": ["owner", "editor"],
  "branch:update": ["owner", "editor"],
  "merge:apply": ["owner", "editor"],
};

/** The one place that decides who may do what. Routes never compare roles themselves. */
export function can(role: Role | null | undefined, action: Action): boolean {
  return !!role && ALLOWED[action].includes(role);
}
