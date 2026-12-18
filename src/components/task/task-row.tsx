"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { ChevronRight, Plus, Repeat, Trash2 } from "lucide-react";
import { useCompleteTask, useCreateTask, useDeleteTask, useTask, useTaskTree, useUpdateTask, type Task } from "@/hooks/use-tasks";
import { useUIStore } from "@/stores/ui-store";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { DeadlineLabel } from "@/components/task/deadline-label";
import { ErrorState } from "@/components/task/error-state";
import { PriorityIcon } from "@/components/task/priority-icon";
import { Skeleton } from "@/components/task/skeleton";
import { TaskCheckbox } from "@/components/task/task-checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const openStatuses = new Set<Task["status"]>(["inbox", "next", "in_progress", "waiting"]);

/** Open tasks anywhere below `id`, from a task-tree response. */
export function countOpenBelow(id: string, all: Task[]): number {
  return all.filter((item) => item.parentId === id).reduce((count, item) => count + (openStatuses.has(item.status) ? 1 : 0) + countOpenBelow(item.id, all), 0);
}

export function taskDeleteSummary({ subtasks, timeBlocks, notes }: { subtasks: number; timeBlocks: number; notes: number }) {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const parts = [subtasks && plural(subtasks, "subtask"), timeBlocks && plural(timeBlocks, "time block"), notes && plural(notes, "attached note")].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return list ? `This also deletes its ${list}. This can’t be undone.` : "This can’t be undone.";
}

/**
 * One task line plus its expandable subtasks. `nested` rows sit inside a parent's subtask list:
 * they stay in place when completed and read their children from the parent's `descendants`.
 */
export function TaskRow({ task, onOpen, selected = false, actions, nested = false, descendants }: {
  task: Task;
  onOpen?: () => void;
  selected?: boolean;
  actions?: ReactNode;
  nested?: boolean;
  descendants?: Task[];
}) {
  const openTask = useUIStore((state) => state.openTask);
  const closeTask = useUIStore((state) => state.closeTask);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const update = useUpdateTask();
  const complete = useCompleteTask();
  const remove = useDeleteTask();
  const detail = useTask(confirmDelete ? task.id : null); // counts for the delete dialog
  const done = task.status === "done";
  const openSubtasks = task.openSubtaskCount ?? 0;
  const hasChildren = descendants ? descendants.some((item) => item.parentId === task.id) : openSubtasks > 0;
  const deadline = task.hardDeadline ? { date: task.hardDeadline, kind: "hard" as const }
    : task.softDeadline ? { date: task.softDeadline, kind: "soft" as const } : null;

  function toggle() {
    if (done) update.mutate({ id: task.id, status: "next" });
    else if (openSubtasks) setConfirmOpen(true);
    else {
      // Collapse right away; the list refetch drops the row once it is already hidden. A failed save rolls status back, which shows it again.
      if (!nested) setLeaving(true);
      update.mutate({ id: task.id, status: "done" }, { onError: () => setLeaving(false) });
    }
  }

  function finish(completeSubtasks: boolean) {
    complete.mutate({ id: task.id, completeSubtasks }, { onSuccess: () => setConfirmOpen(false) });
  }

  function deleteTask() {
    if (!detail.data || remove.isPending) return;
    remove.mutate(task.id, { onSuccess: () => {
      setConfirmDelete(false);
      if (useUIStore.getState().selectedTaskId === task.id) closeTask();
    } });
  }

  return <div className={`task-node${nested ? " is-nested" : ""}`}>
    <div className={`task-row${selected ? " task-row-selected" : ""}${leaving && done ? " is-leaving" : ""}`}>
      <button className={`tree-toggle row-expander${hasChildren ? " has-children" : ""}`} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} subtasks of ${task.title}`} title={expanded ? "Hide subtasks" : hasChildren ? "Show subtasks" : "Add subtasks"} onClick={() => setExpanded((value) => !value)}><ChevronRight size={14} /></button>
      <TaskCheckbox checked={done} onChange={toggle} label={`${done ? "Uncomplete" : "Complete"} ${task.title}`} />
      <button className={`task-title${done ? " task-title-done" : ""}`} onClick={onOpen ?? (() => openTask(task.id))} title={task.title}>{task.title}</button>
      {task.recurrence && !done && <Repeat size={12} className="task-repeat" aria-label="Repeats" />}
      {deadline && <DeadlineLabel date={deadline.date} kind={deadline.kind} completed={done} />}
      <PriorityIcon priority={task.priority} />
      {actions}
      <button className="icon-button row-action danger-icon-button" aria-label={`Delete ${task.title}`} title="Delete task" onClick={() => setConfirmDelete(true)}><Trash2 size={14} /></button>
    </div>
    {expanded && <TaskSubtasks parent={task} descendants={descendants} />}
    <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}><DialogContent aria-describedby={`complete-${task.id}`}>
      <DialogTitle className="dialog-title">Complete this task?</DialogTitle>
      <DialogDescription id={`complete-${task.id}`} className="dialog-description">There {openSubtasks === 1 ? "is 1 open subtask" : `are ${openSubtasks} open subtasks`}.</DialogDescription>
      <div className="dialog-actions">
        <button className="secondary-button" onClick={() => setConfirmOpen(false)}>Cancel</button>
        <button className="secondary-button" disabled={complete.isPending} onClick={() => finish(false)}>Complete only this task</button>
        <button className="primary-button" disabled={complete.isPending} onClick={() => finish(true)}>Complete all ({openSubtasks} subtask{openSubtasks === 1 ? "" : "s"})</button>
      </div>
    </DialogContent></Dialog>
    <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title={`Delete “${task.title}”?`}
      description={detail.data ? taskDeleteSummary(detail.data.counts) : detail.isError ? "Couldn’t check what else this deletes. Close and try again." : "Checking what else this deletes…"}
      confirmLabel={remove.isPending ? "Deleting…" : "Delete task"} onConfirm={deleteTask} />
  </div>;
}

/** Direct children of `parent` plus an inline add field. Uses the parent's tree when given, else fetches it. */
function TaskSubtasks({ parent, descendants }: { parent: Task; descendants?: Task[] }) {
  const tree = useTaskTree(parent.id, !descendants);
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  const all = descendants ?? tree.data?.descendants;

  function add(event: FormEvent) {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    create.mutate({ title: value, parentId: parent.id }, { onSuccess: () => setTitle("") });
  }

  return <div className="task-subtasks">
    {all ? all.filter((item) => item.parentId === parent.id).map((child) => <TaskRow key={child.id} nested task={{ ...child, openSubtaskCount: countOpenBelow(child.id, all) }} descendants={all} />)
      : tree.isError ? <ErrorState message={tree.error.message} onRetry={() => void tree.refetch()} /> : <Skeleton rows={1} />}
    <form className="subtask-add" onSubmit={add}><Plus size={14} /><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add a subtask" aria-label={`Add a subtask to ${parent.title}`} /><button type="submit" disabled={!title.trim() || create.isPending}>Add</button></form>
  </div>;
}
