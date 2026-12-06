"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

export interface Project {
  id: string;
  name: string;
  description: string | null;
  color: string;
  status: "active" | "on_hold" | "completed" | "archived";
  startDate: string | null;
  targetDate: string | null;
  nextHardDeadline?: string | null;
  progress: { done: number; total: number; open: number; percent: number };
}

export function useProjects() {
  return useQuery({ queryKey: ["projects"], queryFn: () => apiRequest<{ projects: Project[] }>("/api/projects") });
}

export function useProject(id: string) {
  return useQuery({ queryKey: ["project", id], queryFn: () => apiRequest<{ project: Project; progress: Project["progress"]; upcomingDeadlines: { id: string; title: string; hardDeadline: string | null; softDeadline: string | null }[]; completed: { id: string; title: string; completedAt: string | null }[] }>(`/api/projects/${id}`) });
}

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => apiRequest<{ project: Project }>("/api/projects", { method: "POST", body: JSON.stringify({ name }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["projects"] }),
    onError: (error) => toast.error(error.message),
  });
}

export function useUpdateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string } & Partial<Pick<Project, "name" | "description" | "color" | "status" | "startDate" | "targetDate">>) => apiRequest<{ project: Project }>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: (_data, variables) => {
      client.invalidateQueries({ queryKey: ["projects"] });
      client.invalidateQueries({ queryKey: ["project", variables.id] });
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useDeleteProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<{ deleted: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      // Tasks lose their project and project notes are gone, so refresh everything that lists them.
      for (const key of ["projects", "tasks", "tasks-infinite", "notes", "time-blocks"]) client.invalidateQueries({ queryKey: [key] });
    },
    onError: (error) => toast.error(error.message),
  });
}
