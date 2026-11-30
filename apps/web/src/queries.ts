import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import {
  BranchDto, CommitDto, CommitResultDto, ConfigDto, MeDto, PlanDto, ProjectDto, TaskDto,
  MergePreviewDto, MergeResultDto,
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
