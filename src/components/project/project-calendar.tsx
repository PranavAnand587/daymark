"use client";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import luxonPlugin from "@fullcalendar/luxon3";
import type { EventClickArg, EventInput, EventSourceFunc } from "@fullcalendar/core";
import { DateTime } from "luxon";
import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { useSettings } from "@/hooks/use-settings";
import { useTasks } from "@/hooks/use-tasks";
import { apiRequest } from "@/lib/api-client";
import { useUIStore } from "@/stores/ui-store";
import type { TimeBlock } from "@/hooks/use-time-blocks";

export function ProjectCalendar({ projectId }: { projectId: string }) {
  const settings = useSettings();
  const tasks = useTasks({ projectId, limit: "100" });
  const openTask = useUIStore((state) => state.openTask);
  const router = useRouter();
  const taskIds = useMemo(() => new Set((tasks.data?.items ?? []).map((task) => task.id)), [tasks.data?.items]);
  const timeZone = settings.data?.settings.timezone ?? "Asia/Kolkata";

  const eventSource = useCallback<EventSourceFunc>((info, success, failure) => {
    const start = DateTime.fromJSDate(info.start).setZone(timeZone).toISO()!;
    const end = DateTime.fromJSDate(info.end).setZone(timeZone).toISO()!;
    const query = new URLSearchParams({ start, end });
    void apiRequest<{ timeBlocks: TimeBlock[] }>(`/api/time-blocks?${query}`)
      .then(({ timeBlocks }) => success(timeBlocks.filter((block) => block.status !== "cancelled" && block.taskId && taskIds.has(block.taskId)).map((block): EventInput => ({
        id: block.id,
        title: block.title,
        start: block.startAt,
        end: block.endAt,
        backgroundColor: block.status === "completed" ? "var(--sunken)" : block.projectColor ?? "var(--accent)",
        borderColor: block.status === "completed" ? "var(--border)" : block.projectColor ?? "var(--accent)",
        textColor: block.status === "completed" ? "var(--muted)" : "var(--accent-fg)",
        classNames: ["daymark-time-block", ...(block.status === "completed" ? ["is-completed"] : [])],
        extendedProps: { taskId: block.taskId, status: block.status },
      }))))
      .catch((error: unknown) => failure(error instanceof Error ? error : new Error("Could not load project time blocks.")));
  }, [taskIds, timeZone]);

  function onEventClick(info: EventClickArg) {
    const taskId = info.event.extendedProps.taskId;
    if (typeof taskId === "string") openTask(taskId);
  }

  if (settings.isPending || tasks.isPending) return <Skeleton rows={5} />;
  if (settings.isError) return <ErrorState message={settings.error.message} onRetry={() => void settings.refetch()} />;
  if (tasks.isError) return <ErrorState message={tasks.error.message} onRetry={() => void tasks.refetch()} />;

  return <div className="project-calendar">
    <div className="section-heading-row"><h2>Project calendar</h2><button className="text-button" onClick={() => router.push("/calendar")}>Open full calendar</button></div>
    <FullCalendar plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, luxonPlugin]} initialView="timeGridWeek" timeZone={timeZone} firstDay={settings.data.settings.weekStart} nowIndicator height={480} headerToolbar={{ left: "prev,next today", center: "title", right: "timeGridDay,timeGridWeek,dayGridMonth,listWeek" }} slotDuration="00:15:00" slotMinTime="06:00:00" slotMaxTime="24:00:00" events={eventSource} eventClick={onEventClick} editable={false} />
  </div>;
}
