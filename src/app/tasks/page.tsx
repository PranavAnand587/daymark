"use client";

import { useInfiniteTasks } from "@/hooks/use-tasks";
import { TaskRow } from "@/components/task/task-row";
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
      <div className="task-filters">
        <input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Filter tasks" aria-label="Filter tasks" />
        <select value={projectId} onChange={(event) => setProjectId(event.target.value)} aria-label="Filter by project"><option value="">All projects</option>{projects.data?.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
        <select value={priority} onChange={(event) => setPriority(event.target.value)} aria-label="Filter by priority"><option value="">All priorities</option><option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="none">None</option></select>
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status"><option value="">Open tasks</option><option value="inbox">Inbox</option><option value="next">Next</option><option value="in_progress">In progress</option><option value="waiting">Waiting</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select>
        <select value={groupBy} onChange={(event) => setGroupBy(event.target.value)} aria-label="Group tasks by"><option value="none">No grouping</option><option value="project">Project</option><option value="status">Status</option><option value="priority">Priority</option></select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)} aria-label="Sort tasks"><option value="created">Recently added</option><option value="deadline">Deadline</option><option value="priority">Priority</option><option value="title">Title</option></select>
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
