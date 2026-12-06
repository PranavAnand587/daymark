"use client";

import { useState } from "react";
import { MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useProjects } from "@/hooks/use-projects";
import { useDeleteTask, useUpdateTask, type Task } from "@/hooks/use-tasks";
import { apiRequest } from "@/lib/api-client";

export function InboxTaskActions({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [counts, setCounts] = useState<{ subtasks: number; timeBlocks: number; notes: number } | null>(null);
  const projects = useProjects();
  const update = useUpdateTask();
  const remove = useDeleteTask();

  async function prepareDelete() {
    try {
      const data = await apiRequest<{ counts: { subtasks: number; timeBlocks: number; notes: number } }>(`/api/tasks/${task.id}`);
      setCounts(data.counts);
      setOpen(false);
      setConfirmDelete(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load task details.");
    }
  }

  return <>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><button className="icon-button inbox-more" aria-label={`Actions for ${task.title}`}><MoreHorizontal size={16} /></button></PopoverTrigger>
      <PopoverContent align="end" className="inbox-action-menu">
        <label>Project<select value={task.projectId ?? ""} onChange={(event) => update.mutate({ id: task.id, projectId: event.target.value || null }, { onSuccess: () => setOpen(false) })}><option value="">No project</option>{projects.data?.projects.filter((project) => project.status !== "archived").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
        <label>Priority<select value={task.priority} onChange={(event) => update.mutate({ id: task.id, priority: event.target.value as Task["priority"] }, { onSuccess: () => setOpen(false) })}><option value="none">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
        <label>Hard deadline<input type="date" value={task.hardDeadline ?? ""} onChange={(event) => update.mutate({ id: task.id, hardDeadline: event.target.value || null }, { onSuccess: () => setOpen(false) })} /></label>
        <button className="delete-menu-item" onClick={() => void prepareDelete()}><Trash2 size={14} />Delete</button>
      </PopoverContent>
    </Popover>
    <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete this task?" description={`This will also delete ${counts?.subtasks ?? 0} subtasks and ${counts?.timeBlocks ?? 0} time blocks. ${counts?.notes ?? 0} attached notes will be deleted too.`} confirmLabel="Delete task" onConfirm={() => remove.mutate(task.id, { onSuccess: () => setConfirmDelete(false) })} />
  </>;
}
