"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bold, Code2, Heading2, Italic, List, ListChecks, Link as LinkIcon, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { EmptyState } from "@/components/task/empty-state";
import { useCreateNote, useDeleteNote, useNotes, useUpdateNote, type Note } from "@/hooks/use-notes";

type SaveState = "saved" | "unsaved" | "saving" | "error";

function NotesScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");
  const notes = useNotes();
  const create = useCreateNote();
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(requestedId);

  const visibleNotes = (notes.data?.notes ?? []).filter((note) => filter === "all" || filter === "general" && !note.projectId && !note.taskId || filter === "project" && Boolean(note.projectId) || filter === "task" && Boolean(note.taskId));
  const selected = visibleNotes.find((note) => note.id === selectedId) ?? visibleNotes[0] ?? null;

  async function createNote() {
    create.mutate({ title: "Untitled note", content: "" }, { onSuccess: ({ note }) => {
      setSelectedId(note.id);
      router.replace(`/notes?id=${note.id}`);
    } });
  }

  return <>
    <header className="page-header"><h1 className="page-title">Notes</h1><button className="text-button" onClick={() => void createNote()} disabled={create.isPending}><Plus size={15} />New note</button></header>
    <main className="notes-layout">
      <aside className="notes-list-panel" aria-label="Notes list">
        <label className="notes-filter">Show<select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All notes</option><option value="general">General</option><option value="project">Project</option><option value="task">Task</option></select></label>
        {notes.isPending ? <Skeleton rows={6} /> : notes.isError ? <ErrorState message={notes.error.message} onRetry={() => void notes.refetch()} />
          : visibleNotes.length ? <div className="note-list">{visibleNotes.map((note) => <button key={note.id} className={`note-list-item${selected?.id === note.id ? " is-selected" : ""}`} onClick={() => { setSelectedId(note.id); router.replace(`/notes?id=${note.id}`); }}><strong>{note.title}</strong><span>{note.content.replace(/[#*`\[\]]/g, "").slice(0, 100) || "No content"}</span><time>{new Date(note.updatedAt).toLocaleDateString()}</time></button>)}</div>
            : <EmptyState title="No notes yet." description="Write down reference material you want to keep." action={<button className="text-button" onClick={() => void createNote()}>Create a note</button>} />}
      </aside>
      <section className="note-editor-panel" aria-label="Note editor">{selected ? <NoteEditor key={selected.id} note={selected} onDeleted={() => { setSelectedId(null); router.replace("/notes"); }} /> : <EmptyState title="Select a note" description="Choose a note or create a new one." />}</section>
    </main>
  </>;
}

function NoteEditor({ note, onDeleted }: { note: Note; onDeleted: () => void }) {
  const update = useUpdateNote();
  const remove = useDeleteNote();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const saveRef = useRef<() => void>(() => {});
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [preview, setPreview] = useState(false);
  const [monospace, setMonospace] = useState(false);
  const unsaved = title !== note.title || content !== note.content;

  useEffect(() => {
    saveRef.current = () => {
      if (!unsaved || update.isPending) return;
      setSaveState("saving");
      update.mutate({ id: note.id, title, content }, {
        onSuccess: () => setSaveState("saved"),
        onError: () => setSaveState("error"),
      });
    };
  }, [content, note.id, title, unsaved, update]);

  useEffect(() => {
    if (!unsaved) return;
    const timer = window.setTimeout(() => saveRef.current(), 800);
    return () => window.clearTimeout(timer);
  }, [unsaved, title, content]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (title !== note.title || content !== note.content) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [content, note.content, note.title, title]);

  function insertMarkdown(before: string, after = "") {
    const field = textarea.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selectedText = content.slice(start, end) || "text";
    const next = `${content.slice(0, start)}${before}${selectedText}${after}${content.slice(end)}`;
    setContent(next);
    setSaveState("unsaved");
    requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + before.length, start + before.length + selectedText.length); });
  }

  return <div className="note-editor">
    <input className="note-title-input" value={title} onChange={(event) => { setTitle(event.target.value); setSaveState("unsaved"); }} onBlur={() => saveRef.current()} aria-label="Note title" />
    <div className="note-toolbar" role="toolbar" aria-label="Markdown formatting">
      <button onClick={() => insertMarkdown("## ", "")} aria-label="Heading"><Heading2 size={15} /></button><button onClick={() => insertMarkdown("**", "**")} aria-label="Bold"><Bold size={15} /></button><button onClick={() => insertMarkdown("_", "_")} aria-label="Italic"><Italic size={15} /></button><button onClick={() => insertMarkdown("- ", "")} aria-label="List"><List size={15} /></button><button onClick={() => insertMarkdown("- [ ] ", "")} aria-label="Checklist"><ListChecks size={15} /></button><button onClick={() => insertMarkdown("[", "](https://)")} aria-label="Link"><LinkIcon size={15} /></button><button onClick={() => insertMarkdown("`", "`")} aria-label="Code"><Code2 size={15} /></button>
      <button className={monospace ? "is-active" : ""} onClick={() => setMonospace((value) => !value)}>Mono</button><button className={preview ? "is-active" : ""} onClick={() => setPreview((value) => !value)}>{preview ? "Edit" : "Preview"}</button><span className={`save-status save-${saveState}`} aria-live="polite">{saveState === "saving" ? "Saving…" : saveState === "error" ? "Couldn’t save" : unsaved ? "Unsaved" : "Saved"}</span><button className="note-delete" onClick={() => setConfirmDelete(true)} aria-label="Delete note" title="Delete note"><Trash2 size={15} /></button>{saveState === "error" && <button className="text-button retry-save" onClick={() => saveRef.current()}>Retry</button>}
    </div>
    <ConfirmDialog open={confirmDelete} onOpenChange={setConfirmDelete} title="Delete this note?" description={`“${title || "Untitled note"}” will be deleted. This can’t be undone.`} confirmLabel={remove.isPending ? "Deleting…" : "Delete note"} onConfirm={() => remove.mutate(note.id, { onSuccess: () => { setConfirmDelete(false); onDeleted(); } })} />
    {preview ? <div className="markdown-preview"><ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown></div> : <textarea ref={textarea} className={`note-content-input${monospace ? " is-monospace" : ""}`} value={content} onChange={(event) => { setContent(event.target.value); setSaveState("unsaved"); }} onBlur={() => saveRef.current()} aria-label="Note content" />}
  </div>;
}

export default function NotesPage() {
  return <Suspense fallback={<main className="page-content"><Skeleton rows={6} /></main>}><NotesScreen /></Suspense>;
}
