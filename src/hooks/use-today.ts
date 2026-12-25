"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";
import { dayOf, elapsedSeconds, type BlockStatus, type BlockType } from "@/lib/blocks";

export interface DayBlock {
  id: string;
  date: string;
  type: BlockType;
  label: string;
  plannedMinutes: number;
  nextAction: string;
  taskId: string | null;
  taskTitle: string | null;
  redoLink: string | null;
  status: BlockStatus;
  startedAt: string | null;
  runningSince: string | null;
  accumulatedSeconds: number;
  actualMinutes: number | null;
  notifiedAt: string | null;
  proof: string | null;
  skipReason: string | null;
  badDay: boolean;
}
interface TodayResponse {
  date: string;
  now: string;
  dayOff: boolean;
  badDay: boolean;
  blocks: DayBlock[];
  leftover: DayBlock | null;
  deadlines: { id: string; title: string; date: string }[];
}
/** clockOffset: server time minus this device's, so a phone with a wrong clock still shows the right timer. */
export type Today = TodayResponse & { clockOffset: number };

export const TODAY_CACHE = "daymark-today";
const key = ["today"];

function receive(response: TodayResponse): Today {
  return { ...response, clockOffset: Date.parse(response.now) - Date.now() };
}

function tick(milliseconds: number) {
  return (callback: () => void) => { const timer = setInterval(callback, milliseconds); return () => clearInterval(timer); };
}
const everySecond = tick(1000);
const everyMinute = tick(60_000);
const never = () => () => {};

/** Seconds since 1970 by the server's clock, ticking while `running`. */
export function useServerNow(clockOffset: number, running: boolean) {
  return useSyncExternalStore(running ? everySecond : never, () => Math.floor((Date.now() + clockOffset) / 1000), () => 0) * 1000;
}
export const useWorked = (block: DayBlock, clockOffset: number) => elapsedSeconds(block, useServerNow(clockOffset, block.status === "running"));

export function useDay() {
  return useSyncExternalStore(everyMinute, () => dayOf(new Date()), () => "");
}

export function useToday() {
  const client = useQueryClient();
  const day = useDay();
  const query = useQuery({ queryKey: key, queryFn: async () => receive(await apiRequest<TodayResponse>("/api/today")), staleTime: 0 });
  const loadedDay = query.data?.date;
  useEffect(() => { if (loadedDay && day && loadedDay !== day) void client.invalidateQueries({ queryKey: key }); }, [client, day, loadedDay]);
  // Saved on every change, not just on load, so a refresh never flashes the state from before it.
  useEffect(() => {
    if (!query.data) return;
    try { localStorage.setItem(TODAY_CACHE, JSON.stringify(query.data)); } catch { /* storage full or blocked: only the offline copy is lost */ }
  }, [query.data]);
  // The copy from the last visit shows at once, and is all there is when the network drops.
  const saved = useSyncExternalStore(never, () => localStorage.getItem(TODAY_CACHE), () => null);
  const cached = useMemo(() => {
    try { return saved ? JSON.parse(saved) as Today : null; } catch { return null; }
  }, [saved]);
  return { ...query, data: query.data ?? (cached?.date === day ? cached : undefined) };
}

type BlockAction =
  | { action: "start" } | { action: "pause" } | { action: "restore" } | { action: "skip"; reason: string }
  | { action: "finish"; proof: string; nextAction: string; at?: string; minutes?: number; leetcode?: { solvedAlone: boolean; pattern: string } };

function optimistic(block: DayBlock, input: BlockAction, now: number): DayBlock {
  if (input.action === "start") return { ...block, status: "running", runningSince: new Date(now).toISOString(), startedAt: block.startedAt ?? new Date(now).toISOString() };
  if (input.action === "pause") return { ...block, status: "planned", runningSince: null, accumulatedSeconds: elapsedSeconds(block, now) };
  if (input.action === "skip") return { ...block, status: "skipped", runningSince: null, skipReason: input.reason || null };
  if (input.action === "restore") return { ...block, status: "planned", skipReason: null };
  return block;
}

/** Applies a change on screen first, and puts it back if the server refuses. */
function useOptimisticToday<T>(send: (input: T) => Promise<unknown>, apply: (today: Today, input: T) => Today) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onMutate: async (input: T) => {
      await client.cancelQueries({ queryKey: key });
      const previous = client.getQueryData<Today>(key);
      if (previous) client.setQueryData(key, apply(previous, input));
      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous) client.setQueryData(key, context.previous);
      toast.error(error.message);
    },
    onSettled: () => Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ["week"] })]),
  });
}

export function useBlockAction() {
  return useOptimisticToday(
    ({ id, ...input }: { id: string } & BlockAction) => apiRequest(`/api/day-blocks/${id}/action`, { method: "POST", body: JSON.stringify(input) }),
    (today, { id, ...input }) => {
      const update = (block: DayBlock) => block.id === id ? optimistic(block, input as BlockAction, Date.now() + today.clockOffset) : block;
      return { ...today, blocks: today.blocks.map(update), leftover: today.leftover && update(today.leftover) };
    },
  );
}

export type BlockFields = Pick<DayBlock, "type" | "label" | "plannedMinutes" | "nextAction" | "taskId">;

export function useSaveBlock() {
  return useOptimisticToday(
    ({ id, idempotencyKey, ...fields }: Partial<BlockFields> & { id?: string; idempotencyKey?: string }) => id
      ? apiRequest(`/api/day-blocks/${id}`, { method: "PATCH", body: JSON.stringify(fields) })
      : apiRequest("/api/day-blocks", { method: "POST", body: JSON.stringify({ ...fields, idempotencyKey }) }),
    (today, { id, ...fields }) => ({ ...today, blocks: today.blocks.map((block) => block.id === id ? { ...block, ...fields } : block) }),
  );
}

export function useRemoveBlock() {
  return useOptimisticToday((id: string) => apiRequest(`/api/day-blocks/${id}`, { method: "DELETE" }), (today, id) => ({ ...today, blocks: today.blocks.filter((block) => block.id !== id) }));
}

export function useReorderBlocks() {
  return useOptimisticToday(
    (ids: string[]) => apiRequest("/api/day-blocks/reorder", { method: "POST", body: JSON.stringify({ ids }) }),
    (today, ids) => ({ ...today, blocks: ids.flatMap((id) => today.blocks.find((block) => block.id === id) ?? []) }),
  );
}

export function useTodayAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (action: "load_template" | "bad_day" | "undo_bad_day") => receive(await apiRequest<TodayResponse>("/api/today", { method: "POST", body: JSON.stringify({ action }) })),
    onSuccess: (today) => { client.setQueryData(key, today); return client.invalidateQueries({ queryKey: ["week"] }); },
    onError: (error) => toast.error(error.message),
  });
}

interface DaysOff { ranges: { from: string; to: string }[] }
export function useDaysOff() {
  return useQuery({ queryKey: ["days-off"], queryFn: () => apiRequest<DaysOff>("/api/days-off") });
}
export function useSetDaysOff() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { from: string; to: string; off: boolean }) => apiRequest<DaysOff>("/api/days-off", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: (data) => { client.setQueryData(["days-off"], data); return Promise.all([client.invalidateQueries({ queryKey: key }), client.invalidateQueries({ queryKey: ["week"] })]); },
    onError: (error) => toast.error(error.message),
  });
}
