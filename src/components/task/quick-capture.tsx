"use client";

import { type FormEvent, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useCreateTask, type Task } from "@/hooks/use-tasks";
import { useProjects } from "@/hooks/use-projects";
import { useCreateNote } from "@/hooks/use-notes";
import { useUIStore } from "@/stores/ui-store";

export function QuickCapture() {
  const open = useUIStore((state) => state.captureOpen);
  const close = useUIStore((state) => state.closeCapture);
  const input = useRef<HTMLInputElement>(null);
  const create = useCreateTask();
  const createNote = useCreateNote();
  const projects = useProjects();
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("");
  const [hardDeadline, setHardDeadline] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("none");
  const [mode, setMode] = useState<"task" | "note">("task");
  const [noteContent, setNoteContent] = useState("");

  function save(keepOpen: boolean) {
    const value = title.trim();
    if (!value) return;
    const onSuccess = () => {
      setTitle("");
      setNoteContent("");
      if (keepOpen) input.current?.focus();
      else close();
    };
    if (mode === "note") {
      if (createNote.isPending) return;
      createNote.mutate({ title: value, content: noteContent, projectId: projectId || null }, { onSuccess });
      return;
    }
    if (create.isPending) return;
    create.mutate({ title: value, projectId: projectId || null, hardDeadline: hardDeadline || null, priority }, {
      onSuccess,
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    save(false);
  }

  return <Dialog open={open} onOpenChange={(value) => value ? useUIStore.getState().openCapture() : close()}>
    <DialogContent className="capture-dialog" aria-describedby="capture-description">
      <DialogTitle className="dialog-title">Quick capture</DialogTitle><DialogDescription id="capture-description" className="dialog-description">Add a task to your inbox or choose a project.</DialogDescription>
      <div className="capture-mode segmented" role="tablist" aria-label="Capture type" style={{ "--segments": 2, "--active": mode === "task" ? 0 : 1 } as React.CSSProperties}><button role="tab" aria-selected={mode === "task"} onClick={() => setMode("task")}>Task</button><button role="tab" aria-selected={mode === "note"} onClick={() => setMode("note")}>Note</button></div>
      <form onSubmit={submit}>
        <input ref={input} className="capture-title" value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && event.shiftKey) { event.preventDefault(); save(true); } }} placeholder={mode === "task" ? "What needs doing?" : "Note title"} autoFocus maxLength={mode === "task" ? 500 : 200} />
        {mode === "note" && <textarea className="capture-note-content" value={noteContent} onChange={(event) => setNoteContent(event.target.value)} placeholder="Write a note" aria-label="Note content" />}
        <div className="capture-fields"><label>Project<select value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">{mode === "task" ? "Inbox" : "General note"}</option>{projects.data?.projects.filter((project) => project.status === "active").map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          {mode === "task" && <><label>Hard deadline<input type="date" value={hardDeadline} onChange={(event) => setHardDeadline(event.target.value)} /></label>
          <label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])}><option value="none">None</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label></>}</div>
        <div className="dialog-actions"><button className="secondary-button" type="button" onClick={close}>Cancel</button><button className="primary-button" type="submit" disabled={!title.trim() || create.isPending || createNote.isPending}>{mode === "task" ? "Add task" : "Add note"}</button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
