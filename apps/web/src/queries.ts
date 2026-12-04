import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  AiPreparedDto, AiSuggestionDto, BranchDto, CommitDto, CommitResultDto, ConfigDto, MeDto, PlanDto, ProjectDto, TaskDto,
  MergePreviewDto, MergeResultDto, SubtaskDto, PomodoroSessionDto, EvidenceDto, ActivityPageDto,
  TaskExecutionDto,
  MemberDto, InviteDto, ProjectAccessDto, AuditLogDto, AiPreferencesDto, BacklogDto, SprintDetailDto,
  type AiPrepareInput, type CommitInput, type CreateBranch,
  type CreateProject, type CreateSprint, type CreateUserStory, type MergeInput, type RecordAiDecision,
  type SprintScopeInput, type UpdateAiPreferences, type UpdateProject, type UpdateRetrospective, type UpdateSprint,
} from "@phrenia/shared";
import { ApiError, api } from "./api";

export const useConfig = () => useQuery({ queryKey: ["config"], queryFn: () => api("/api/v1/config", ConfigDto), staleTime: Infinity });

export const useAiPreferences = () => useQuery({
  queryKey: ["ai-preferences"],
  queryFn: () => api("/api/v1/ai/preferences", AiPreferencesDto),
});

export function useUpdateAiPreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { patch: UpdateAiPreferences; version: number }) =>
      api("/api/v1/ai/preferences", AiPreferencesDto, { method: "PUT", json: input.patch, ifMatch: input.version }),
    onSuccess: (value) => qc.setQueryData(["ai-preferences"], value),
  });
}

export const useAiSuggestions = (projectId: string | undefined) => useQuery({
  queryKey: ["ai-suggestions", projectId],
  enabled: !!projectId,
  queryFn: () => api(`/api/v1/projects/${projectId}/ai/suggestions`, z.array(AiSuggestionDto)),
});

export function usePrepareAiSuggestion(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AiPrepareInput) =>
      api(`/api/v1/projects/${projectId}/ai/suggestions`, z.union([AiSuggestionDto, AiPreparedDto]), { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-suggestions", projectId] }),
  });
}

export function useSaveAiOutput(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ suggestionId, output }: { suggestionId: string; output: Record<string, unknown> }) => api(
      `/api/v1/projects/${projectId}/ai/suggestions/${suggestionId}/output`, AiSuggestionDto, { method: "POST", json: output },
    ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-suggestions", projectId] }),
  });
}

export function useDecideAiSuggestion(projectId: string, suggestionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordAiDecision) => api(
      `/api/v1/projects/${projectId}/ai/suggestions/${suggestionId}/decision`, AiSuggestionDto, { method: "POST", json: input },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ai-suggestions", projectId] });
      qc.invalidateQueries({ queryKey: ["branches", projectId] });
      qc.invalidateQueries({ queryKey: ["execution", projectId] });
      qc.invalidateQueries({ queryKey: ["backlog", projectId] });
    },
  });
}

export const useBacklog = (projectId: string | undefined) => useQuery({
  queryKey: ["backlog", projectId],
  enabled: !!projectId,
  queryFn: () => api(`/api/v1/projects/${projectId}/backlog`, BacklogDto),
});

export function useResolveCanvasReview(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { objectId: string; version: string; decision: "keep_mine" | "use_canvas" }) => api(
      `/api/v1/projects/${projectId}/integrations/canvas/objects/${input.objectId}/review`,
      z.object({ resolved: z.literal(true) }),
      { method: "POST", json: { decision: input.decision }, ifMatch: input.version },
    ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backlog", projectId] }),
  });
}

export function useCreateBacklogTask(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; description?: string }) => api(
      `/api/v1/projects/${projectId}/backlog/tasks`, BacklogDto.shape.tasks.element, { method: "POST", json: input },
    ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backlog", projectId] }),
  });
}

export function usePlanBacklogTask(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => api(
      `/api/v1/projects/${projectId}/backlog/tasks/${taskId}/plan`, z.object({ taskId: z.string(), commitId: z.string() }), { method: "POST", json: {} },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backlog", projectId] });
      qc.invalidateQueries({ queryKey: ["branches", projectId] });
      qc.invalidateQueries({ queryKey: ["execution", projectId] });
    },
  });
}

export function useCreateSprint(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSprint) => api(`/api/v1/projects/${projectId}/sprints`, BacklogDto.shape.sprints.element, { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backlog", projectId] }),
  });
}

export const useSprintDetail = (projectId: string | undefined, sprintId: string | undefined) => useQuery({
  queryKey: ["sprint-detail", projectId, sprintId],
  enabled: !!projectId && !!sprintId,
  queryFn: () => api(`/api/v1/projects/${projectId}/sprints/${sprintId}`, SprintDetailDto),
});

export function useChangeSprintScope(projectId: string, sprintId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { patch: SprintScopeInput; version: number }) => api(
      `/api/v1/projects/${projectId}/sprints/${sprintId}/scope`, BacklogDto.shape.sprints.element,
      { method: "POST", json: input.patch, ifMatch: input.version },
    ),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["backlog", projectId] }),
        qc.invalidateQueries({ queryKey: ["sprint-detail", projectId, sprintId] }),
      ]);
    },
  });
}

export function useUpdateSprint(projectId: string, sprintId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { patch: UpdateSprint; version: number }) => api(
      `/api/v1/projects/${projectId}/sprints/${sprintId}`, BacklogDto.shape.sprints.element,
      { method: "PATCH", json: input.patch, ifMatch: input.version },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backlog", projectId] });
      qc.invalidateQueries({ queryKey: ["sprint-detail", projectId, sprintId] });
    },
  });
}

export function useSaveRetrospective(projectId: string, sprintId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { patch: UpdateRetrospective; version: number }) => api(
      `/api/v1/projects/${projectId}/sprints/${sprintId}/retrospective`, BacklogDto.shape.sprints.element,
      { method: "PATCH", json: input.patch, ifMatch: input.version },
    ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["backlog", projectId] });
      qc.invalidateQueries({ queryKey: ["sprint-detail", projectId, sprintId] });
    },
  });
}

export function useCreateStory(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserStory) => api(`/api/v1/projects/${projectId}/user-stories`, BacklogDto.shape.stories.element, { method: "POST", json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["backlog", projectId] }),
  });
}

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
