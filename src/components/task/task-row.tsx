"use client";

import { useState } from "react";
import { useCompleteTask, useUpdateTask, type Task } from "@/hooks/use-tasks";
import { DeadlineLabel } from "@/components/task/deadline-label";
import { PriorityIcon } from "@/components/task/priority-icon";
import { TaskCheckbox } from "@/components/task/task-checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function TaskRow({ task, onOpen, selected = false }: { task: Task; onOpen: () => void; selected?: boolean }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const update = useUpdateTask();
  const complete = useCompleteTask();
  const done = task.status === "done";
  const openSubtasks = task.openSubtaskCount ?? 0;
  const deadline = task.hardDeadline ? { date: task.hardDeadline, kind: "hard" as const }
    : task.softDeadline ? { date: task.softDeadline, kind: "soft" as const } : null;

  function toggle() {
    if (done) update.mutate({ id: task.id, status: "next" });
    else if (openSubtasks) setConfirmOpen(true);
    else {
      // Collapse right away; the list refetch drops the row once it is already hidden. A failed save rolls status back, which shows it again.
      setLeaving(true);
      update.mutate({ id: task.id, status: "done" }, { onError: () => setLeaving(false) });
    }
  }

  function finish(completeSubtasks: boolean) {
    complete.mutate({ id: task.id, completeSubtasks }, { onSuccess: () => setConfirmOpen(false) });
  }

  return <div className={`task-row${selected ? " task-row-selected" : ""}${leaving && done ? " is-leaving" : ""}`}>
    <TaskCheckbox checked={done} onChange={toggle} label={`${done ? "Uncomplete" : "Complete"} ${task.title}`} />
    <button className={`task-title${done ? " task-title-done" : ""}`} onClick={onOpen} title={task.title}>{task.title}</button>
    {deadline && <DeadlineLabel date={deadline.date} kind={deadline.kind} completed={done} />}
    <PriorityIcon priority={task.priority} />
    <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}><DialogContent aria-describedby={`complete-${task.id}`}>
      <DialogTitle className="dialog-title">Complete this task?</DialogTitle>
      <DialogDescription id={`complete-${task.id}`} className="dialog-description">There {openSubtasks === 1 ? "is 1 open subtask" : `are ${openSubtasks} open subtasks`}.</DialogDescription>
      <div className="dialog-actions">
        <button className="secondary-button" onClick={() => setConfirmOpen(false)}>Cancel</button>
        <button className="secondary-button" disabled={complete.isPending} onClick={() => finish(false)}>Complete only this task</button>
        <button className="primary-button" disabled={complete.isPending} onClick={() => finish(true)}>Complete all ({openSubtasks} subtask{openSubtasks === 1 ? "" : "s"})</button>
      </div>
    </DialogContent></Dialog>
  </div>;
}
