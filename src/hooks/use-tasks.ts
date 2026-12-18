"use client";

import { infiniteQueryOptions, queryOptions, type QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";
import type { Recurrence } from "@/lib/recurrence";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  projectId: string | null;
  parentId: string | null;
  status: "inbox" | "next" | "in_progress" | "waiting" | "done" | "cancelled";
  priority: "none" | "low" | "medium" | "high" | "urgent";
  hardDeadline: string | null;
  softDeadline: string | null;
  estimatedMinutes: number | null;
  recurrence: Recurrence | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tagIds?: string[];
  /** Open descendants at any depth; only present on list responses. */
  openSubtaskCount?: number;
}

// "tasks-infinite" (All tasks page) is not matched by the ["tasks"] prefix, so refresh both.
export function invalidateTaskLists(client: QueryClient, deletedId?: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ["tasks"] }),
    client.invalidateQueries({ queryKey: ["tasks-infinite"] }),
    // Expanded subtask lists refresh too; a just-deleted task's own tree would only 404.
    client.invalidateQueries({ queryKey: ["task-tree"], predicate: (query) => query.queryKey[1] !== deletedId }),
  ]);
}

interface TaskListResponse { items: Task[]; nextCursor: string | null }
export interface TaskCreateInput { title: string; projectId?: string | null; parentId?: string | null; priority?: Task["priority"]; hardDeadline?: string | null; softDeadline?: string | null; estimatedMinutes?: number | null; recurrence?: Recurrence | null; idempotencyKey?: string }

export function taskListOptions(params: Record<string, string | undefined> = {}) {
  const search = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
  return queryOptions({
    queryKey: ["tasks", params],
    queryFn: () => apiRequest<TaskListResponse>(`/api/tasks${search ? `?${search}` : ""}`),
  });
}

export function useTasks(params: Record<string, string | undefined> = {}) {
  return useQuery(taskListOptions(params));
}

export function infiniteTaskListOptions(params: Record<string, string | undefined> = {}) {
  return infiniteQueryOptions({
    queryKey: ["tasks-infinite", params],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => {
      const values = { ...params, limit: "50", ...(pageParam ? { cursor: pageParam } : {}) };
      const search = new URLSearchParams(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1]))).toString();
      return apiRequest<TaskListResponse>(`/api/tasks?${search}`);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function useInfiniteTasks(params: Record<string, string | undefined> = {}) {
  return useInfiniteQuery(infiniteTaskListOptions(params));
}

export function useTask(id: string | null) {
  return useQuery({
    queryKey: ["task", id],
    queryFn: () => apiRequest<{ task: Task; counts: { subtasks: number; openSubtasks: number; timeBlocks: number; notes: number } }>(`/api/tasks/${id}`),
    enabled: Boolean(id),
  });
}

export function useTaskTree(id: string, enabled = true) {
  return useQuery({
    queryKey: ["task-tree", id],
    queryFn: () => apiRequest<{ descendants: Task[] }>(`/api/tasks/${id}/tree`),
    enabled,
  });
}

export function useCreateTask() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: TaskCreateInput) => apiRequest<{ task: Task }>("/api/tasks", {
      method: "POST",
      body: JSON.stringify({ ...input, idempotencyKey: input.idempotencyKey ?? crypto.randomUUID() }),
    }),
    onSuccess: () => invalidateTaskLists(client),
    onError: (error) => toast.error(error.message),
  });
}

export function useUpdateTask() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string } & Partial<Task> & { moveSubtasksWithProject?: boolean }) => apiRequest<{ task: Task }>(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onMutate: async ({ id, ...patch }) => {
      await client.cancelQueries({ queryKey: ["tasks"] });
      const previous = client.getQueriesData<TaskListResponse>({ queryKey: ["tasks"] });
      client.setQueriesData<TaskListResponse>({ queryKey: ["tasks"] }, (value) => value && ({ ...value, items: value.items.map((task) => task.id === id ? { ...task, ...patch } : task) }));
      client.setQueryData<{ task: Task }>(["task", id], (value) => value && { ...value, task: { ...value.task, ...patch } }); // keep counts
      const previousTrees = client.getQueriesData<{ descendants: Task[] }>({ queryKey: ["task-tree"] });
      client.setQueriesData<{ descendants: Task[] }>({ queryKey: ["task-tree"] }, (value) => value && ({ ...value, descendants: value.descendants.map((task) => task.id === id ? { ...task, ...patch } : task) }));
      return { previous: [...previous, ...previousTrees] as [readonly unknown[], unknown][] };
    },
    onError: (error, _variables, context) => {
      context?.previous.forEach(([key, value]) => client.setQueryData(key, value));
      toast.error(error.message);
    },
    onSettled: (_data, _error, variables) => {
      invalidateTaskLists(client);
      client.invalidateQueries({ queryKey: ["task", variables.id] });
    },
  });
}

export function useCompleteTask() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, completeSubtasks }: { id: string; completeSubtasks: boolean }) => apiRequest<{ completed: boolean }>(`/api/tasks/${id}/complete`, { method: "POST", body: JSON.stringify({ completeSubtasks }) }),
    onError: (error) => toast.error(error.message),
    onSettled: (_data, _error, { id }) => {
      invalidateTaskLists(client);
      client.invalidateQueries({ queryKey: ["task", id] });
      client.invalidateQueries({ queryKey: ["task-tree", id] });
    },
  });
}

export function useDeleteTask() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<{ deleted: boolean }>(`/api/tasks/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => Promise.all([
      invalidateTaskLists(client, id),
      // Parents' subtask counts change; skip the deleted task itself, which would 404.
      client.invalidateQueries({ queryKey: ["task"], predicate: (query) => query.queryKey[1] !== id }),
    ]),
    onError: (error) => toast.error(error.message),
  });
}
