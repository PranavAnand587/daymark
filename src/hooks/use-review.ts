"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { invalidateTaskLists } from "@/hooks/use-tasks";
import { apiRequest } from "@/lib/api-client";
import type { ApplicationStatus } from "@/lib/blocks";
import type { WeekSummary } from "@/lib/week";

const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

// Week view
interface Week { week: WeekSummary; gotInTheWay: string; waiting: { id: string; company: string; role: string; appliedDate: string }[] }
export function useWeek(start: string) {
  return useQuery({ queryKey: ["week", start], queryFn: () => apiRequest<Week>(`/api/week?start=${start}`), enabled: Boolean(start) });
}
export function useSaveWeekNote() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { weekStart: string; gotInTheWay: string }) => apiRequest("/api/week", { method: "PUT", body: JSON.stringify(input) }),
    onSuccess: (_data, { weekStart, gotInTheWay }) => client.setQueryData<Week>(["week", weekStart], (week) => week && { ...week, gotInTheWay }),
    onError: (error) => toast.error(error.message),
  });
}

// Parking lot
interface Parking { count: number; open: boolean; items: { id: string; text: string; savedAt: string }[] }
export function useParking() {
  return useQuery({ queryKey: ["parking"], queryFn: () => apiRequest<Parking>("/api/parking") });
}
export function usePark() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { text: string; idempotencyKey: string }) => apiRequest<{ id: string }>("/api/parking", post(input)),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["parking"] }); },
    onError: (error) => toast.error(error.message),
  });
}
export function useReviewParked() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "delete" | "keep" | "task" }) => apiRequest(`/api/parking/${id}`, action === "delete" ? { method: "DELETE" } : { method: "PATCH", body: JSON.stringify({ action }) }),
    onSuccess: (_data, { action }) => Promise.all([client.invalidateQueries({ queryKey: ["parking"] }), action === "task" && invalidateTaskLists(client)]),
    onError: (error) => toast.error(error.message),
  });
}

// Job applications
export interface Application {
  id: string;
  company: string;
  role: string;
  link: string | null;
  status: ApplicationStatus;
  appliedDate: string | null;
  nextAction: string;
  nextActionDate: string | null;
  contact: string;
  notes: string;
}
export function useApplications() {
  return useQuery({ queryKey: ["applications"], queryFn: () => apiRequest<{ applications: Application[] }>("/api/applications") });
}
export function useSaveApplication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, idempotencyKey, ...fields }: Omit<Application, "id"> & { id?: string; idempotencyKey: string }) => id
      ? apiRequest(`/api/applications/${id}`, { method: "PATCH", body: JSON.stringify(fields) })
      : apiRequest("/api/applications", post({ ...fields, idempotencyKey })),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ["applications"] }), client.invalidateQueries({ queryKey: ["week"] })]),
    onError: (error) => toast.error(error.message),
  });
}
export function useDeleteApplication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/api/applications/${id}`, { method: "DELETE" }),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ["applications"] }), client.invalidateQueries({ queryKey: ["week"] })]),
    onError: (error) => toast.error(error.message),
  });
}

// LeetCode
export interface Attempt { id: string; problem: string; link: string | null; pattern: string | null; solvedAlone: boolean; date: string; redoOn: string | null }
export function useAttempts() {
  return useQuery({ queryKey: ["leetcode"], queryFn: () => apiRequest<{ attempts: Attempt[] }>("/api/leetcode") });
}
export function useAddAttempt() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { problem: string; pattern: string; solvedAlone: boolean; idempotencyKey: string }) => apiRequest("/api/leetcode", post(input)),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ["leetcode"] }), client.invalidateQueries({ queryKey: ["week"] })]),
    onError: (error) => toast.error(error.message),
  });
}
export function useDeleteAttempt() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest(`/api/leetcode/${id}`, { method: "DELETE" }),
    onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: ["leetcode"] }), client.invalidateQueries({ queryKey: ["week"] })]),
    onError: (error) => toast.error(error.message),
  });
}
