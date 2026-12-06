"use client";

import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useProjects } from "@/hooks/use-projects";
import { useUpdateTask, type Task } from "@/hooks/use-tasks";

// Delete lives on the row itself (TaskRow), so this menu only triages.
export function InboxTaskActions({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const projects = useProjects();
  const update = useUpdateTask();

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button className="icon-button inbox-more" aria-label={`Actions for ${task.title}`}><MoreHorizontal size={16} /></button></PopoverTrigger>
    <PopoverContent align="end" className="inbox-action-menu">
      <label>Project<select value={task.projectId ?? ""} onChange={(event) => update.mutate({ id: task.id, projectId: event.target.value || null }, { onSuccess: () => setOpen(false) })}><option value="">No project</option>{projects.data?.projects.filter((project) => project.status !== "archived").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
      <label>Priority<select value={task.priority} onChange={(event) => update.mutate({ id: task.id, priority: event.target.value as Task["priority"] }, { onSuccess: () => setOpen(false) })}><option value="none">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
      <label>Hard deadline<input type="date" value={task.hardDeadline ?? ""} onChange={(event) => update.mutate({ id: task.id, hardDeadline: event.target.value || null }, { onSuccess: () => setOpen(false) })} /></label>
    </PopoverContent>
  </Popover>;
}
