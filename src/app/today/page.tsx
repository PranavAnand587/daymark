"use client";

import { DateTime } from "luxon";
import Link from "next/link";
import { useState } from "react";
import { CalendarClock, Check, ChevronDown, Clock3 } from "lucide-react";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { TaskRow } from "@/components/task/task-row";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSettings } from "@/hooks/use-settings";
import { useTasks, type Task } from "@/hooks/use-tasks";
import { useCreateTimeBlock, useTimeBlocks, useUpdateTimeBlock } from "@/hooks/use-time-blocks";
import { getDefaultDuration } from "@/lib/time-blocks";
import { useUIStore } from "@/stores/ui-store";

function ScheduleTask({ task, timezone, defaultDuration }: { task: Task; timezone: string; defaultDuration: number }) {
  const [open, setOpen] = useState(false);
  const create = useCreateTimeBlock();
  const nextStart = DateTime.now().setZone(timezone).plus({ minutes: 30 }).set({ minute: Math.ceil((DateTime.now().setZone(timezone).minute + 1) / 30) * 30 % 60, second: 0, millisecond: 0 });
  const [date, setDate] = useState(nextStart.toISODate()!);
  const [time, setTime] = useState(nextStart.toFormat("HH:mm"));
  const [duration, setDuration] = useState(String(getDefaultDuration(task.estimatedMinutes, defaultDuration)));

  function schedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = DateTime.fromISO(`${date}T${time}`, { zone: timezone });
    const minutes = Number(duration);
    if (!start.isValid || !Number.isFinite(minutes) || minutes < 5 || minutes > 720) return;
    create.mutate({ taskId: task.id, title: task.title, startAt: start.toISO()!, endAt: start.plus({ minutes }).toISO()! }, { onSuccess: () => setOpen(false) });
  }

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button className="text-button schedule-trigger"><CalendarClock size={14} />Schedule</button></PopoverTrigger>
    <PopoverContent className="schedule-popover" align="end">
      <form onSubmit={schedule}>
        <strong>Schedule task</strong>
        <label>Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
        <label>Start time<input type="time" value={time} onChange={(event) => setTime(event.target.value)} required /></label>
        <label>Duration (minutes)<input type="number" min={5} max={720} step={5} value={duration} onChange={(event) => setDuration(event.target.value)} required /></label>
        <button className="primary-button" type="submit" disabled={create.isPending}>{create.isPending ? "Scheduling…" : "Create time block"}</button>
      </form>
    </PopoverContent>
  </Popover>;
}

export default function TodayPage() {
  const settings = useSettings();
  const timezone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const now = DateTime.now().setZone(timezone);
  const today = now.toISODate()!;
  const start = now.startOf("day").toUTC().toISO()!;
  const end = now.plus({ days: 1 }).startOf("day").toUTC().toISO()!;
  const deadlineQuery = useTasks({ view: "today", limit: "100" });
  const readyNext = useTasks({ view: "all", status: "next", limit: "100" });
  const readyProgress = useTasks({ view: "all", status: "in_progress", limit: "100" });
  const done = useTasks({ view: "all", status: "done", limit: "100" });
  const blocks = useTimeBlocks(start, end);
  const updateBlock = useUpdateTimeBlock();
  const openTask = useUIStore((state) => state.openTask);
  const blockRows = (blocks.data?.timeBlocks ?? []).filter((block) => block.status !== "cancelled");
  const scheduledTaskIds = new Set(blockRows.flatMap((block) => block.taskId ? [block.taskId] : []));
  const deadlineTasks = deadlineQuery.data?.items ?? [];
  const overdue = deadlineTasks.filter((task) => task.status !== "done" && task.status !== "cancelled" && task.hardDeadline !== null && task.hardDeadline < today);
  const overdueIds = new Set(overdue.map((task) => task.id));
  const dueToday = deadlineTasks.filter((task) => task.status !== "done" && task.status !== "cancelled" && !overdueIds.has(task.id) && (task.hardDeadline === today || task.softDeadline === today) && !scheduledTaskIds.has(task.id));
  const byId = new Map<string, Task>();
  for (const task of [...(readyNext.data?.items ?? []), ...(readyProgress.data?.items ?? [])]) {
    if (!task.parentId && !scheduledTaskIds.has(task.id) && !overdueIds.has(task.id) && !dueToday.some((due) => due.id === task.id)) byId.set(task.id, task);
  }
  const readyTasks = [...byId.values()];
  const doneToday = (done.data?.items ?? []).filter((task) => task.completedAt && DateTime.fromISO(task.completedAt).setZone(timezone).toISODate() === today);
  const queryError = [settings, deadlineQuery, readyNext, readyProgress, done, blocks].find((query) => query.isError);
  const isLoading = [settings, deadlineQuery, readyNext, readyProgress, done, blocks].some((query) => query.isPending);

  return <>
    <header className="page-header"><h1 className="page-title">Today</h1><span>{now.toFormat("cccc, LLLL d")}</span></header>
    <main className="page-content today-content" aria-label="Today">
      {isLoading ? <Skeleton /> : queryError ? <ErrorState message={queryError.error.message} onRetry={() => void Promise.all([settings.refetch(), deadlineQuery.refetch(), readyNext.refetch(), readyProgress.refetch(), done.refetch(), blocks.refetch()])} /> : <>
        {overdue.length > 0 && <section className="today-section"><h2>Overdue</h2><div className="task-list">{overdue.map((task) => <div className="today-task-row" key={task.id}><TaskRow task={task} onOpen={() => openTask(task.id)} /></div>)}</div></section>}

        <section className="today-section"><h2>Scheduled today</h2>{blockRows.length ? <ol className="today-schedule">{blockRows.map((block) => {
          const startTime = DateTime.fromISO(block.startAt).setZone(timezone);
          const endTime = DateTime.fromISO(block.endAt).setZone(timezone);
          return <li className={`today-block${block.status === "completed" ? " is-completed" : ""}`} key={block.id}>
            <button className="task-checkbox" aria-label={block.status === "completed" ? `Mark ${block.title} time block planned` : `Mark ${block.title} time block complete`} aria-pressed={block.status === "completed"} onClick={() => updateBlock.mutate({ id: block.id, status: block.status === "completed" ? "planned" : "completed" })}>{block.status === "completed" && <Check size={13} />}</button>
            <span className="today-block-time"><Clock3 size={13} />{startTime.toFormat(settings.data?.settings.timeFormat === "24h" ? "HH:mm" : "h:mm a")}–{endTime.toFormat(settings.data?.settings.timeFormat === "24h" ? "HH:mm" : "h:mm a")}</span>
            {block.taskId ? <button className="today-block-title" onClick={() => openTask(block.taskId!)}>{block.title}</button> : <span className="today-block-title">{block.title}</span>}
          </li>;
        })}</ol> : <p className="today-clear">Your schedule is clear.</p>}</section>

        {dueToday.length > 0 && <section className="today-section"><h2>Due today</h2><div className="task-list">{dueToday.map((task) => <div className="today-task-row" key={task.id}><TaskRow task={task} onOpen={() => openTask(task.id)} /></div>)}</div></section>}

        {readyTasks.length > 0 && <section className="today-section" id="ready-to-schedule"><h2>Ready to schedule</h2><div className="task-list">{readyTasks.map((task) => <div className="today-task-row" key={task.id}><TaskRow task={task} onOpen={() => openTask(task.id)} /><ScheduleTask task={task} timezone={timezone} defaultDuration={settings.data?.settings.defaultDurationMinutes ?? 60} /></div>)}</div></section>}

        {doneToday.length > 0 && <details className="today-section done-today"><summary><ChevronDown size={14} />Done today <span>{doneToday.length}</span></summary><div className="task-list">{doneToday.map((task) => <TaskRow key={task.id} task={task} onOpen={() => openTask(task.id)} />)}</div></details>}
        {!overdue.length && !blockRows.length && !dueToday.length && !readyTasks.length && !doneToday.length && <EmptyState title="All clear for today." description="Capture a task with Q or open your upcoming deadlines." action={<Link className="text-button" href="/upcoming">View upcoming</Link>} />}
      </>}
    </main>
  </>;
}
