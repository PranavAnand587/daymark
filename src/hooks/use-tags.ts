"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

export interface Tag { id: string; name: string; color: string }

export function useTags() {
  return useQuery({ queryKey: ["tags"], queryFn: () => apiRequest<{ tags: Tag[] }>("/api/tags") });
}

export function useCreateTag() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ name, color }: { name: string; color: string }) => apiRequest<{ tag: Tag }>("/api/tags", { method: "POST", body: JSON.stringify({ name, color }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["tags"] }),
    onError: (error) => toast.error(error.message),
  });
}

export function useDeleteTag() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<{ deleted: boolean }>(`/api/tags/${id}`, { method: "DELETE" }),
    onSuccess: () => { for (const key of ["tags", "tasks", "tasks-infinite", "task"]) client.invalidateQueries({ queryKey: [key] }); },
    onError: (error) => toast.error(error.message),
  });
}
