"use client";

import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { DateTime } from "luxon";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-client";
import { parseCapture, type ParsedCapture } from "@/lib/capture";
import { findSlot, type Busy } from "@/lib/slots";
import { getDefaultDuration } from "@/lib/time-blocks";
import type { NormalizedGoogleEvent } from "@/lib/google-events";
import { useSettings } from "@/hooks/use-settings";
import { invalidateTaskLists, type Task } from "@/hooks/use-tasks";
import type { TimeBlock } from "@/hooks/use-time-blocks";

/** Calendar views listen for this to reload Daymark's own blocks. */
export const refreshBlocks = () => window.dispatchEvent(new Event("daymark:blocks-changed"));

function useZone() {
  const settings = useSettings();
  return { zone: settings.data?.settings.timezone ?? "Asia/Kolkata", defaultMinutes: settings.data?.settings.defaultDurationMinutes ?? 60, timeFormat: settings.data?.settings.timeFormat ?? "12h" };
}

/** Creates a task from a parsed quick-capture line, plus a time block when it has a time. */
export function useCaptureTask() {
  const client = useQueryClient();
  const { zone, defaultMinutes } = useZone();
  return useMutation({
    mutationFn: async (parsed: ParsedCapture & { projectId?: string | null }) => {
      const timed = Boolean(parsed.time && parsed.date);
      const { task } = await apiRequest<{ task: Task }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({
          title: parsed.title,
          projectId: parsed.projectId,
          priority: parsed.priority ?? undefined,
          estimatedMinutes: parsed.estimateMinutes,
          recurrence: parsed.recurrence,
          // A dated, untimed capture is a deadline; a timed one is a calendar block instead.
          hardDeadline: !timed && parsed.dateKind === "hard" ? parsed.date : null,
          softDeadline: !timed && parsed.dateKind === "soft" ? parsed.date : null,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      if (!timed) return { task, block: null };
      const start = DateTime.fromISO(`${parsed.date}T${parsed.time}`, { zone });
      const minutes = parsed.durationMinutes ?? getDefaultDuration(parsed.estimateMinutes, defaultMinutes);
      const { timeBlock } = await apiRequest<{ timeBlock: TimeBlock }>("/api/time-blocks", {
        method: "POST",
        body: JSON.stringify({ taskId: task.id, title: task.title, startAt: start.toISO(), endAt: start.plus({ minutes }).toISO(), idempotencyKey: crypto.randomUUID() }),
      });
      return { task, block: timeBlock };
    },
    onSuccess: () => {
      void invalidateTaskLists(client);
      void client.invalidateQueries({ queryKey: ["time-blocks"] });
      refreshBlocks();
    },
    onError: (error) => toast.error(error.message),
  });
}

/** Parses with the user's zone and projects. */
export function useCaptureParser() {
  const { zone } = useZone();
  return (text: string, projects: { id: string; name: string }[], ignore: Parameters<typeof parseCapture>[1]["ignore"] = []) => parseCapture(text, { now: DateTime.now().setZone(zone), projects, ignore });
}

/** Busy time from planned Daymark blocks and timed Google events, from the start of `from`'s day for `days` days. */
export async function loadBusy(client: QueryClient, from: DateTime, days: number, ignoreBlockIds: string[] = []) {
  const range = new URLSearchParams({ start: from.startOf("day").toISO()!, end: from.plus({ days }).endOf("day").toISO()! });
  const [blocks, google] = await Promise.all([
    apiRequest<{ timeBlocks: TimeBlock[] }>(`/api/time-blocks?${range}`),
    // If Google is unavailable, plan around Daymark blocks only.
    client.fetchQuery({ queryKey: ["google-events", range.get("start"), range.get("end")], queryFn: async () => (await apiRequest<{ events: NormalizedGoogleEvent[] }>(`/api/google/events?${range}`)).events, staleTime: 5 * 60_000 }).catch(() => null),
  ]);
  const busy: Busy[] = [
    ...blocks.timeBlocks.filter((block) => block.status === "planned" && !ignoreBlockIds.includes(block.id)).map((block) => ({ start: Date.parse(block.startAt), end: Date.parse(block.endAt) })),
    ...(google ?? []).filter((event) => !event.allDay).map((event) => ({ start: Date.parse(event.start), end: Date.parse(event.end) })),
  ];
  return { busy, googleChecked: google !== null };
}

/** Books a task into the next free gap around Google events and existing blocks (9am–9pm, next 14 days). */
export function useFindSlot() {
  const client = useQueryClient();
  const { zone, defaultMinutes, timeFormat } = useZone();
  return useMutation({
    mutationFn: async (task: Pick<Task, "id" | "title" | "estimatedMinutes">) => {
      const from = DateTime.now().setZone(zone);
      const { busy, googleChecked } = await loadBusy(client, from, 14);
      const minutes = getDefaultDuration(task.estimatedMinutes, defaultMinutes);
      const slot = findSlot(busy, { from, durationMinutes: minutes, zone });
      if (!slot) throw new Error("No free slot in the next two weeks.");
      const { timeBlock } = await apiRequest<{ timeBlock: TimeBlock }>("/api/time-blocks", {
        method: "POST",
        body: JSON.stringify({ taskId: task.id, title: task.title, startAt: slot.start.toISO(), endAt: slot.end.toISO(), idempotencyKey: crypto.randomUUID() }),
      });
      return { timeBlock, slot, googleChecked };
    },
    onSuccess: ({ timeBlock, slot, googleChecked }) => {
      void client.invalidateQueries({ queryKey: ["time-blocks"] });
      refreshBlocks();
      const format = timeFormat === "24h" ? "HH:mm" : "h:mm a";
      toast(`Booked ${slot.start.toFormat(`ccc d LLL, ${format}`)}–${slot.end.toFormat(format)}`, {
        description: googleChecked ? undefined : "Google Calendar couldn’t be checked, so this only avoids your Daymark blocks.",
        action: { label: "Undo", onClick: () => void apiRequest(`/api/time-blocks/${timeBlock.id}`, { method: "DELETE" }).then(() => { void client.invalidateQueries({ queryKey: ["time-blocks"] }); refreshBlocks(); }) },
      });
    },
    onError: (error) => toast.error(error.message),
  });
}
