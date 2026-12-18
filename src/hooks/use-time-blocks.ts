"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";

const blocksChanged = () => window.dispatchEvent(new Event("daymark:blocks-changed"));

export interface TimeBlock {
  id: string;
  taskId: string | null;
  title: string;
  startAt: string;
  endAt: string;
  status: "planned" | "completed" | "cancelled";
  projectColor?: string | null;
  createdAt: string;
  updatedAt: string;
}

export function useTimeBlocks(start: string, end: string, taskId?: string) {
  const params = new URLSearchParams({ start, end });
  if (taskId) params.set("taskId", taskId);
  return useQuery({
    queryKey: ["time-blocks", start, end, taskId],
    queryFn: () => apiRequest<{ timeBlocks: TimeBlock[] }>(`/api/time-blocks?${params}`),
    enabled: Boolean(start && end),
  });
}

export function useCreateTimeBlock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Omit<TimeBlock, "id" | "status" | "createdAt" | "updatedAt"> & { idempotencyKey?: string }) => apiRequest<{ timeBlock: TimeBlock }>("/api/time-blocks", {
      method: "POST",
      body: JSON.stringify({ ...input, idempotencyKey: input.idempotencyKey ?? crypto.randomUUID() }),
    }),
    onSuccess: () => { blocksChanged(); return client.invalidateQueries({ queryKey: ["time-blocks"] }); },
    onError: (error) => toast.error(error.message),
  });
}

export function useUpdateTimeBlock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...patch }: { id: string } & Partial<Pick<TimeBlock, "taskId" | "title" | "startAt" | "endAt" | "status">>) => apiRequest<{ timeBlock: TimeBlock }>(`/api/time-blocks/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
    onMutate: async ({ id, ...patch }) => {
      await client.cancelQueries({ queryKey: ["time-blocks"] });
      const previous = client.getQueriesData<{ timeBlocks: TimeBlock[] }>({ queryKey: ["time-blocks"] });
      client.setQueriesData<{ timeBlocks: TimeBlock[] }>({ queryKey: ["time-blocks"] }, (data) => data && ({ timeBlocks: data.timeBlocks.map((block) => block.id === id ? { ...block, ...patch } : block) }));
      return { previous };
    },
    onError: (error, _variables, context) => {
      context?.previous.forEach(([key, value]) => client.setQueryData(key, value));
      toast.error(error.message);
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["time-blocks"] }),
  });
}

export function useDeleteTimeBlock() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<{ deleted: boolean }>(`/api/time-blocks/${id}`, { method: "DELETE" }),
    onSuccess: () => { blocksChanged(); return client.invalidateQueries({ queryKey: ["time-blocks"] }); },
    onError: (error) => toast.error(error.message),
  });
}
