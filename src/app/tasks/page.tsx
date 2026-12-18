"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DateTime } from "luxon";
import { Search, X } from "lucide-react";
import { useInfiniteTasks, type Task } from "@/hooks/use-tasks";
import { useProjects } from "@/hooks/use-projects";
import { useSettings } from "@/hooks/use-settings";
import { useTags } from "@/hooks/use-tags";
import { TaskRow } from "@/components/task/task-row";
import { CaptureInput } from "@/components/task/capture-input";
import { FilterChip, priorityOptions } from "@/components/task/filter-chip";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { getDeadlineGroup, type DeadlineGroup } from "@/lib/dates";
import { useUIStore } from "@/stores/ui-store";

const views = [["all", "All"], ["inbox", "Inbox"], ["today", "Today"], ["upcoming", "Upcoming"], ["done", "Done"]] as const;
type View = (typeof views)[number][0];
const deadlineGroups: DeadlineGroup[] = ["Overdue", "Today", "Tomorrow", "This week", "Next week", "Later"];
const priorityRank = { none: 0, low: 1, medium: 2, high: 3, urgent: 4 };
const emptyCopy: Record<View, [string, string]> = {
  all: ["No open tasks.", "Add one above, or press Q anywhere."],
  inbox: ["Inbox is empty.", "Tasks with no project land here."],
  today: ["Nothing due today.", "Overdue and due-today tasks show up here."],
  upcoming: ["Nothing coming up.", "Tasks with a hard or soft deadline show up here."],
  done: ["Nothing finished yet.", "Completed tasks show up here."],
};

function TasksScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const view = (views.some(([id]) => id === params.get("view")) ? params.get("view") : "all") as View;
  const projectId = params.get("projectId") ?? "";
  const tagId = params.get("tagId") ?? "";
  const [priority, setPriority] = useState("");
  const [queryText, setQueryText] = useState("");
  const [groupBy, setGroupBy] = useState("none");
  const [sortBy, setSortBy] = useState("created");
  const projects = useProjects();
  const tags = useTags();
  const settings = useSettings();
  const openTask = useUIStore((state) => state.openTask);
  const query = useInfiniteTasks({
    view: view === "done" ? "all" : view,
    status: view === "done" ? "done" : undefined,
    projectId: projectId || undefined, tagId: tagId || undefined, priority: priority || undefined, q: queryText.trim() || undefined,
  });
  const timezone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const today = DateTime.now().setZone(timezone).toISODate()!;

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`);
  }

  const visible = (query.data?.pages.flatMap((page) => page.items) ?? [])
    .filter((task) => !task.parentId && (view === "done" ? task.status === "done" : !["done", "cancelled"].includes(task.status)));
  const sorted = [...visible].sort((a, b) => sortBy === "title" ? a.title.localeCompare(b.title)
    : sortBy === "deadline" ? (a.hardDeadline ?? a.softDeadline ?? "9999").localeCompare(b.hardDeadline ?? b.softDeadline ?? "9999")
      : sortBy === "priority" ? priorityRank[b.priority] - priorityRank[a.priority]
        : view === "done" ? (b.completedAt ?? "").localeCompare(a.completedAt ?? "") : b.createdAt.localeCompare(a.createdAt));
  const groups = new Map<string, Task[]>();
  if (view === "upcoming" || view === "today") for (const group of deadlineGroups) groups.set(group, []);
  for (const task of sorted) {
    const group = view === "upcoming" || view === "today" ? getDeadlineGroup(task, today, timezone, settings.data?.settings.weekStart ?? 1)?.group ?? "Later"
      : groupBy === "project" ? projects.data?.projects.find((project) => project.id === task.projectId)?.name ?? "No project"
        : groupBy === "priority" ? task.priority[0].toUpperCase() + task.priority.slice(1) : "";
    groups.set(group, [...(groups.get(group) ?? []), task]);
  }
  const grouped = view === "upcoming" || view === "today" || groupBy !== "none";
  const filtersOn = Boolean(projectId || tagId || priority || queryText);

  return <>
    <header className="page-header"><h1 className="page-title">Tasks</h1></header>
    <main className="page-content">
      <CaptureInput className="tasks-capture" />
      <div className="tasks-views segmented" role="tablist" aria-label="Which tasks" style={{ "--segments": views.length, "--active": views.findIndex(([id]) => id === view) } as React.CSSProperties}>
        {views.map(([id, label]) => <button key={id} role="tab" aria-selected={view === id} className={view === id ? "is-active" : ""} onClick={() => setParam("view", id === "all" ? "" : id)}>{label}</button>)}
      </div>
      <div className="task-toolbar">
        <label className="filter-search"><Search size={15} aria-hidden="true" /><input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Search tasks" aria-label="Search tasks" />{queryText && <button className="filter-search-clear" onClick={() => setQueryText("")} aria-label="Clear search"><X size={14} /></button>}</label>
        <div className="filter-bar">
          <div className="filter-group" role="group" aria-label="Filters">
            <FilterChip label="Project" value={projectId} onChange={(value) => setParam("projectId", value)} options={[["", "All"], ...(projects.data?.projects.map((project): [string, string] => [project.id, project.name]) ?? [])]} />
            <FilterChip label="Priority" value={priority} onChange={setPriority} options={priorityOptions} />
            {Boolean(tags.data?.tags.length) && <FilterChip label="Tag" value={tagId} onChange={(value) => setParam("tagId", value)} options={[["", "Any"], ...(tags.data?.tags.map((tag): [string, string] => [tag.id, tag.name]) ?? [])]} />}
            {filtersOn && <button className="filter-clear" onClick={() => { setPriority(""); setQueryText(""); router.replace(view === "all" ? pathname : `${pathname}?view=${view}`); }}>Clear</button>}
          </div>
          {view !== "upcoming" && view !== "today" && <div className="filter-group" role="group" aria-label="Display">
            <FilterChip label="Group" value={groupBy} defaultValue="none" onChange={setGroupBy} options={[["none", "None"], ["project", "Project"], ["priority", "Priority"]]} />
            <FilterChip label="Sort" value={sortBy} defaultValue="created" onChange={setSortBy} options={[["created", view === "done" ? "Recently done" : "Recently added"], ["deadline", "Deadline"], ["priority", "Priority"], ["title", "Title"]]} />
          </div>}
        </div>
      </div>
      {query.isPending ? <Skeleton /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : sorted.length ? <div className="task-groups">
          {[...groups].filter(([, items]) => items.length).map(([group, items]) => <section key={group || "all"} className="task-group">{grouped && <h2>{group}</h2>}<div className="task-list">{items.map((task) => <TaskRow key={task.id} task={task} onOpen={() => openTask(task.id)} />)}</div></section>)}
          {query.hasNextPage && <button className="load-more" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? "Loading…" : "Load more"}</button>}
        </div>
          : <EmptyState title={filtersOn ? "No tasks match." : emptyCopy[view][0]} description={filtersOn ? "Try clearing the filters." : emptyCopy[view][1]} />}
    </main>
  </>;
}

export default function TasksPage() {
  return <Suspense fallback={<main className="page-content"><Skeleton /></main>}><TasksScreen /></Suspense>;
}
