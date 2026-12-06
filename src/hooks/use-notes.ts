"use client";

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

export interface Note {
  id: string;
  title: string;
  content: string;
  projectId: string | null;
  taskId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function notesOptions(params: { projectId?: string; taskId?: string; general?: boolean } = {}) {
  const search = new URLSearchParams(Object.entries(params).map(([key, value]) => [key, String(value)])).toString();
  return queryOptions({ queryKey: ["notes", params], queryFn: () => apiRequest<{ notes: Note[] }>(`/api/notes${search ? `?${search}` : ""}`) });
}

export function useNotes(params: { projectId?: string; taskId?: string; general?: boolean } = {}) {
  return useQuery(notesOptions(params));
}

export function useCreateNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; content?: string; projectId?: string | null; taskId?: string | null }) => apiRequest<{ note: Note }>("/api/notes", { method: "POST", body: JSON.stringify({ ...input, idempotencyKey: crypto.randomUUID() }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["notes"] }),
    onError: (error) => toast.error(error.message),
  });
}

export function useUpdateNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string; title?: string; content?: string }) => apiRequest<{ note: Note }>(`/api/notes/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: (_data, variables) => {
      client.invalidateQueries({ queryKey: ["notes"] });
      client.invalidateQueries({ queryKey: ["note", variables.id] });
    },
    onError: (error) => toast.error(error.message),
  });
}

export function useDeleteNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<{ deleted: boolean }>(`/api/notes/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["notes"] }),
    onError: (error) => toast.error(error.message),
  });
}
