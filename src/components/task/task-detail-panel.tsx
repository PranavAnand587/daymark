"use client";

import { type FormEvent, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { invalidateTaskLists, useCreateTask, useDeleteTask, useTask, useUpdateTask } from "@/hooks/use-tasks";
import { useProjects } from "@/hooks/use-projects";
import { useCreateNote, useNotes } from "@/hooks/use-notes";
import { useCreateTag, useTags } from "@/hooks/use-tags";
import { apiRequest } from "@/lib/api-client";
import { useUIStore } from "@/stores/ui-store";
import { TaskCheckbox } from "@/components/task/task-checkbox";
import { TagChip } from "@/components/task/tag-chip";
import { DateTime } from "luxon";
import { useTimeBlocks, useCreateTimeBlock, useDeleteTimeBlock } from "@/hooks/use-time-blocks";
import { useSettings } from "@/hooks/use-settings";

interface TaskTreeItem { id: string; parentId: string | null; title: string; status: string }

function TaskTreeRow({ item, all, level }: { item: TaskTreeItem; all: TaskTreeItem[]; level: number }) {
  const openTask = useUIStore((state) => state.openTask);
  const update = useUpdateTask();
  const children = all.filter((task) => task.parentId === item.id);
  const [expanded, setExpanded] = useState(true);
  return <div>
    <div className="subtask-row" style={{ paddingLeft: `${Math.min(level, 4) * 16}px` }}>
      {children.length ? <button className="tree-toggle" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse subtasks" : "Expand subtasks"}>{expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button> : <span className="tree-spacer" />}
      <TaskCheckbox checked={item.status === "done"} onChange={() => update.mutate({ id: item.id, status: item.status === "done" ? "next" : "done" })} label={`${item.status === "done" ? "Uncomplete" : "Complete"} ${item.title}`} />
      <button className={`subtask-title${item.status === "done" ? " task-title-done" : ""}`} onClick={() => openTask(item.id)} title={item.title}>{item.title}</button>
    </div>
    {expanded && children.map((child) => <TaskTreeRow key={child.id} item={child} all={all} level={level + 1} />)}
  </div>;
}

export function TaskDetailPanel({ taskId, closing = false }: { taskId: string; closing?: boolean }) {
  const close = useUIStore((state) => state.closeTask);
  const finishClose = useUIStore((state) => state.finishCloseTask);
  const panelEnter = useUIStore((state) => state.panelEnter);
  const panelMotion = { "data-state": closing ? "closed" : "open", "data-enter": panelEnter, onAnimationEnd: (event: React.AnimationEvent) => { if (closing && event.target === event.currentTarget) finishClose(); } };
  const queryClient = useQueryClient();
  const router = useRouter();
  const detail = useTask(taskId);
  const tree = useQuery({
    queryKey: ["task-tree", taskId],
    queryFn: () => apiRequest<{ descendants: TaskTreeItem[] }>(`/api/tasks/${taskId}/tree`),
  });
  const projects = useProjects();
  const allTasks = useQuery({ queryKey: ["tasks", "parent-picker"], queryFn: () => apiRequest<{ items: { id: string; title: string; parentId: string | null }[] }>("/api/tasks?view=all&limit=100") });
  const now = DateTime.utc();
  const taskBlocks = useTimeBlocks(now.minus({ years: 5 }).toISO()!, now.plus({ years: 5 }).toISO()!, taskId);
  const createBlock = useCreateTimeBlock();
  const deleteBlock = useDeleteTimeBlock();
  const settings = useSettings();
  const tags = useTags();
  const notes = useNotes({ taskId });
  const update = useUpdateTask();
  const create = useCreateTask();
  const createNote = useCreateNote();
  const createTag = useCreateTag();
  const remove = useDeleteTask();
  const [title, setTitle] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [estimateDraft, setEstimateDraft] = useState<string | null>(null);
  const [newSubtask, setNewSubtask] = useState("");
  const [newTag, setNewTag] = useState("");
  const [showSubtasks, setShowSubtasks] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [pendingProjectId, setPendingProjectId] = useState<string | null>(null);
  const [confirmProjectMove, setConfirmProjectMove] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [scheduleDuration, setScheduleDuration] = useState(60);

  if (detail.isPending) return <aside className="task-detail-panel" {...panelMotion}><div className="detail-header"><span>Task</span><button className="icon-button" onClick={close} aria-label="Close task details"><X size={16} /></button></div><div className="detail-body"><Skeleton rows={6} /></div></aside>;
  if (detail.isError || !detail.data) return <aside className="task-detail-panel" {...panelMotion}><div className="detail-header"><span>Task</span><button className="icon-button" onClick={close} aria-label="Close task details"><X size={16} /></button></div><div className="detail-body"><ErrorState message={detail.error?.message ?? "Could not load task."} onRetry={() => void detail.refetch()} /></div></aside>;

  const task = detail.data.task;
  const timezone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const visibleBlocks = (taskBlocks.data?.timeBlocks ?? []).filter((block) => block.status !== "cancelled");
  const children = tree.data?.descendants.filter((item) => item.parentId === task.id) ?? [];
  const descendantIds = new Set(tree.data?.descendants.map((item) => item.id) ?? []);
  const openSubtasks = detail.data.counts.openSubtasks;
  const finish = (field: "title" | "description", value: string) => {
    const trimmed = field === "title" ? value.trim() : value;
    if (field === "title" && !trimmed) { setTitle(task.title); return; }
    if (trimmed !== task[field]) update.mutate({ id: task.id, [field]: trimmed });
  };

  function addSubtask(event: FormEvent) {
    event.preventDefault();
    const value = newSubtask.trim();
    if (!value) return;
    create.mutate({ title: value, parentId: task.id }, { onSuccess: async () => {
      setNewSubtask("");
      await queryClient.invalidateQueries({ queryKey: ["task-tree", task.id] });
      await queryClient.invalidateQueries({ queryKey: ["task", task.id] });
    } });
  }

  function addTag(event: FormEvent) {
    event.preventDefault();
    const name = newTag.trim();
    if (!name) return;
    const existing = tags.data?.tags.find((tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    const attach = (tagId: string) => update.mutate({ id: task.id, tagIds: [...new Set([...(task.tagIds ?? []), tagId])] }, { onSuccess: () => setNewTag("") });
    if (existing) attach(existing.id);
    else createTag.mutate({ name, color: "#6F6C66" }, { onSuccess: ({ tag }) => attach(tag.id) });
  }

  function addNote() {
    createNote.mutate({ title: "Untitled note", content: "", taskId: task.id }, { onSuccess: ({ note }) => router.push(`/notes?id=${note.id}`) });
  }

  function openSchedule() {
    const zoneNow = DateTime.now().setZone(timezone);
    const start = zoneNow.plus({ minutes: 30 }).set({ minute: Math.ceil((zoneNow.minute + 1) / 30) * 30 % 60, second: 0, millisecond: 0 });
    setScheduleDate(start.toISODate()!);
    setScheduleTime(start.toFormat("HH:mm"));
    setScheduleDuration(task.estimatedMinutes ?? settings.data?.settings.defaultDurationMinutes ?? 60);
    setScheduleOpen(true);
  }

  function submitSchedule(event: FormEvent) {
    event.preventDefault();
    const start = DateTime.fromISO(`${scheduleDate}T${scheduleTime}`, { zone: timezone });
    if (!start.isValid || !Number.isInteger(scheduleDuration) || scheduleDuration < 5 || scheduleDuration > 720) return;
    createBlock.mutate({ taskId: task.id, title: task.title, startAt: start.toISO()!, endAt: start.plus({ minutes: scheduleDuration }).toISO()! }, { onSuccess: () => setScheduleOpen(false) });
  }

  async function complete(completeSubtasks: boolean) {
    try {
      await apiRequest(`/api/tasks/${task.id}/complete`, { method: "POST", body: JSON.stringify({ completeSubtasks }) });
      await invalidateTaskLists(queryClient);
      await queryClient.invalidateQueries({ queryKey: ["task", task.id] });
      await queryClient.invalidateQueries({ queryKey: ["task-tree", task.id] });
      setConfirmComplete(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not complete task.");
    }
  }

  function deleteTask() {
    remove.mutate(task.id, { onSuccess: () => { setConfirmDelete(false); close(); } });
  }

  return <aside className="task-detail-panel" aria-label="Task details" {...panelMotion}>
    <div className="detail-header"><span>Task details</span><button className="icon-button" onClick={close} aria-label="Close task details"><X size={16} /></button></div>
    <div className="detail-body">
      <div className="detail-title-row"><button className="task-checkbox detail-checkbox" role="checkbox" aria-checked={task.status === "done"} aria-label={task.status === "done" ? "Uncomplete task" : "Complete task"} onClick={() => task.status === "done" ? update.mutate({ id: task.id, status: "next" }) : openSubtasks ? setConfirmComplete(true) : void complete(false)}>{task.status === "done" && <Check size={13} />}</button>
        <input className="detail-title-input" value={title ?? task.title} onChange={(event) => setTitle(event.target.value)} onBlur={(event) => finish("title", event.target.value)} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} />
      </div>
      <div className="detail-fields">
        <label>Status<select value={task.status} onChange={(event) => { const status = event.target.value as typeof task.status; if (status === "done" && openSubtasks) setConfirmComplete(true); else update.mutate({ id: task.id, status }); }}><option value="inbox">Inbox</option><option value="next">Next</option><option value="in_progress">In progress</option><option value="waiting">Waiting</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select></label>
        <label>Priority<select value={task.priority} onChange={(event) => update.mutate({ id: task.id, priority: event.target.value as typeof task.priority })}><option value="none">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
        <label>Project<select value={task.projectId ?? ""} onChange={(event) => { const projectId = event.target.value || null; if (detail.data.counts.subtasks && projectId !== task.projectId) { setPendingProjectId(projectId); setConfirmProjectMove(true); } else update.mutate({ id: task.id, projectId }); }}><option value="">No project</option>{projects.data?.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
        <label>Parent task<select value={task.parentId ?? ""} onChange={(event) => update.mutate({ id: task.id, parentId: event.target.value || null })}><option value="">Top level</option>{allTasks.data?.items.filter((candidate) => candidate.id !== task.id && !descendantIds.has(candidate.id)).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title}</option>)}</select></label>
        <label>Hard deadline<input type="date" value={task.hardDeadline ?? ""} onChange={(event) => update.mutate({ id: task.id, hardDeadline: event.target.value || null })} /></label>
        <label>Soft deadline<input type="date" value={task.softDeadline ?? ""} onChange={(event) => update.mutate({ id: task.id, softDeadline: event.target.value || null })} /></label>
        {task.hardDeadline && task.softDeadline && task.softDeadline > task.hardDeadline && <p className="field-warning">Soft deadline is after the hard deadline.</p>}
        <label>Estimate (minutes)<input type="number" min={1} step={5} value={estimateDraft ?? String(task.estimatedMinutes ?? "")} onChange={(event) => setEstimateDraft(event.target.value)} onBlur={() => {
          if (estimateDraft === null) return;
          const value = estimateDraft.trim() ? Number(estimateDraft) : null;
          if (value === null || (Number.isInteger(value) && value > 0)) {
            if (value !== task.estimatedMinutes) update.mutate({ id: task.id, estimatedMinutes: value });
          } else toast.error("Estimate must be a positive number of minutes.");
          setEstimateDraft(null);
        }} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} /></label>
      </div>
      <section className="detail-section"><h2>Description</h2><textarea className="detail-description" value={description ?? task.description ?? ""} onChange={(event) => setDescription(event.target.value)} onBlur={(event) => finish("description", event.target.value)} placeholder="Add a description" /></section>
      <section className="detail-section">
        <button className="section-toggle" onClick={() => setShowSubtasks((value) => !value)}>{showSubtasks ? <ChevronDown size={15} /> : <ChevronRight size={15} />}<span>Subtasks</span><small>{children.filter((child) => child.status === "done").length}/{children.length}</small></button>
        {showSubtasks && <>
          {tree.isPending ? <Skeleton rows={2} /> : tree.isError ? <ErrorState message={tree.error.message} onRetry={() => void tree.refetch()} /> : <div className="detail-subtasks">{children.map((child) => <TaskTreeRow key={child.id} item={child} all={tree.data.descendants} level={1} />)}</div>}
          <form className="subtask-add" onSubmit={addSubtask}><Plus size={14} /><input value={newSubtask} onChange={(event) => setNewSubtask(event.target.value)} placeholder="Add a subtask" aria-label="Add a subtask" /><button type="submit" disabled={!newSubtask.trim() || create.isPending}>Add</button></form>
        </>}
      </section>
      <section className="detail-section">
        <h2>Tags</h2>
        <div className="detail-tags">{(task.tagIds ?? []).map((tagId) => { const tag = tags.data?.tags.find((item) => item.id === tagId); return tag && <span className="detail-tag" key={tag.id}><TagChip name={tag.name} color={tag.color} /><button aria-label={`Remove ${tag.name} tag`} onClick={() => update.mutate({ id: task.id, tagIds: (task.tagIds ?? []).filter((id) => id !== tag.id) })}>×</button></span>; })}</div>
        <form className="subtask-add" onSubmit={addTag}><Plus size={14} /><input value={newTag} onChange={(event) => setNewTag(event.target.value)} placeholder="Add or create a tag" aria-label="Add a tag" /><button type="submit" disabled={!newTag.trim() || createTag.isPending || update.isPending}>Add</button></form>
      </section>
      <section className="detail-section"><div className="section-heading-row"><h2>Notes</h2><button className="text-button" onClick={addNote} disabled={createNote.isPending}><Plus size={14} />Add note</button></div>
        {notes.isPending ? <Skeleton rows={2} /> : notes.isError ? <ErrorState message={notes.error.message} onRetry={() => void notes.refetch()} /> : notes.data.notes.length ? notes.data.notes.map((note) => <button className="task-note-link" key={note.id} onClick={() => router.push(`/notes?id=${note.id}`)}>{note.title}</button>) : <p className="muted-copy">No notes attached.</p>}
      </section>
      <section className="detail-section"><div className="section-heading-row"><h2>Time blocks</h2><button className="text-button" onClick={openSchedule}><Plus size={14} />Schedule…</button></div>
        {taskBlocks.isPending ? <Skeleton rows={2} /> : taskBlocks.isError ? <ErrorState message={taskBlocks.error.message} onRetry={() => void taskBlocks.refetch()} /> : visibleBlocks.length ? <div className="task-time-blocks">{visibleBlocks.map((block) => {
          const start = DateTime.fromISO(block.startAt).setZone(timezone);
          const end = DateTime.fromISO(block.endAt).setZone(timezone);
          const format = settings.data?.settings.timeFormat === "24h" ? "HH:mm" : "h:mm a";
          return <div className="task-time-block" key={block.id}><span><time>{start.toFormat("LLL d")}</time><small>{start.toFormat(format)}–{end.toFormat(format)}</small></span><span className="muted-copy">{block.status === "completed" ? "Done" : "Planned"}</span><button className="icon-button" aria-label="Delete time block" onClick={() => deleteBlock.mutate(block.id)}><Trash2 size={14} /></button></div>;
        })}</div> : <p className="muted-copy">No time blocks yet.</p>}
      </section>
      <div className="detail-danger-zone"><button className="text-button" onClick={() => setConfirmDelete(true)}><Trash2 size={14} />Delete task</button><span>Created {new Date(task.createdAt).toLocaleDateString()}</span><span>Updated {new Date(task.updatedAt).toLocaleDateString()}</span>{task.completedAt && <span>Completed {new Date(task.completedAt).toLocaleDateString()}</span>}</div>
    </div>

    <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}><DialogContent aria-describedby="delete-task-desc"><DialogTitle className="dialog-title">Delete this task?</DialogTitle><DialogDescription id="delete-task-desc" className="dialog-description">This will also delete {detail.data.counts.subtasks} subtasks and {detail.data.counts.timeBlocks} time blocks. {detail.data.counts.notes} attached notes will be deleted too.</DialogDescription><div className="dialog-actions"><button className="secondary-button" onClick={() => setConfirmDelete(false)}>Cancel</button><button className="danger-button" onClick={deleteTask}>Delete task</button></div></DialogContent></Dialog>
    <Dialog open={confirmComplete} onOpenChange={setConfirmComplete}><DialogContent aria-describedby="complete-task-desc"><DialogTitle className="dialog-title">Complete this task?</DialogTitle><DialogDescription id="complete-task-desc" className="dialog-description">There are {openSubtasks} open subtasks.</DialogDescription><div className="dialog-actions"><button className="secondary-button" onClick={() => setConfirmComplete(false)}>Cancel</button><button className="secondary-button" onClick={() => void complete(false)}>Complete only this task</button><button className="primary-button" onClick={() => void complete(true)}>Complete all ({openSubtasks} subtasks)</button></div></DialogContent></Dialog>
    <Dialog open={confirmProjectMove} onOpenChange={setConfirmProjectMove}><DialogContent aria-describedby="move-project-desc"><DialogTitle className="dialog-title">Move subtasks too?</DialogTitle><DialogDescription id="move-project-desc" className="dialog-description">This task has {detail.data.counts.subtasks} subtasks. Move them with the task?</DialogDescription><div className="dialog-actions"><button className="secondary-button" onClick={() => setConfirmProjectMove(false)}>Cancel</button><button className="secondary-button" onClick={() => { update.mutate({ id: task.id, projectId: pendingProjectId, moveSubtasksWithProject: false }); setConfirmProjectMove(false); }}>Only this task</button><button className="primary-button" onClick={() => { update.mutate({ id: task.id, projectId: pendingProjectId, moveSubtasksWithProject: true }); setConfirmProjectMove(false); }}>Move all subtasks</button></div></DialogContent></Dialog>
    <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}><DialogContent aria-describedby="task-schedule-desc"><DialogTitle className="dialog-title">Schedule task</DialogTitle><DialogDescription id="task-schedule-desc" className="dialog-description">Create a time block. This does not change the task deadline.</DialogDescription><form className="calendar-create-form" onSubmit={submitSchedule}><label>Date<input type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} required /></label><label>Start time<input type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} required /></label><label>Duration (minutes)<input type="number" min={5} max={720} step={5} value={scheduleDuration} onChange={(event) => setScheduleDuration(Number(event.target.value))} required /></label><div className="dialog-actions"><button className="secondary-button" type="button" onClick={() => setScheduleOpen(false)}>Cancel</button><button className="primary-button" type="submit" disabled={createBlock.isPending}>{createBlock.isPending ? "Scheduling…" : "Create time block"}</button></div></form></DialogContent></Dialog>
  </aside>;
}
