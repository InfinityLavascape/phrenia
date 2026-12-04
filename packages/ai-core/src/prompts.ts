import { ConflictExplanationOutput, DraftBranchOutput, EstimateOutput, PriorityOutput } from "./schemas";
import type { GenerateRequest } from "./types";

export function buildEstimateRequest(input: Record<string, unknown>): GenerateRequest<EstimateOutput> {
  return {
    task: "estimate",
    schema: EstimateOutput,
    input,
    system: [
      "You estimate how long a student task takes in hours of focused work, not calendar time.",
      "Break it into steps. List your assumptions. Say confidence is low when you have no personal history.",
      "Set usedHistory to true only if the input contains pomodoroHistory.",
      "Return JSON with: minutesLow, minutesHigh, steps[{title, minutes}], assumptions[], confidence, usedHistory.",
    ].join(" "),
  };
}

export function buildPriorityRequest(input: Record<string, unknown>): GenerateRequest<PriorityOutput> {
  return {
    task: "prioritize",
    schema: PriorityOutput,
    input,
    system: "Suggest p1, p2, or p3 using only the supplied task details. Do not change any task. Explain briefly and return JSON with priority and reason.",
  };
}

export function buildConflictExplanationRequest(input: Record<string, unknown>): GenerateRequest<ConflictExplanationOutput> {
  return {
    task: "explain_conflict",
    schema: ConflictExplanationOutput,
    input,
    system: "Explain the supplied, already-computed planning conflict in plain language. Do not choose a resolution or change data. Return JSON with explanation and up to five considerations.",
  };
}

export function buildDraftBranchRequest(input: Record<string, unknown>): GenerateRequest<DraftBranchOutput> {
  return {
    task: "draft_branch",
    schema: DraftBranchOutput,
    input,
    system: "Propose a branch name, short description, commit message, and plan changes based only on the supplied data. Every change must reference an existing task or be an add_task operation. Never claim the plan is saved. Return JSON matching the provided schema.",
  };
}
