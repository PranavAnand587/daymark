"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { EmptyState } from "@/components/task/empty-state";
import { ProjectDot } from "@/components/task/project-dot";
import { useCreateProject, useProjects } from "@/hooks/use-projects";

export default function ProjectsPage() {
  const [name, setName] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const query = useProjects();
  const create = useCreateProject();
  function submit(event: FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value || create.isPending) return;
    create.mutate(value, { onSuccess: () => setName("") });
  }
  return <>
    <header className="page-header"><h1 className="page-title">Projects</h1></header>
    <main className="page-content">
      <form className="quick-add" onSubmit={submit}><input value={name} onChange={(event) => setName(event.target.value)} placeholder="New project" aria-label="New project name" maxLength={120} /><button type="submit" disabled={!name.trim() || create.isPending}>Add project</button></form>
      {query.isPending ? <Skeleton rows={4} /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : query.data.projects.length ? <div className="project-list">
          {query.data.projects.filter((project) => project.status !== "archived").map((project) => <Link className="project-row" href={`/projects/${project.id}`} key={project.id}>
            <ProjectDot color={project.color} label={project.name} /><span className="project-name">{project.name}</span><span className="project-progress">{project.progress.done}/{project.progress.total}</span><span className="progress-track"><span style={{ width: `${project.progress.percent}%`, background: project.color }} /></span>{project.nextHardDeadline && <time className="project-date">Due {project.nextHardDeadline}</time>}{project.targetDate && <time className="project-date">Target {project.targetDate}</time>}
          </Link>)}
          {query.data.projects.some((project) => project.status === "archived") && <><button className="archived-projects-toggle" onClick={() => setShowArchived((value) => !value)}>Archived <span>{query.data.projects.filter((project) => project.status === "archived").length}</span></button>{showArchived && query.data.projects.filter((project) => project.status === "archived").map((project) => <Link className="project-row archived-project-row" href={`/projects/${project.id}`} key={project.id}><ProjectDot color={project.color} label={project.name} /><span className="project-name">{project.name}</span><span className="project-progress">{project.progress.done}/{project.progress.total}</span><span className="progress-track"><span style={{ width: `${project.progress.percent}%`, background: project.color }} /></span></Link>)}</>}
        </div> : <EmptyState title="No projects yet." description="Create a project when a task needs a larger home." />}
    </main>
  </>;
}
