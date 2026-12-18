"use client";

import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin, { Draggable, type EventReceiveArg, type EventResizeDoneArg } from "@fullcalendar/interaction";
import luxonPlugin from "@fullcalendar/luxon3";
import type { DateSelectArg, DatesSetArg, EventApi, EventClickArg, EventDropArg, EventInput, EventSourceFunc } from "@fullcalendar/core";
import { DateTime } from "luxon";
import { Check, ChevronLeft, ChevronRight, PanelRightClose, PanelRightOpen, Repeat, Trash2, Zap } from "lucide-react";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { DeadlineLabel } from "@/components/task/deadline-label";
import { TaskCheckbox } from "@/components/task/task-checkbox";
import { CaptureInput } from "@/components/task/capture-input";
import { useProjects } from "@/hooks/use-projects";
import { useSettings } from "@/hooks/use-settings";
import { useDeleteTimeBlock, useTimeBlocks, useUpdateTimeBlock, type TimeBlock } from "@/hooks/use-time-blocks";
import { useTasks, useUpdateTask, type Task } from "@/hooks/use-tasks";
import { loadBusy, useCaptureParser, useCaptureTask, useFindSlot } from "@/hooks/use-schedule";
import { getDefaultDuration } from "@/lib/time-blocks";
import { findSlot } from "@/lib/slots";
import { apiRequest } from "@/lib/api-client";
import { useUIStore } from "@/stores/ui-store";
import { useGoogleStatus } from "@/hooks/use-google";
import type { NormalizedGoogleEvent } from "@/lib/google-events";

interface Draft { start: Date; end: Date; allDay: boolean; x: number; y: number }
interface FocusEvent { id: string; title: string; kind: "time-block" | "google-event"; blockStatus?: TimeBlock["status"]; startAt?: string; endAt?: string; htmlLink?: string | null; location?: string | null; calendarName?: string; allDay?: boolean }
type PanelFilter = "plan" | "soon" | "overdue";

const viewOrder = ["timeGridDay", "timeGridWeek", "dayGridMonth", "listWeek"];
/** How long Google events stay cached in the browser; also how often the open calendar re-reads them. */
const GOOGLE_STALE_MS = 5 * 60_000;
const openStatuses = new Set<Task["status"]>(["inbox", "next", "in_progress", "waiting"]);

function subscribeTaskPanel(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("daymark:task-panel", callback);
  return () => { window.removeEventListener("storage", callback); window.removeEventListener("daymark:task-panel", callback); };
}
function getTaskPanelSnapshot() {
  const saved = localStorage.getItem("daymark-task-panel");
  // On phones the panel is a drawer over the calendar, so it starts closed.
  return saved === null ? !window.matchMedia("(max-width: 767px)").matches : saved === "true";
}
const subscribeMobile = (callback: () => void) => {
  const media = window.matchMedia("(max-width: 767px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};
const getMobileSnapshot = () => window.matchMedia("(max-width: 767px)").matches;

function CalendarScreen() {
  const params = useSearchParams();
  const settings = useSettings();
  const queryClient = useQueryClient();
  const projects = useProjects();
  const tasks = useTasks({ view: "all", limit: "100" });
  const googleStatus = useGoogleStatus();
  const refetchGoogleStatus = googleStatus.refetch;
  const updateBlock = useUpdateTimeBlock();
  const removeBlock = useDeleteTimeBlock();
  const updateTask = useUpdateTask();
  const bookSlot = useFindSlot();
  const capture = useCaptureTask();
  const parse = useCaptureParser();
  const openTask = useUIStore((state) => state.openTask);
  const calendarRef = useRef<FullCalendar>(null);
  const refetchSource = useCallback((id: "daymark" | "google") => calendarRef.current?.getApi().getEventSourceById(id)?.refetch(), []);
  const panelListRef = useRef<HTMLDivElement>(null);
  const gridObserver = useRef<ResizeObserver | null>(null);
  // FullCalendar only re-measures on window resize; side panels opening also change its width.
  const gridRef = useCallback((node: HTMLDivElement | null) => {
    gridObserver.current?.disconnect();
    if (!node) return;
    gridObserver.current = new ResizeObserver(() => calendarRef.current?.getApi().updateSize());
    gridObserver.current.observe(node);
  }, []);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [focusEvent, setFocusEvent] = useState<FocusEvent | null>(null);
  // Separate from focusEvent so the dialog keeps its content while it fades out.
  const [focusOpen, setFocusOpen] = useState(false);
  const [rangeTitle, setRangeTitle] = useState("");
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [view, setView] = useState("timeGridWeek");
  const [showDeadlines, setShowDeadlines] = useState(true);
  const showPanel = useSyncExternalStore(subscribeTaskPanel, getTaskPanelSnapshot, () => true);
  const [panelFilter, setPanelFilter] = useState<PanelFilter>("plan");
  const [projectFilter, setProjectFilter] = useState("");
  const [panelQuery, setPanelQuery] = useState("");
  const isMobile = useSyncExternalStore(subscribeMobile, getMobileSnapshot, () => false);
  const duration = settings.data?.settings.defaultDurationMinutes ?? 60;
  const timeZone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const timeFormat = settings.data?.settings.timeFormat === "24h" ? "HH:mm" : "h:mm a";
  const defaultView = settings.data?.settings.defaultCalendarView ?? "week";
  const requestedDate = params.get("date") ?? undefined;
  const initialView = isMobile || requestedDate ? "timeGridDay" : ({ day: "timeGridDay", week: "timeGridWeek", month: "dayGridMonth", list: "listWeek" } as const)[defaultView];
  const now = DateTime.now().setZone(timeZone);
  const today = now.toISODate()!;
  const futureBlocks = useTimeBlocks(now.startOf("day").toUTC().toISO()!, now.plus({ years: 1 }).endOf("day").toUTC().toISO()!);
  const allTasks = useMemo(() => tasks.data?.items ?? [], [tasks.data]);
  // The event source reads these through refs so a task edit redraws Daymark's events without re-adding the Google source.
  const tasksRef = useRef(allTasks);
  const projectsRef = useRef(projects.data?.projects ?? []);
  useEffect(() => { tasksRef.current = allTasks; projectsRef.current = projects.data?.projects ?? []; refetchSource("daymark"); }, [allTasks, projects.data, refetchSource]);
  const openTasks = allTasks.filter((task) => openStatuses.has(task.status));
  const scheduledTaskIds = new Set((futureBlocks.data?.timeBlocks ?? []).filter((block) => block.status === "planned" && Date.parse(block.endAt) > now.toMillis()).flatMap((block) => block.taskId ? [block.taskId] : []));
  const deadlineOf = (task: Task) => task.hardDeadline ?? task.softDeadline;
  const soonLimit = now.plus({ days: 7 }).toISODate()!;
  const buckets: Record<PanelFilter, Task[]> = {
    plan: openTasks.filter((task) => !scheduledTaskIds.has(task.id)),
    soon: openTasks.filter((task) => { const date = deadlineOf(task); return date !== null && date >= today && date <= soonLimit; }).sort((a, b) => deadlineOf(a)!.localeCompare(deadlineOf(b)!)),
    overdue: openTasks.filter((task) => { const date = deadlineOf(task); return date !== null && date < today; }).sort((a, b) => deadlineOf(a)!.localeCompare(deadlineOf(b)!)),
  };
  const query = panelQuery.trim().toLocaleLowerCase();
  const panelTasks = buckets[panelFilter].filter((task) => (!projectFilter || task.projectId === projectFilter) && (!query || task.title.toLocaleLowerCase().includes(query)));

  function togglePanel() {
    localStorage.setItem("daymark-task-panel", String(!showPanel));
    window.dispatchEvent(new Event("daymark:task-panel"));
  }

  const draggableKey = panelTasks.map((task) => task.id).join(":");
  useEffect(() => {
    if (!panelListRef.current || !draggableKey) return;
    const draggable = new Draggable(panelListRef.current, {
      itemSelector: ".panel-task",
      eventData: (element) => ({
        title: element.getAttribute("data-title") ?? "Task",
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
      if (document.querySelector('[role="dialog"]') || event.metaKey || event.ctrlKey || event.altKey) return;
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
    const refreshBlocks = () => { if (visible()) refetchSource("daymark"); };
    const refreshAll = () => { if (visible()) calendarRef.current?.getApi().refetchEvents(); };
    const refreshGoogleEvents = () => { void queryClient.invalidateQueries({ queryKey: ["google-events"] }).then(() => refetchSource("google")); };
    const interval = window.setInterval(refreshAll, GOOGLE_STALE_MS);
    window.addEventListener("focus", refreshBlocks);
    window.addEventListener("daymark:blocks-changed", refreshBlocks);
    window.addEventListener("daymark:refresh-calendar", refreshGoogleEvents);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshBlocks);
      window.removeEventListener("daymark:blocks-changed", refreshBlocks);
      window.removeEventListener("daymark:refresh-calendar", refreshGoogleEvents);
    };
  }, [queryClient, refetchSource]);

  const loadEvents = useCallback(async (info: { start: Date; end: Date; startStr: string; endStr: string }, success: (events: EventInput[]) => void, failure: (error: Error) => void) => {
    try {
      const range = new URLSearchParams({ start: DateTime.fromJSDate(info.start).setZone(timeZone).toISO()!, end: DateTime.fromJSDate(info.end).setZone(timeZone).toISO()! });
      const { timeBlocks } = await apiRequest<{ timeBlocks: TimeBlock[] }>(`/api/time-blocks?${range}`);
      const events: EventInput[] = timeBlocks.filter((block) => block.status !== "cancelled").map((block) => ({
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
        const colors = new Map(projectsRef.current.map((project) => [project.id, project.color]));
        for (const task of tasksRef.current) {
          if (!openStatuses.has(task.status)) continue;
          for (const kind of ["hard", "soft"] as const) {
            const date = kind === "hard" ? task.hardDeadline : task.softDeadline;
            if (!date || date < info.startStr.slice(0, 10) || date >= info.endStr.slice(0, 10)) continue;
            events.push({
              id: `deadline-${kind}-${task.id}`, title: task.title, start: date, end: DateTime.fromISO(date).plus({ days: 1 }).toISODate()!,
              allDay: true, editable: false, display: "list-item", classNames: ["deadline-event", `deadline-event-${kind}`],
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
  }, [showDeadlines, timeZone]);
  const eventSource = useCallback<EventSourceFunc>((info, success, failure) => { void loadEvents(info, success, failure); }, [loadEvents]);

  // Separate source: Google can be slow or down, and the calendar must never wait on it.
  const loadGoogleEvents = useCallback(async (info: { start: Date; end: Date }, success: (events: EventInput[]) => void) => {
    const events: EventInput[] = [];
    try {
      const range = new URLSearchParams({ start: DateTime.fromJSDate(info.start).setZone(timeZone).toISO()!, end: DateTime.fromJSDate(info.end).setZone(timeZone).toISO()! });
      const googleEvents = await queryClient.fetchQuery({
        queryKey: ["google-events", range.get("start"), range.get("end")],
        queryFn: async () => (await apiRequest<{ events: NormalizedGoogleEvent[] }>(`/api/google/events?${range}`)).events,
        staleTime: GOOGLE_STALE_MS,
      });
      setGoogleError(null);
      events.push(...googleEvents.map((event): EventInput => ({
        id: event.id, title: event.title, start: event.start, end: event.end, allDay: event.allDay,
        editable: false, startEditable: false, durationEditable: false,
        backgroundColor: "var(--sunken)", borderColor: event.calendarColor, textColor: "var(--muted)", classNames: ["google-event"],
        extendedProps: { kind: "google-event", htmlLink: event.htmlLink, location: event.location, calendarName: event.calendarName },
      })));
    } catch (error) {
      setGoogleError(error instanceof Error ? error.message : "Couldn't load Google events.");
      void refetchGoogleStatus();
    }
    success(events);
  }, [queryClient, refetchGoogleStatus, timeZone]);
  const googleSource = useCallback<EventSourceFunc>((info, success) => { void loadGoogleEvents(info, success); }, [loadGoogleEvents]);
  const eventSources = useMemo(() => [{ id: "daymark", events: eventSource }, { id: "google", events: googleSource }], [eventSource, googleSource]);

  function select(info: DateSelectArg) {
    const point = info.jsEvent ? { x: info.jsEvent.clientX, y: info.jsEvent.clientY } : { x: window.innerWidth / 2, y: window.innerHeight / 3 };
    setDraftTitle("");
    // A plain click selects one 15-minute slot; treat it as "start here" with the default length.
    const end = !info.allDay && info.end.getTime() - info.start.getTime() <= 15 * 60_000 ? new Date(info.start.getTime() + duration * 60_000) : info.end;
    setDraft({ start: info.start, end, allDay: info.allDay, ...point });
  }

  function closeDraft() {
    setDraft(null);
    calendarRef.current?.getApi().unselect();
  }

  /** Click an empty slot, type, Enter: a task with a block at that time (or a soft deadline on that day in month view). */
  function submitDraft(event: React.FormEvent) {
    event.preventDefault();
    if (!draft || capture.isPending) return;
    const parsed = parse(draftTitle, projects.data?.projects ?? [], ["date", "time"]);
    if (!parsed.title) return;
    const start = DateTime.fromJSDate(draft.start).setZone(timeZone);
    const minutes = Math.round((draft.end.getTime() - draft.start.getTime()) / 60_000);
    const slot = draft.allDay
      ? { date: DateTime.fromJSDate(draft.start, { zone: "utc" }).toISODate(), time: null, durationMinutes: null, dateKind: "soft" as const }
      : { date: start.toISODate(), time: start.toFormat("HH:mm"), durationMinutes: minutes };
    capture.mutate({ ...parsed, ...slot }, { onSuccess: closeDraft });
  }

  function eventClick(info: EventClickArg) {
    const props = info.event.extendedProps as { kind?: string; taskId?: string | null; blockStatus?: TimeBlock["status"]; htmlLink?: string | null; location?: string | null; calendarName?: string };
    if (props.taskId) { openTask(props.taskId); return; }
    if (props.kind === "deadline") return;
    setFocusOpen(true);
    setFocusEvent({ id: info.event.id, title: info.event.title, kind: props.kind === "google-event" ? "google-event" : "time-block", blockStatus: props.blockStatus, startAt: props.kind === "google-event" && info.event.allDay ? info.event.startStr : info.event.start?.toISOString(), endAt: info.event.end?.toISOString(), htmlLink: props.htmlLink, location: props.location, calendarName: props.calendarName, allDay: info.event.allDay });
  }

  /** Ticking a block finishes that session; when it's the task's last planned block, the task is done too. */
  function toggleBlock(event: EventApi) {
    const taskId = event.extendedProps.taskId as string | null;
    const completing = event.extendedProps.blockStatus !== "completed";
    const paint = (status: TimeBlock["status"]) => {
      event.setExtendedProp("blockStatus", status);
      event.setProp("classNames", ["daymark-time-block", ...(status === "completed" ? ["is-completed"] : [])]);
    };
    paint(completing ? "completed" : "planned");
    const task = taskId ? allTasks.find((item) => item.id === taskId) : undefined;
    const otherPlanned = (futureBlocks.data?.timeBlocks ?? []).some((block) => block.taskId === taskId && block.id !== event.id && block.status === "planned" && Date.parse(block.endAt) > Date.now());
    const finishTask = completing && task && openStatuses.has(task.status) && !otherPlanned;
    updateBlock.mutate({ id: event.id, status: completing ? "completed" : "planned" }, {
      onSuccess: () => refetchSource("daymark"),
      onError: () => paint(completing ? "planned" : "completed"),
    });
    if (finishTask && task) {
      updateTask.mutate({ id: task.id, status: "done" });
      toast(`Done: ${task.title}`, { description: task.recurrence ? "The next one is on its way." : undefined, action: { label: "Undo", onClick: () => {
        updateTask.mutate({ id: task.id, status: task.status });
        updateBlock.mutate({ id: event.id, status: "planned" }, { onSuccess: () => refetchSource("daymark") });
      } } });
    }
  }

  function moveBlock(info: EventDropArg | EventResizeDoneArg) {
    if (!info.event.start || !info.event.end) { info.revert(); return; }
    // The event is already where it was dropped; only roll back if saving fails.
    updateBlock.mutate({ id: info.event.id, startAt: info.event.start.toISOString(), endAt: info.event.end.toISOString() }, { onError: () => info.revert() });
  }

  function eventReceive(info: EventReceiveArg) {
    const taskId = String(info.event.extendedProps.taskId ?? "");
    const task = allTasks.find((item) => item.id === taskId);
    const start = info.event.start;
    info.event.remove();
    if (!task || !start) return;
    const end = info.event.end ?? new Date(start.getTime() + getDefaultDuration(task.estimatedMinutes, duration) * 60_000);
    void apiRequest<{ timeBlock: TimeBlock }>("/api/time-blocks", { method: "POST", body: JSON.stringify({ taskId: task.id, title: task.title, startAt: start.toISOString(), endAt: end.toISOString(), idempotencyKey: crypto.randomUUID() }) })
      .then(({ timeBlock }) => {
        refetchSource("daymark");
        void queryClient.invalidateQueries({ queryKey: ["time-blocks"] });
        toast("Scheduled", { action: { label: "Undo", onClick: () => removeBlock.mutate(timeBlock.id) } });
      })
      .catch((error: Error) => toast.error(error.message));
  }

  function changeView(next: string) { setView(next); calendarRef.current?.getApi().changeView(next); }

  const loadError = settings.isError || projects.isError || tasks.isError || futureBlocks.isError;
  if (loadError) return <main className="page-content"><ErrorState message="Could not load your calendar." onRetry={() => void Promise.all([settings.refetch(), projects.refetch(), tasks.refetch(), futureBlocks.refetch()])} /></main>;
  if (settings.isPending || projects.isPending || tasks.isPending || futureBlocks.isPending) return <main className="page-content"><Skeleton /></main>;

  const filters: [PanelFilter, string][] = [["plan", "To plan"], ["soon", "Due soon"], ["overdue", "Overdue"]];
  return <>
    <header className="calendar-header">
      <div className="calendar-range-controls">
        <button className="icon-button" aria-label="Previous" onClick={() => calendarRef.current?.getApi().prev()}><ChevronLeft size={16} /></button>
        <button className="secondary-button calendar-today" onClick={() => calendarRef.current?.getApi().today()}>Today</button>
        <button className="icon-button" aria-label="Next" onClick={() => calendarRef.current?.getApi().next()}><ChevronRight size={16} /></button>
        <h1 className="calendar-range-title">{rangeTitle}</h1>
      </div>
      <div className="calendar-actions">
        <div className="calendar-view-switcher segmented" aria-label="Calendar view" style={{ "--segments": 4, "--active": Math.max(0, viewOrder.indexOf(view)) } as React.CSSProperties}>{[["timeGridDay", "Day"], ["timeGridWeek", "Week"], ["dayGridMonth", "Month"], ["listWeek", "List"]].map(([id, label]) => <button key={id} className={view === id ? "is-active" : ""} onClick={() => changeView(id)}>{label}</button>)}</div>
        <label className="calendar-toggle"><input type="checkbox" checked={showDeadlines} onChange={(event) => setShowDeadlines(event.target.checked)} />Deadlines</label>
        <button className="text-button calendar-refresh" onClick={() => { void googleStatus.refetch(); void queryClient.invalidateQueries({ queryKey: ["google-events"] }).then(() => calendarRef.current?.getApi().refetchEvents()); }}>Refresh</button>
        <button className="icon-button" aria-label={showPanel ? "Hide tasks" : "Show tasks"} title={showPanel ? "Hide tasks" : "Show tasks"} onClick={togglePanel}>{showPanel ? <PanelRightClose size={16} /> : <PanelRightOpen size={16} />}</button>
      </div>
    </header>
    <main className="calendar-workspace">
      {(googleError || googleStatus.data?.status === "needs_reauth") && <div className="google-calendar-error" role="status">{googleError ?? "Google Calendar isn’t connected."}<button className="text-button" onClick={() => void signIn("google", { callbackUrl: "/calendar" })}>Connect Google Calendar</button></div>}
      <UnfinishedBanner timeZone={timeZone} onChanged={() => refetchSource("daymark")} />
      <div className="calendar-layout" data-panel={showPanel}>
        <div className="calendar-grid-wrap" ref={gridRef}><FullCalendar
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
          scrollTime={`${String(Math.max(6, now.hour - 1)).padStart(2, "0")}:00:00`}
          height="100%"
          editable
          eventResizableFromStart
          selectable
          selectMirror
          selectLongPressDelay={300}
          eventSources={eventSources}
          headerToolbar={false}
          progressiveEventRendering
          datesSet={(info: DatesSetArg) => { setRangeTitle(info.view.title); setView(info.view.type); }}
          select={select}
          eventClick={eventClick}
          eventDrop={moveBlock}
          eventResize={moveBlock}
          eventReceive={eventReceive}
          eventAllow={(dropInfo, draggedEvent) => !draggedEvent?.extendedProps.kind || draggedEvent.extendedProps.kind === "time-block" ? !dropInfo.allDay : false}
          eventContent={(arg) => {
            const kind = arg.event.extendedProps.kind;
            const done = arg.event.extendedProps.blockStatus === "completed";
            return <div className="calendar-event-content">
              {kind === "time-block" && <button type="button" className="block-check" role="checkbox" aria-checked={done} aria-label={`${done ? "Mark not done" : "Mark done"}: ${arg.event.title}`} onMouseDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); toggleBlock(arg.event); }}>{done && <Check size={10} strokeWidth={3} />}</button>}
              {kind === "deadline" && <span className={`deadline-glyph deadline-glyph-${arg.event.extendedProps.deadlineKind}`} aria-hidden="true">{arg.event.extendedProps.deadlineKind === "hard" ? "⚑" : "⚐"}</span>}
              {kind === "google-event" && <span className="google-event-glyph" aria-hidden="true">G</span>}
              <span className="calendar-event-title">{arg.event.title}</span>
              {kind === "time-block" && arg.timeText && <span className="calendar-event-time">{arg.timeText}</span>}
            </div>;
          }}
        /></div>
        {showPanel && <aside className="task-panel" aria-label="Tasks">
          <CaptureInput className="panel-capture" />
          <div className="panel-filters segmented" role="tablist" aria-label="Which tasks" style={{ "--segments": 3, "--active": filters.findIndex(([id]) => id === panelFilter) } as React.CSSProperties}>
            {filters.map(([id, label]) => <button key={id} role="tab" aria-selected={panelFilter === id} className={panelFilter === id ? "is-active" : ""} onClick={() => setPanelFilter(id)}>{label}<span>{buckets[id].length}</span></button>)}
          </div>
          <div className="panel-search">
            <input aria-label="Search tasks" placeholder="Search" value={panelQuery} onChange={(event) => setPanelQuery(event.target.value)} />
            <select aria-label="Filter by project" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}><option value="">All projects</option>{projects.data.projects.filter((project) => project.status !== "archived").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
          </div>
          <div className="panel-list" ref={panelListRef}>
            {panelTasks.length ? panelTasks.map((task) => {
              const project = projects.data.projects.find((item) => item.id === task.projectId);
              return <div className="panel-task" key={task.id} data-task-id={task.id} data-title={task.title} data-duration={getDefaultDuration(task.estimatedMinutes, duration)} style={project ? { "--project": project.color } as React.CSSProperties : undefined}>
                <TaskCheckbox checked={false} onChange={() => updateTask.mutate({ id: task.id, status: "done" })} label={`Complete ${task.title}`} />
                <button className="panel-task-title" onClick={() => openTask(task.id)} title={task.title}>{task.title}{task.recurrence && <Repeat size={11} aria-label="Repeats" />}</button>
                {task.hardDeadline ? <DeadlineLabel date={task.hardDeadline} kind="hard" timezone={timeZone} /> : task.softDeadline ? <DeadlineLabel date={task.softDeadline} kind="soft" timezone={timeZone} /> : null}
                <small>{task.estimatedMinutes ? `${task.estimatedMinutes}m` : ""}</small>
                <button className="icon-button panel-task-slot" aria-label={`Find a slot for ${task.title}`} title="Find me a slot" disabled={bookSlot.isPending} onClick={() => bookSlot.mutate(task)}><Zap size={14} /></button>
              </div>;
            }) : <p className="muted-copy panel-empty">{panelFilter === "plan" ? "Everything is scheduled." : panelFilter === "soon" ? "Nothing due this week." : "Nothing overdue."}</p>}
          </div>
          <p className="panel-hint">Drag a task onto the calendar, or press <Zap size={11} /> to book the next free slot.</p>
        </aside>}
      </div>
    </main>

    {draft && <form className="slot-create" onSubmit={submitDraft} style={{ left: Math.min(draft.x, window.innerWidth - 300), top: Math.min(draft.y, window.innerHeight - 90) }}>
      <span>{draft.allDay ? DateTime.fromJSDate(draft.start, { zone: "utc" }).toFormat("ccc d LLL") : `${DateTime.fromJSDate(draft.start).setZone(timeZone).toFormat(`ccc d LLL, ${timeFormat}`)}–${DateTime.fromJSDate(draft.end).setZone(timeZone).toFormat(timeFormat)}`}</span>
      <input autoFocus value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder={draft.allDay ? "Task due this day" : "What are you doing?"} aria-label="New task title" maxLength={500}
        onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); closeDraft(); } }}
        onBlur={() => { if (!draftTitle.trim()) closeDraft(); }} />
    </form>}

    <Dialog open={focusOpen} onOpenChange={setFocusOpen}><DialogContent aria-describedby="event-description">
      <DialogTitle className="dialog-title">{focusEvent?.title}</DialogTitle>
      <DialogDescription id="event-description" className="dialog-description">{focusEvent?.startAt ? focusEvent.allDay ? `${DateTime.fromISO(focusEvent.startAt, { zone: timeZone }).toFormat("cccc, LLL d")} · All day` : `${DateTime.fromISO(focusEvent.startAt).setZone(timeZone).toFormat(`cccc, LLL d · ${timeFormat}`)}–${DateTime.fromISO(focusEvent.endAt ?? focusEvent.startAt).setZone(timeZone).toFormat(timeFormat)}` : ""}</DialogDescription>
      {focusEvent?.kind === "google-event" ? <div className="google-event-detail"><p>{focusEvent.calendarName}</p>{focusEvent.location && <p>{focusEvent.location}</p>}{focusEvent.htmlLink && <a className="text-button" href={focusEvent.htmlLink} target="_blank" rel="noreferrer">Open in Google Calendar</a>}</div>
        : <div className="calendar-event-actions"><button className="danger-button" onClick={() => { if (focusEvent) removeBlock.mutate(focusEvent.id, { onSuccess: () => setFocusOpen(false) }); }}><Trash2 size={14} />Remove block</button></div>}
    </DialogContent></Dialog>
  </>;
}

/** Planned blocks from the last week that ended without being ticked off. */
function UnfinishedBanner({ timeZone, onChanged }: { timeZone: string; onChanged: () => void }) {
  const queryClient = useQueryClient();
  const startOfToday = DateTime.now().setZone(timeZone).startOf("day");
  const past = useTimeBlocks(startOfToday.minus({ days: 7 }).toUTC().toISO()!, startOfToday.toUTC().toISO()!);
  const [busy, setBusy] = useState(false);
  const unfinished = (past.data?.timeBlocks ?? []).filter((block) => block.status === "planned" && Date.parse(block.endAt) <= startOfToday.toMillis());
  if (!unfinished.length) return null;

  async function run(action: "today" | "completed" | "cancelled") {
    setBusy(true);
    try {
      if (action === "today") {
        const from = DateTime.now().setZone(timeZone);
        const { busy: taken } = await loadBusy(queryClient, from, 0);
        let moved = 0;
        for (const block of unfinished) {
          const minutes = (Date.parse(block.endAt) - Date.parse(block.startAt)) / 60_000;
          const slot = findSlot(taken, { from, durationMinutes: minutes, zone: timeZone, days: 1 });
          if (!slot) continue;
          await apiRequest(`/api/time-blocks/${block.id}`, { method: "PATCH", body: JSON.stringify({ startAt: slot.start.toISO(), endAt: slot.end.toISO() }) });
          taken.push({ start: slot.start.toMillis(), end: slot.end.toMillis() });
          moved += 1;
        }
        toast(moved === unfinished.length ? `Moved ${moved} to today` : `Moved ${moved} of ${unfinished.length}; today is full for the rest`);
      } else {
        await Promise.all(unfinished.map((block) => apiRequest(`/api/time-blocks/${block.id}`, { method: "PATCH", body: JSON.stringify({ status: action }) })));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update those blocks.");
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["time-blocks"] });
      onChanged();
      setBusy(false);
    }
  }

  const count = unfinished.length;
  return <div className="unfinished-banner" role="status">
    <span><strong>{count} unfinished block{count === 1 ? "" : "s"}</strong> from earlier this week.</span>
    <button className="secondary-button" disabled={busy} onClick={() => void run("today")}>Move to today</button>
    <button className="text-button" disabled={busy} onClick={() => void run("completed")}>They’re done</button>
    <button className="text-button" disabled={busy} onClick={() => void run("cancelled")}>Clear</button>
  </div>;
}

export default function CalendarPage() {
  return <Suspense fallback={<main className="page-content"><Skeleton /></main>}><CalendarScreen /></Suspense>;
}
