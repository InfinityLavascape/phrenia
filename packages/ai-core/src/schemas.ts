import { z } from "zod";
import { CommitInput } from "@phrenia/shared";

export const EstimateOutput = z.object({
  minutesLow: z.number().int().positive(),
  minutesHigh: z.number().int().positive(),
  steps: z.array(z.object({ title: z.string().min(1), minutes: z.number().int().positive() })).min(1),
  assumptions: z.array(z.string()),
  confidence: z.enum(["low", "medium", "high"]),
  /** True only when personal history was actually provided. Never pretend otherwise. */
  usedHistory: z.boolean(),
});
export type EstimateOutput = z.infer<typeof EstimateOutput>;

export const PriorityOutput = z.object({
  priority: z.enum(["p1", "p2", "p3"]),
  reason: z.string().min(1).max(500),
});
export type PriorityOutput = z.infer<typeof PriorityOutput>;

export const ConflictExplanationOutput = z.object({
  explanation: z.string().min(1).max(1200),
  considerations: z.array(z.string().min(1).max(240)).max(5),
});
export type ConflictExplanationOutput = z.infer<typeof ConflictExplanationOutput>;

export const DraftBranchOutput = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(300),
  message: z.string().trim().max(200),
  changes: CommitInput.shape.changes,
});
export type DraftBranchOutput = z.infer<typeof DraftBranchOutput>;
