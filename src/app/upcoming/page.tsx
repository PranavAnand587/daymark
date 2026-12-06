"use client";

import { DateTime } from "luxon";
import { useState } from "react";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { TaskRow } from "@/components/task/task-row";
import { FilterChip, priorityOptions, statusOptions } from "@/components/task/filter-chip";
import { useProjects } from "@/hooks/use-projects";
import { useSettings } from "@/hooks/use-settings";
import { useTags } from "@/hooks/use-tags";
import { useInfiniteTasks, type Task } from "@/hooks/use-tasks";
import { getDeadlineGroup, type DeadlineGroup } from "@/lib/dates";
import { useUIStore } from "@/stores/ui-store";

const groups: DeadlineGroup[] = ["Overdue", "Today", "Tomorrow", "This week", "Next week", "Later"];

export default function UpcomingPage() {
  const [projectId, setProjectId] = useState("");
  const [priority, setPriority] = useState("");
  const [status, setStatus] = useState("");
  const [tagId, setTagId] = useState("");
  const projects = useProjects();
  const tags = useTags();
  const settings = useSettings();
  const query = useInfiniteTasks({ view: "upcoming", projectId: projectId || undefined, priority: priority || undefined, status: status || undefined, tagId: tagId || undefined });
  const openTask = useUIStore((state) => state.openTask);
  const timezone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const today = DateTime.now().setZone(timezone).toISODate()!;
  const grouped = new Map<DeadlineGroup, Task[]>();
  for (const group of groups) grouped.set(group, []);
  for (const task of query.data?.pages.flatMap((page) => page.items) ?? []) {
    if (["done", "cancelled"].includes(task.status) && !status) continue;
    const classification = getDeadlineGroup(task, today, timezone, settings.data?.settings.weekStart ?? 1);
    if (classification) grouped.get(classification.group)?.push(task);
  }
  for (const tasks of grouped.values()) tasks.sort((a, b) => (a.hardDeadline ?? a.softDeadline ?? "").localeCompare(b.hardDeadline ?? b.softDeadline ?? ""));
  const hasVisibleTasks = [...grouped.values()].some((tasks) => tasks.length > 0);

  return <>
    <header className="page-header"><h1 className="page-title">Upcoming</h1><span>{DateTime.fromISO(today, { zone: timezone }).toFormat("cccc, LLLL d")}</span></header>
    <main className="page-content">
      <div className="filter-bar" role="group" aria-label="Upcoming task filters">
        <div className="filter-group">
          <FilterChip label="Project" value={projectId} onChange={setProjectId} options={[["", "All"], ...(projects.data?.projects.map((project): [string, string] => [project.id, project.name]) ?? [])]} />
          <FilterChip label="Priority" value={priority} onChange={setPriority} options={priorityOptions} />
          <FilterChip label="Status" value={status} onChange={setStatus} options={statusOptions} />
          <FilterChip label="Tag" value={tagId} onChange={setTagId} options={[["", "Any"], ...(tags.data?.tags.map((tag): [string, string] => [tag.id, tag.name]) ?? [])]} />
          {(projectId || priority || status || tagId) && <button className="filter-clear" onClick={() => { setProjectId(""); setPriority(""); setStatus(""); setTagId(""); }}>Clear</button>}
        </div>
      </div>
      {query.isPending ? <Skeleton /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : <>
        {groups.map((group) => {
          const tasks = grouped.get(group) ?? [];
          if (!tasks.length) return null;
          return <section className="task-group" key={group}><h2>{group}</h2><div className="task-list">{tasks.map((task) => <TaskRow key={task.id} task={task} onOpen={() => openTask(task.id)} />)}</div></section>;
        })}
        {query.hasNextPage && <button className="load-more" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{query.isFetchingNextPage ? "Loading…" : "Load more"}</button>}
        {!hasVisibleTasks && <EmptyState title="Nothing coming up." description="Tasks with hard or soft deadlines will appear here." />}
      </>}
    </main>
  </>;
}
