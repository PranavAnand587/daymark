"use client";

import { type FormEvent, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { useParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { EmptyState } from "@/components/task/empty-state";
import { DeadlineLabel } from "@/components/task/deadline-label";
import { ProjectDot } from "@/components/task/project-dot";
import { useCreateTask, useTasks } from "@/hooks/use-tasks";
import { TaskRow } from "@/components/task/task-row";
import { useDeleteProject, useProject, useUpdateProject } from "@/hooks/use-projects";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { Trash2 } from "lucide-react";
import { useCreateNote, useNotes } from "@/hooks/use-notes";
import { projectPalette } from "@/lib/palette";
import { useUIStore } from "@/stores/ui-store";
import { ProjectCalendar } from "@/components/project/project-calendar";

function deleteSummary(taskCount: string | null, noteCount: number | null) {
  const parts = [];
  if (taskCount && taskCount !== "0") parts.push(`Its ${taskCount} task${taskCount === "1" ? "" : "s"} will be kept and moved out of the project.`);
  if (noteCount) parts.push(`Its ${noteCount} note${noteCount === 1 ? "" : "s"} will be deleted.`);
  parts.push("This can’t be undone.");
  return parts.join(" ");
}

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const project = useProject(id);
  const tasks = useTasks({ projectId: id, limit: "100" });
  const notes = useNotes({ projectId: id });
  const update = useUpdateProject();
  const createTask = useCreateTask();
  const createNote = useCreateNote();
  const openTask = useUIStore((state) => state.openTask);
  const [name, setName] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [newTask, setNewTask] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useDeleteProject();

  if (project.isPending) return <main className="page-content"><Skeleton rows={6} /></main>;
  if (project.isError) return <main className="page-content"><ErrorState message={project.error.message} onRetry={() => void project.refetch()} /></main>;

  const item = project.data.project;
  function addTask(event: FormEvent) {
    event.preventDefault();
    const title = newTask.trim();
    if (!title) return;
    createTask.mutate({ title, projectId: id }, { onSuccess: () => setNewTask("") });
  }

  function addNote() {
    createNote.mutate({ title: "Untitled note", content: "", projectId: id }, { onSuccess: ({ note }) => router.push(`/notes?id=${note.id}`) });
  }

  return <>
    <header className="project-detail-header">
      <div><ProjectDot color={item.color} label={item.name} /><input aria-label="Project name" value={name ?? item.name} onChange={(event) => setName(event.target.value)} onBlur={() => name !== null && update.mutate({ id, name: name.trim() || item.name })} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} /></div>
      <label>Status<select value={item.status} onChange={(event) => update.mutate({ id, status: event.target.value as typeof item.status })}><option value="active">Active</option><option value="on_hold">On hold</option><option value="completed">Completed</option><option value="archived">Archived</option></select></label>
      <label>Target date<input type="date" value={item.targetDate ?? ""} onChange={(event) => update.mutate({ id, targetDate: event.target.value || null })} /></label>
      <label className="project-color-field">Color<select value={item.color} onChange={(event) => update.mutate({ id, color: event.target.value })}>{projectPalette.map((color) => <option key={color.name} value={color.light}>{color.name}</option>)}</select></label>
      <button className="icon-button danger-icon-button" aria-label="Delete project" title="Delete project" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /></button>
    </header>
    <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title={`Delete “${item.name}”?`} confirmLabel={remove.isPending ? "Deleting…" : "Delete project"} description={deleteSummary(tasks.data ? `${tasks.data.items.length}${tasks.data.nextCursor ? "+" : ""}` : null, notes.data?.notes.length ?? null)} onConfirm={() => remove.mutate(id, { onSuccess: () => { setConfirmDelete(false); router.push("/projects"); } })} />
    <main className="page-content project-detail-content">
      <Tabs.Root defaultValue="overview">
        <Tabs.List className="tabs-list" aria-label="Project sections"><Tabs.Trigger value="overview">Overview</Tabs.Trigger><Tabs.Trigger value="tasks">Tasks</Tabs.Trigger><Tabs.Trigger value="notes">Notes</Tabs.Trigger><Tabs.Trigger value="calendar">Calendar</Tabs.Trigger></Tabs.List>
        <Tabs.Content value="overview" className="project-overview">
          <div className="project-progress-summary"><span>{project.data.progress.done} of {project.data.progress.total} complete</span><span>{project.data.progress.percent}%</span><div className="progress-track"><span style={{ width: `${project.data.progress.percent}%`, background: item.color }} /></div></div>
          <section className="project-section"><h2>Description</h2><textarea value={description ?? item.description ?? ""} onChange={(event) => setDescription(event.target.value)} onBlur={(event) => description !== null && update.mutate({ id, description: event.target.value })} placeholder="Add a project description" /></section>
          <section className="project-section"><h2>Upcoming deadlines</h2>{project.data.upcomingDeadlines.length ? project.data.upcomingDeadlines.map((task) => <button className="project-deadline-row" key={task.id} onClick={() => openTask(task.id)}><span>{task.title}</span>{task.hardDeadline ? <DeadlineLabel date={task.hardDeadline} kind="hard" /> : <DeadlineLabel date={task.softDeadline} kind="soft" />}</button>) : <p className="muted-copy">No upcoming deadlines.</p>}</section>
          <section className="project-section"><h2>Recently completed</h2>{project.data.completed.length ? project.data.completed.map((task) => <button className="project-completed-row" key={task.id} onClick={() => openTask(task.id)}>{task.title}<time>{task.completedAt ? new Date(task.completedAt).toLocaleDateString() : ""}</time></button>) : <p className="muted-copy">No completed tasks yet.</p>}</section>
        </Tabs.Content>
        <Tabs.Content value="tasks" className="project-task-content">
          <form className="quick-add" onSubmit={addTask}><input value={newTask} onChange={(event) => setNewTask(event.target.value)} placeholder="Add a project task" aria-label="Add project task" /><button type="submit" disabled={!newTask.trim() || createTask.isPending}>Add task</button></form>
          {tasks.isPending ? <Skeleton /> : tasks.isError ? <ErrorState message={tasks.error.message} onRetry={() => void tasks.refetch()} /> : tasks.data.items.filter((task) => !task.parentId).length
            ? <div className="task-list">{tasks.data.items.filter((task) => !task.parentId).map((task) => <TaskRow key={task.id} task={task} onOpen={() => openTask(task.id)} />)}</div>
            : <EmptyState title="No tasks in this project." description="Add a task to start the project list." />}
        </Tabs.Content>
        <Tabs.Content value="notes" className="project-task-content"><div className="section-heading-row"><h2>Notes</h2><button className="text-button" onClick={addNote} disabled={createNote.isPending}><span>+</span>Add note</button></div>{notes.isPending ? <Skeleton rows={4} /> : notes.isError ? <ErrorState message={notes.error.message} onRetry={() => void notes.refetch()} /> : notes.data.notes.length ? <div className="project-notes-list">{notes.data.notes.map((note) => <button className="project-completed-row" key={note.id} onClick={() => router.push(`/notes?id=${note.id}`)}><span>{note.title}</span><time>{new Date(note.updatedAt).toLocaleDateString()}</time></button>)}</div> : <EmptyState title="No notes in this project." description="Add reference notes for this project." />}</Tabs.Content>
        <Tabs.Content value="calendar" className="project-task-content"><ProjectCalendar projectId={id} /></Tabs.Content>
      </Tabs.Root>
    </main>
  </>;
}
