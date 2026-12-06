"use client";

import { useInfiniteTasks } from "@/hooks/use-tasks";
import { Search, X } from "lucide-react";
import { TaskRow } from "@/components/task/task-row";
import { FilterChip, priorityOptions, statusOptions } from "@/components/task/filter-chip";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { useUIStore } from "@/stores/ui-store";
import { useProjects } from "@/hooks/use-projects";
import { useState } from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

function TasksScreen() {
  const searchParams = useSearchParams();
  const tagId = searchParams.get("tagId") ?? undefined;
  const [projectId, setProjectId] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [queryText, setQueryText] = useState("");
  const [groupBy, setGroupBy] = useState("none");
  const [sortBy, setSortBy] = useState("created");
  const projects = useProjects();
  const query = useInfiniteTasks({ view: "all", projectId: projectId || undefined, priority: priority || undefined, status: status || undefined, q: queryText.trim() || undefined, tagId });
  const openTask = useUIStore((state) => state.openTask);
  const allTasks = query.data?.pages.flatMap((page) => page.items) ?? [];
  const visibleTasks = allTasks.filter((task) => (status || !["done", "cancelled"].includes(task.status)) && !task.parentId);
  const priorityRank = { none: 0, low: 1, medium: 2, high: 3, urgent: 4 };
  const sortedTasks = [...visibleTasks].sort((a, b) => sortBy === "title" ? a.title.localeCompare(b.title) : sortBy === "deadline" ? (a.hardDeadline ?? a.softDeadline ?? "9999").localeCompare(b.hardDeadline ?? b.softDeadline ?? "9999") : sortBy === "priority" ? priorityRank[b.priority] - priorityRank[a.priority] : b.createdAt.localeCompare(a.createdAt));
  const groups = new Map<string, typeof sortedTasks>();
  for (const task of sortedTasks) {
    const group = groupBy === "project" ? projects.data?.projects.find((project) => project.id === task.projectId)?.name ?? "No project"
      : groupBy === "status" ? task.status.replaceAll("_", " ")
        : groupBy === "priority" ? task.priority : "Tasks";
    groups.set(group, [...(groups.get(group) ?? []), task]);
  }
  return <>
    <header className="page-header"><h1 className="page-title">All tasks</h1></header>
    <main className="page-content">
      <div className="task-toolbar">
        <label className="filter-search"><Search size={15} aria-hidden="true" /><input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Search tasks" aria-label="Search tasks" />{queryText && <button className="filter-search-clear" onClick={() => setQueryText("")} aria-label="Clear search"><X size={14} /></button>}</label>
        <div className="filter-bar">
          <div className="filter-group" role="group" aria-label="Filters">
            <FilterChip label="Project" value={projectId} onChange={setProjectId} options={[["", "All"], ...(projects.data?.projects.map((project): [string, string] => [project.id, project.name]) ?? [])]} />
            <FilterChip label="Priority" value={priority} onChange={setPriority} options={priorityOptions} />
            <FilterChip label="Status" value={status} onChange={setStatus} options={statusOptions} />
            {(projectId || priority || status || queryText) && <button className="filter-clear" onClick={() => { setProjectId(""); setPriority(""); setStatus(""); setQueryText(""); }}>Clear</button>}
          </div>
          <div className="filter-group" role="group" aria-label="Display">
            <FilterChip label="Group" value={groupBy} defaultValue="none" onChange={setGroupBy} options={[["none", "None"], ["project", "Project"], ["status", "Status"], ["priority", "Priority"]]} />
            <FilterChip label="Sort" value={sortBy} defaultValue="created" onChange={setSortBy} options={[["created", "Recently added"], ["deadline", "Deadline"], ["priority", "Priority"], ["title", "Title"]]} />
          </div>
        </div>
      </div>
      {query.isPending ? <Skeleton /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : sortedTasks.length ? <div className="task-groups">{[...groups].map(([group, items]) => <section key={group} className="task-group">{groupBy !== "none" && <h2>{group}</h2>}<div className="task-list">{items.map((task) => <TaskRow key={task.id} task={task} onOpen={() => openTask(task.id)} />)}</div></section>)}{query.hasNextPage && <button className="load-more" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? "Loading…" : "Load more"}</button>}</div>
          : <EmptyState title="No tasks yet." description="New tasks without a project start in your inbox." />}
    </main>
  </>;
}

export default function TasksPage() {
  return <Suspense fallback={<main className="page-content"><Skeleton /></main>}><TasksScreen /></Suspense>;
}
