import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  BranchDto, CommitDto, CommitResultDto, ConfigDto, MeDto, PlanDto, ProjectDto, TaskDto,
  MergePreviewDto, MergeResultDto, SubtaskDto, PomodoroSessionDto, EvidenceDto, ActivityPageDto,
  TaskExecutionDto,
  MemberDto, InviteDto, ProjectAccessDto, AuditLogDto,
  type CommitInput, type CreateBranch, type CreateProject, type MergeInput, type UpdateProject,
} from "@phrenia/shared";
import { ApiError, api } from "./api";

export const useConfig = () => useQuery({ queryKey: ["config"], queryFn: () => api("/api/v1/config", ConfigDto), staleTime: Infinity });

export const useMe = () =>
  useQuery({
    queryKey: ["me"],
    retry: false,
    queryFn: async () => {
      try { return await api("/api/v1/me", MeDto); }
      catch (e) { if (e instanceof ApiError && e.status === 401) return null; throw e; }
    },
  });

export const useProjects = (enabled: boolean) =>
  useQuery({ queryKey: ["projects"], enabled, queryFn: () => api("/api/v1/projects", z.array(ProjectDto)) });

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProject) => api("/api/v1/projects", ProjectDto, { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useUpdateProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { patch: UpdateProject; version: number }) => api(`/api/v1/projects/${id}`, ProjectDto, { method: "PATCH", json: v.patch, ifMatch: v.version }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export const useBranches = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["branches", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/branches`, z.array(BranchDto)),
  });

export const usePlan = (projectId: string | undefined, branchId: string | undefined) =>
  useQuery({
    queryKey: ["plan", projectId, branchId],
    enabled: !!projectId && !!branchId,
    queryFn: () => api(`/api/v1/projects/${projectId}/branches/${branchId}/plan`, PlanDto),
  });

export const useHistory = (projectId: string | undefined, branchId: string | undefined) =>
  useQuery({
    queryKey: ["history", projectId, branchId],
    enabled: !!projectId && !!branchId,
    queryFn: () => api(`/api/v1/projects/${projectId}/branches/${branchId}/commits?limit=30`, z.array(CommitDto)),
  });

export const useTasks = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["tasks", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/tasks`, z.array(TaskDto)),
  });

export function useCreateBranch(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBranch) => api(`/api/v1/projects/${projectId}/branches`, BranchDto, { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["branches", projectId] }),
  });
}

export function useCommitBranch(projectId: string, branchId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CommitInput) => api(
      `/api/v1/projects/${projectId}/branches/${branchId}/commits`,
      CommitResultDto,
      { method: "POST", json: input },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["plan", projectId, branchId] });
      qc.invalidateQueries({ queryKey: ["branches", projectId] });
      qc.invalidateQueries({ queryKey: ["history", projectId, branchId] });
    },
  });
}

export const useMergePreview = (projectId: string | undefined, sourceId: string | undefined, targetId: string | undefined) =>
  useQuery({
    queryKey: ["merge-preview", projectId, sourceId, targetId],
    enabled: !!projectId && !!sourceId && !!targetId,
    queryFn: () => api(
      `/api/v1/projects/${projectId}/branches/${sourceId}/compare?target=${targetId}`,
      MergePreviewDto,
    ),
  });

export function useMergeBranch(projectId: string, sourceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: MergeInput) => api(
      `/api/v1/projects/${projectId}/branches/${sourceId}/merge`,
      MergeResultDto,
      { method: "POST", json: input },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["branches", projectId] });
      qc.invalidateQueries({ queryKey: ["plan", projectId] });
      qc.invalidateQueries({ queryKey: ["history", projectId] });
    },
  });
}

const ExecutionTaskDto = z.object({
  task: TaskDto,
  status: z.enum(["backlog", "planned", "in_progress", "review", "done"]),
  version: z.number().int(),
  updatedAt: z.string(),
});
export type ExecutionTask = z.infer<typeof ExecutionTaskDto>;

export const useExecutionTasks = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["execution", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/execution/tasks`, z.array(ExecutionTaskDto)),
  });

export const useSubtasks = (projectId: string | undefined, taskId: string | undefined) =>
  useQuery({
    queryKey: ["subtasks", projectId, taskId],
    enabled: !!projectId && !!taskId,
    queryFn: () => api(`/api/v1/projects/${projectId}/tasks/${taskId}/subtasks`, z.array(SubtaskDto)),
  });

export const useEvidence = (projectId: string | undefined, taskId: string | undefined) =>
  useQuery({
    queryKey: ["evidence", projectId, taskId],
    enabled: !!projectId && !!taskId,
    queryFn: () => api(`/api/v1/projects/${projectId}/tasks/${taskId}/evidence`, z.array(EvidenceDto)),
  });

export const usePomodoro = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["pomodoro", projectId],
    enabled: !!projectId,
    refetchInterval: 1000,
    queryFn: () => api(`/api/v1/projects/${projectId}/pomodoros/current`, z.nullable(PomodoroSessionDto)),
  });

export const useActivity = (projectId: string | undefined, cursor?: string) =>
  useQuery({
    queryKey: ["activity", projectId, cursor],
    enabled: !!projectId,
    queryFn: () => api(
      `/api/v1/projects/${projectId}/activity${cursor ? `?cursor=${encodeURIComponent(cursor)}&limit=30` : "?limit=30"}`,
      ActivityPageDto,
    ),
  });

export const useMembers = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["members", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/members`, z.array(MemberDto)),
  });

export const useInvites = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["invites", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/invites`, z.array(InviteDto)),
  });

export const useProjectAccess = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["project-access", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/access`, z.array(ProjectAccessDto)),
  });

export const useAudit = (projectId: string | undefined) =>
  useQuery({
    queryKey: ["audit", projectId],
    enabled: !!projectId,
    queryFn: () => api(`/api/v1/projects/${projectId}/audit?limit=30`, z.array(AuditLogDto)),
  });
