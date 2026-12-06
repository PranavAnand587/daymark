"use client";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin, { Draggable, type EventReceiveArg, type EventResizeDoneArg } from "@fullcalendar/interaction";
import luxonPlugin from "@fullcalendar/luxon3";
import type { DatesSetArg, EventClickArg, EventDropArg, EventInput, EventSourceFunc } from "@fullcalendar/core";
import { DateTime } from "luxon";
import { ChevronLeft, ChevronRight, List, PanelRightClose, PanelRightOpen, Plus, Trash2 } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { DeadlineLabel } from "@/components/task/deadline-label";
import { useProjects } from "@/hooks/use-projects";
import { useSettings } from "@/hooks/use-settings";
import { useCreateTimeBlock, useDeleteTimeBlock, useTimeBlocks, useUpdateTimeBlock, type TimeBlock } from "@/hooks/use-time-blocks";
import { useTasks, type Task } from "@/hooks/use-tasks";
import { getDefaultDuration } from "@/lib/time-blocks";
import { apiRequest } from "@/lib/api-client";
import { useUIStore } from "@/stores/ui-store";
import { toast } from "sonner";
import { useGoogleStatus } from "@/hooks/use-google";
import type { NormalizedGoogleEvent } from "@/lib/google-events";

interface Selection { start: Date; end: Date }
interface FocusEvent { id: string; title: string; taskId?: string; kind: "time-block" | "deadline" | "google-event"; blockStatus?: "planned" | "completed" | "cancelled"; startAt?: string; endAt?: string; htmlLink?: string | null; location?: string | null; calendarName?: string; allDay?: boolean }

const viewOrder = ["timeGridDay", "timeGridWeek", "dayGridMonth", "listWeek"];

/** How long Google events stay cached in the browser; also how often the open calendar re-reads them. */
const GOOGLE_STALE_MS = 5 * 60_000;

function subscribeUnscheduledPanel(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("daymark:unscheduled-panel", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("daymark:unscheduled-panel", callback);
  };
}

function getUnscheduledPanelSnapshot() {
  const saved = localStorage.getItem("daymark-unscheduled-panel");
  // On phones the panel is a drawer over the calendar, so it starts closed.
  return saved === null ? !window.matchMedia("(max-width: 767px)").matches : saved === "true";
}

function CalendarScreen() {
  const params = useSearchParams();
  const settings = useSettings();
  const queryClient = useQueryClient();
  const projects = useProjects();
  const tasks = useTasks({ view: "all", limit: "100" });
  const googleStatus = useGoogleStatus();
  const refetchGoogleStatus = googleStatus.refetch;
  const create = useCreateTimeBlock();
  const update = useUpdateTimeBlock();
  const remove = useDeleteTimeBlock();
  const openTask = useUIStore((state) => state.openTask);
  const calendarRef = useRef<FullCalendar>(null);
  const refetchSource = useCallback((id: "daymark" | "google") => calendarRef.current?.getApi().getEventSourceById(id)?.refetch(), []);
  const unscheduledRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [focusEvent, setFocusEvent] = useState<FocusEvent | null>(null);
  // Separate from focusEvent so the dialog keeps its content while it fades out.
  const [focusOpen, setFocusOpen] = useState(false);
  const [rangeTitle, setRangeTitle] = useState("");
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [view, setView] = useState("timeGridWeek");
  const [showDeadlines, setShowDeadlines] = useState(true);
  const showUnscheduled = useSyncExternalStore(subscribeUnscheduledPanel, getUnscheduledPanelSnapshot, () => true);
  const [projectFilter, setProjectFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [unscheduledQuery, setUnscheduledQuery] = useState("");
  const [createTaskId, setCreateTaskId] = useState("");
  const [createStart, setCreateStart] = useState("");
  const [createEnd, setCreateEnd] = useState("");
  const subscribeMobile = useCallback((callback: () => void) => {
    const media = window.matchMedia("(max-width: 767px)");
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
  }, []);
  const getMobileSnapshot = useCallback(() => window.matchMedia("(max-width: 767px)").matches, []);
  const isMobile = useSyncExternalStore(subscribeMobile, getMobileSnapshot, () => false);
  const duration = settings.data?.settings.defaultDurationMinutes ?? 60;
  const timeZone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const defaultView = settings.data?.settings.defaultCalendarView ?? "week";
  const requestedDate = params.get("date") ?? undefined;
  const initialView = isMobile || requestedDate ? "timeGridDay" : ({ day: "timeGridDay", week: "timeGridWeek", month: "dayGridMonth", list: "listWeek" } as const)[defaultView];
  const currentDate = DateTime.now().setZone(timeZone);
  const rangeStart = currentDate.startOf("day").toUTC().toISO()!;
  const rangeEnd = DateTime.fromISO(rangeStart).plus({ years: 1 }).toISO()!;
  const futureBlocks = useTimeBlocks(rangeStart, rangeEnd);
  const allTasks = tasks.data?.items ?? [];
  const excludedTaskIds = new Set((futureBlocks.data?.timeBlocks ?? []).filter((block) => block.status === "planned" && new Date(block.startAt) > new Date()).flatMap((block) => block.taskId ? [block.taskId] : []));
  const unscheduledTasks = allTasks.filter((task) => task.status !== "inbox" && task.status !== "done" && task.status !== "cancelled" && !excludedTaskIds.has(task.id) && (!projectFilter || task.projectId === projectFilter) && (!priorityFilter || task.priority === priorityFilter) && (!unscheduledQuery.trim() || task.title.toLocaleLowerCase().includes(unscheduledQuery.trim().toLocaleLowerCase())));
  function toggleUnscheduled() {
    localStorage.setItem("daymark-unscheduled-panel", String(!showUnscheduled));
    window.dispatchEvent(new Event("daymark:unscheduled-panel"));
  }

  const draggableKey = unscheduledTasks.map((task) => task.id).join(":");
  useEffect(() => {
    if (!unscheduledRef.current || !draggableKey) return;
    const draggable = new Draggable(unscheduledRef.current, {
      itemSelector: ".unscheduled-task",
      eventData: (element) => ({
        title: element.getAttribute("data-title") ?? "Focus block",
        duration: `PT${Number(element.getAttribute("data-duration")) || 60}M`,
        extendedProps: { taskId: element.getAttribute("data-task-id") },
      }),
    });
    return () => draggable.destroy();
  }, [draggableKey]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      const calendar = calendarRef.current?.getApi();
      if (event.key.toLowerCase() === "t") calendar?.today();
      else if (event.key === "ArrowLeft") calendar?.prev();
      else if (event.key === "ArrowRight") calendar?.next();
      else if (event.key === "1") calendar?.changeView("timeGridDay");
      else if (event.key === "2") calendar?.changeView("timeGridWeek");
      else if (event.key === "3") calendar?.changeView("dayGridMonth");
      else if (event.key === "4") calendar?.changeView("listWeek");
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const visible = () => document.visibilityState === "visible";
    // Focus only reloads Daymark's own blocks; Google is re-read on the interval or on an explicit refresh.
    const refreshVisibleCalendar = () => { if (visible()) refetchSource("daymark"); };
    const refreshAll = () => { if (visible()) calendarRef.current?.getApi().refetchEvents(); };
    const refreshGoogleEvents = () => {
      void queryClient.invalidateQueries({ queryKey: ["google-events"] }).then(() => refetchSource("google"));
    };
    const interval = window.setInterval(refreshAll, GOOGLE_STALE_MS);
    window.addEventListener("focus", refreshVisibleCalendar);
    window.addEventListener("daymark:refresh-calendar", refreshGoogleEvents);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", refreshVisibleCalendar); window.removeEventListener("daymark:refresh-calendar", refreshGoogleEvents); };
  }, [queryClient, refetchSource]);

  const loadEvents = useCallback(async (info: { start: Date; end: Date; startStr: string; endStr: string }, success: (events: EventInput[]) => void, failure: (error: Error) => void) => {
    try {
      const query = new URLSearchParams({
        start: DateTime.fromJSDate(info.start).setZone(timeZone).toISO()!,
        end: DateTime.fromJSDate(info.end).setZone(timeZone).toISO()!,
      });
      const [blockResponse, taskResponse] = await Promise.all([
        apiRequest<{ timeBlocks: TimeBlock[] }>(`/api/time-blocks?${query}`),
        showDeadlines ? apiRequest<{ items: Task[] }>("/api/tasks?view=upcoming&limit=100") : Promise.resolve({ items: [] as Task[] }),
      ]);
      const events: EventInput[] = blockResponse.timeBlocks.filter((block) => block.status !== "cancelled").map((block) => ({
        id: block.id,
        title: block.title,
        start: block.startAt,
        end: block.endAt,
        editable: true,
        durationEditable: true,
        backgroundColor: block.status === "completed" ? "var(--sunken)" : block.projectColor ?? "var(--accent)",
        borderColor: block.status === "completed" ? "var(--border)" : block.projectColor ?? "var(--accent)",
        textColor: block.status === "completed" ? "var(--muted)" : "var(--accent-fg)",
        classNames: ["daymark-time-block", ...(block.status === "completed" ? ["is-completed"] : [])],
        extendedProps: { kind: "time-block", taskId: block.taskId, blockStatus: block.status },
      }));
      if (showDeadlines) {
        const colors = new Map((projects.data?.projects ?? []).map((project) => [project.id, project.color]));
        for (const task of taskResponse.items) {
          if (["done", "cancelled"].includes(task.status)) continue;
          for (const kind of ["hard", "soft"] as const) {
            const date = kind === "hard" ? task.hardDeadline : task.softDeadline;
            if (!date || date < info.startStr.slice(0, 10) || date >= info.endStr.slice(0, 10)) continue;
            events.push({
              id: `deadline-${kind}-${task.id}`,
              title: task.title,
              start: date,
              end: DateTime.fromISO(date).plus({ days: 1 }).toISODate()!,
              allDay: true,
              editable: false,
              display: "list-item",
              classNames: [`deadline-event`, `deadline-event-${kind}`],
              borderColor: task.projectId ? colors.get(task.projectId) : undefined,
              extendedProps: { kind: "deadline", deadlineKind: kind, taskId: task.id },
            });
          }
        }
      }
      success(events);
    } catch (error) {
      failure(error instanceof Error ? error : new Error("Could not load calendar events."));
    }
  }, [projects.data, showDeadlines, timeZone]);
  const eventSource = useCallback<EventSourceFunc>((info, success, failure) => {
    void loadEvents(info, success, failure);
  }, [loadEvents]);

  // Separate source: Google can be slow or down, and the calendar must never wait on it.
  const loadGoogleEvents = useCallback(async (info: { start: Date; end: Date }, success: (events: EventInput[]) => void) => {
    const events: EventInput[] = [];
      try {
        const googleRange = new URLSearchParams({
          start: DateTime.fromJSDate(info.start).setZone(timeZone).toISO()!,
          end: DateTime.fromJSDate(info.end).setZone(timeZone).toISO()!,
        });
        const googleUrl = `/api/google/events?${googleRange}`;
        const googleEvents = await queryClient.fetchQuery({
          queryKey: ["google-events", googleRange.get("start"), googleRange.get("end")],
          queryFn: async () => (await apiRequest<{ events: NormalizedGoogleEvent[] }>(googleUrl)).events,
          staleTime: GOOGLE_STALE_MS,
        });
        setGoogleError(null);
        events.push(...googleEvents.map((event): EventInput => ({
          id: event.id,
          title: event.title,
          start: event.start,
          end: event.end,
          allDay: event.allDay,
          editable: false,
          startEditable: false,
          durationEditable: false,
          backgroundColor: "var(--sunken)",
          borderColor: event.calendarColor,
          textColor: "var(--muted)",
          classNames: ["google-event"],
          extendedProps: { kind: "google-event", htmlLink: event.htmlLink, location: event.location, calendarName: event.calendarName },
        })));
      } catch (error) {
        setGoogleError(error instanceof Error ? error.message : "Couldn't load Google events.");
        void refetchGoogleStatus();
      }
    success(events);
  }, [queryClient, refetchGoogleStatus, timeZone]);
  const googleSource = useCallback<EventSourceFunc>((info, success) => {
    void loadGoogleEvents(info, success);
  }, [loadGoogleEvents]);
  const eventSources = useMemo(() => [{ id: "daymark", events: eventSource }, { id: "google", events: googleSource }], [eventSource, googleSource]);

  function openCreate(start: Date, end: Date, taskId = "", taskTitle = "") {
    const startDate = DateTime.fromJSDate(start).setZone(timeZone);
    const endDate = DateTime.fromJSDate(end).setZone(timeZone);
    setCreateTaskId(taskId);
    setTitle(taskTitle);
    setCreateStart(startDate.toFormat("yyyy-MM-dd'T'HH:mm"));
    setCreateEnd(endDate.toFormat("yyyy-MM-dd'T'HH:mm"));
    setSelection({ start, end });
  }

  function submitBlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = DateTime.fromISO(createStart, { zone: timeZone });
    const end = DateTime.fromISO(createEnd, { zone: timeZone });
    const task = allTasks.find((item) => item.id === createTaskId);
    const blockTitle = title.trim() || task?.title || "Focus block";
    if (!start.isValid || !end.isValid || end <= start) return;
    create.mutate({ taskId: createTaskId || null, title: blockTitle, startAt: start.toISO()!, endAt: end.toISO()! }, {
      onSuccess: () => { setSelection(null); refetchSource("daymark"); },
    });
  }

  function eventClick(info: EventClickArg) {
    const props = info.event.extendedProps as { kind?: string; taskId?: string | null; blockStatus?: FocusEvent["blockStatus"]; htmlLink?: string | null; location?: string | null; calendarName?: string };
    if (props.kind === "deadline") {
      if (props.taskId) openTask(props.taskId);
      return;
    }
    setFocusOpen(true); setFocusEvent({ id: info.event.id, title: info.event.title, taskId: props.taskId ?? undefined, kind: props.kind === "google-event" ? "google-event" : "time-block", blockStatus: props.blockStatus, startAt: props.kind === "google-event" && info.event.allDay ? info.event.startStr : info.event.start?.toISOString(), endAt: info.event.end?.toISOString(), htmlLink: props.htmlLink, location: props.location, calendarName: props.calendarName, allDay: info.event.allDay });
  }

  function eventDrop(info: EventDropArg) {
    if (!info.event.start || !info.event.end) { info.revert(); return; }
    update.mutate({ id: info.event.id, startAt: info.event.start.toISOString(), endAt: info.event.end.toISOString() }, { onError: () => info.revert() }); // the event is already where it was dropped
  }

  function eventResize(info: EventResizeDoneArg) {
    if (!info.event.start || !info.event.end) { info.revert(); return; }
    update.mutate({ id: info.event.id, startAt: info.event.start.toISOString(), endAt: info.event.end.toISOString() }, { onError: () => info.revert() }); // the event is already where it was dropped
  }

  function eventReceive(info: EventReceiveArg) {
    const taskId = String(info.event.extendedProps.taskId ?? "");
    const task = allTasks.find((item) => item.id === taskId);
    const start = info.event.start;
    if (!task || !start) { info.event.remove(); return; }
    const blockEnd = info.event.end ?? new Date(start.getTime() + getDefaultDuration(task.estimatedMinutes, duration) * 60_000);
    info.event.remove();
    create.mutate({ taskId: task.id, title: task.title, startAt: start.toISOString(), endAt: blockEnd.toISOString() }, { onSuccess: ({ timeBlock }) => {
      refetchSource("daymark");
      toast("Scheduled", { action: { label: "Undo", onClick: () => remove.mutate(timeBlock.id, { onSuccess: () => refetchSource("daymark") }) } });
    } });
  }

  function changeView(next: string) { setView(next); calendarRef.current?.getApi().changeView(next); }

  const settingsError = settings.isError || projects.isError || tasks.isError || futureBlocks.isError;
  if (settingsError) return <main className="page-content"><ErrorState message="Could not load calendar settings or tasks." onRetry={() => void Promise.all([settings.refetch(), projects.refetch(), tasks.refetch(), futureBlocks.refetch()])} /></main>;
  if (settings.isPending || projects.isPending || tasks.isPending || futureBlocks.isPending) return <main className="page-content"><Skeleton /></main>;

  return <>
    <header className="calendar-header">
      <h1 className="page-title">Calendar</h1>
      <div className="calendar-range-controls"><button className="icon-button" aria-label="Previous period" onClick={() => calendarRef.current?.getApi().prev()}><ChevronLeft size={16} /></button><button className="secondary-button calendar-today" onClick={() => calendarRef.current?.getApi().today()}>Today</button><button className="icon-button" aria-label="Next period" onClick={() => calendarRef.current?.getApi().next()}><ChevronRight size={16} /></button><strong>{rangeTitle}</strong></div>
      <div className="calendar-actions">
        <button className={`google-status-chip${googleStatus.data?.status === "connected" ? " is-connected" : ""}`} onClick={() => googleStatus.data?.status !== "connected" && void signIn("google", { callbackUrl: "/calendar" })}>{googleStatus.data?.status === "connected" ? "Google connected" : "Reconnect Google"}</button>
        <button className="text-button calendar-refresh" onClick={() => { void googleStatus.refetch(); void queryClient.invalidateQueries({ queryKey: ["google-events"] }).then(() => calendarRef.current?.getApi().refetchEvents()); }}>Refresh</button>
        <label className="calendar-toggle"><input type="checkbox" checked={showDeadlines} onChange={(event) => setShowDeadlines(event.target.checked)} />Deadlines</label>
        <button className="icon-button unscheduled-toggle" aria-label={showUnscheduled ? "Hide unscheduled tasks" : "Show unscheduled tasks"} onClick={toggleUnscheduled}>{showUnscheduled ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}</button>
        <button className="icon-button" aria-label="Create time block" onClick={() => { const date = calendarRef.current?.getApi().getDate() ?? new Date(); openCreate(date, new Date(date.getTime() + duration * 60_000)); }}><Plus size={16} /></button>
      </div>
    </header>
    <main className="calendar-workspace">
      {googleError && <div className="google-calendar-error" role="status">{googleError}<button className="text-button" onClick={() => void signIn("google", { callbackUrl: "/calendar" })}>Reconnect Google Calendar</button></div>}
      <div className="calendar-toolbar"><div className="calendar-view-switcher segmented" aria-label="Calendar view" style={{ "--segments": 4, "--active": Math.max(0, viewOrder.indexOf(view)) } as React.CSSProperties}>{[["timeGridDay", "Day"], ["timeGridWeek", "Week"], ["dayGridMonth", "Month"], ["listWeek", "List"]].map(([id, label]) => <button key={id} className={view === id ? "is-active" : ""} onClick={() => changeView(id)}>{label}</button>)}</div><button className="calendar-mobile-unscheduled" onClick={toggleUnscheduled}><List size={14} />Unscheduled ({unscheduledTasks.length})</button></div>
      <div className="calendar-layout" data-panel={showUnscheduled}>
        <div className="calendar-grid-wrap"><FullCalendar
          key={initialView}
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, luxonPlugin]}
          initialView={initialView}
          initialDate={requestedDate && DateTime.fromISO(requestedDate).isValid ? requestedDate : undefined}
          timeZone={timeZone}
          firstDay={settings.data.settings.weekStart}
          nowIndicator
          slotDuration="00:15:00"
          snapDuration="00:15:00"
          slotMinTime="06:00:00"
          slotMaxTime="24:00:00"
          scrollTime="08:00:00"
          height="100%"
          editable
          eventResizableFromStart
          selectable
          selectMirror
          eventSources={eventSources}
          headerToolbar={false}
          progressiveEventRendering
          datesSet={(info: DatesSetArg) => { setRangeTitle(info.view.title); setView(info.view.type); }}
          select={(info) => openCreate(info.start, info.end)}
          eventClick={eventClick}
          eventDrop={eventDrop}
          eventResize={eventResize}
          eventReceive={eventReceive}
          eventAllow={(dropInfo, draggedEvent) => !draggedEvent?.extendedProps.kind || draggedEvent.extendedProps.kind === "time-block" ? !dropInfo.allDay : false}
          eventContent={(arg) => <div className="calendar-event-content">{arg.event.extendedProps.kind === "deadline" && <span className={`deadline-glyph deadline-glyph-${arg.event.extendedProps.deadlineKind}`} aria-hidden="true">{arg.event.extendedProps.deadlineKind === "hard" ? "⚑" : "⚐"}</span>}{arg.event.extendedProps.kind === "google-event" && <span className="google-event-glyph" aria-hidden="true">G</span>}<span>{arg.event.title}</span></div>}
        /></div>
        {showUnscheduled && <aside className="unscheduled-panel" aria-label="Unscheduled tasks">
          <div className="unscheduled-heading"><h2>Unscheduled</h2><span>{unscheduledTasks.length}</span></div>
          <div className="unscheduled-filters"><select aria-label="Filter by project" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}><option value="">All projects</option>{projects.data.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select><select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="">All priorities</option>{["urgent", "high", "medium", "low", "none"].map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select></div>
          <input className="unscheduled-search" aria-label="Search unscheduled tasks" placeholder="Search tasks" value={unscheduledQuery} onChange={(event) => setUnscheduledQuery(event.target.value)} />
          <div className="unscheduled-list" ref={unscheduledRef}>{unscheduledTasks.length ? unscheduledTasks.map((task) => <button type="button" className="unscheduled-task" key={task.id} data-task-id={task.id} data-title={task.title} data-duration={getDefaultDuration(task.estimatedMinutes, duration)} onClick={() => openTask(task.id)}><span className="unscheduled-drag-handle" aria-hidden="true">⠿</span><span className="unscheduled-task-title">{task.title}</span>{task.hardDeadline ? <DeadlineLabel date={task.hardDeadline} kind="hard" timezone={timeZone} /> : task.softDeadline ? <DeadlineLabel date={task.softDeadline} kind="soft" timezone={timeZone} /> : null}<small>{task.estimatedMinutes ? `${task.estimatedMinutes}m` : "—"}</small></button>) : <p className="muted-copy">No tasks to schedule.</p>}</div>
        </aside>}
      </div>
    </main>

    <Dialog open={Boolean(selection)} onOpenChange={(open) => { if (!open) setSelection(null); }}><DialogContent aria-describedby="block-create-description"><DialogTitle className="dialog-title">New time block</DialogTitle><DialogDescription id="block-create-description" className="dialog-description">Choose a title and time. Time blocks do not change task deadlines.</DialogDescription><form className="calendar-create-form" onSubmit={submitBlock}><label>Title<input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Focus block" /></label><label>Task<select value={createTaskId} onChange={(event) => setCreateTaskId(event.target.value)}><option value="">No task</option>{allTasks.filter((task) => task.status !== "done" && task.status !== "cancelled").map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label><label>Start<input type="datetime-local" value={createStart} onChange={(event) => setCreateStart(event.target.value)} required /></label><label>End<input type="datetime-local" value={createEnd} onChange={(event) => setCreateEnd(event.target.value)} required /></label><div className="dialog-actions"><button className="secondary-button" type="button" onClick={() => setSelection(null)}>Cancel</button><button className="primary-button" type="submit" disabled={create.isPending}>{create.isPending ? "Saving…" : "Create block"}</button></div></form></DialogContent></Dialog>
    <Dialog open={focusOpen} onOpenChange={setFocusOpen}><DialogContent aria-describedby="block-actions-description"><DialogTitle className="dialog-title">{focusEvent?.title}</DialogTitle><DialogDescription id="block-actions-description" className="dialog-description">{focusEvent?.startAt ? focusEvent.allDay ? `${DateTime.fromISO(focusEvent.startAt, { zone: timeZone }).toFormat("cccc, LLL d")} · All day` : `${DateTime.fromISO(focusEvent.startAt).setZone(timeZone).toFormat("cccc, LLL d · h:mm a")}–${DateTime.fromISO(focusEvent.endAt ?? focusEvent.startAt).setZone(timeZone).toFormat("h:mm a")}` : "Time block actions"}</DialogDescription>{focusEvent?.kind === "google-event" ? <div className="google-event-detail"><p>{focusEvent.calendarName}</p>{focusEvent.location && <p>{focusEvent.location}</p>}{focusEvent.htmlLink && <a className="text-button" href={focusEvent.htmlLink} target="_blank" rel="noreferrer">Open in Google Calendar</a>}</div> : <div className="calendar-event-actions">{focusEvent?.taskId && <button className="secondary-button" onClick={() => { openTask(focusEvent.taskId!); setFocusOpen(false); }}>Open task</button>}<button className="secondary-button" onClick={() => { if (focusEvent) update.mutate({ id: focusEvent.id, status: focusEvent.blockStatus === "completed" ? "planned" : "completed" }, { onSuccess: () => { setFocusOpen(false); refetchSource("daymark"); } }); }}>{focusEvent?.blockStatus === "completed" ? "Mark planned" : "Mark done"}</button><button className="danger-button" onClick={() => { if (focusEvent) remove.mutate(focusEvent.id, { onSuccess: () => { setFocusOpen(false); refetchSource("daymark"); } }); }}><Trash2 size={14} />Unschedule</button></div>}</DialogContent></Dialog>
  </>;
}

export default function CalendarPage() {
  return <Suspense fallback={<main className="page-content"><Skeleton /></main>}><CalendarScreen /></Suspense>;
}
