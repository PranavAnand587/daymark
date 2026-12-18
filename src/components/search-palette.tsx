"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { CalendarSearch, Folder, Hash, StickyNote, TextSearch } from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import { useUIStore } from "@/stores/ui-store";

interface Results {
  tasks: { id: string; title: string }[];
  projects: { id: string; name: string }[];
  notes: { id: string; title: string; taskId: string | null }[];
  tags: { id: string; name: string }[];
}

export function SearchPalette() {
  const open = useUIStore((state) => state.searchOpen);
  const close = useUIStore((state) => state.closeSearch);
  const openTask = useUIStore((state) => state.openTask);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const recent = useQuery({
    queryKey: ["recent-tasks"],
    queryFn: () => apiRequest<{ items: { id: string; title: string }[]; nextCursor: string | null }>("/api/tasks?view=all&limit=5"),
    enabled: open && !query,
  });

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebounced(query.trim()), 200);
    return () => window.clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !editing && !document.querySelector('[role="dialog"]')) {
        event.preventDefault();
        useUIStore.getState().openSearch();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const results = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => apiRequest<Results>(`/api/search?q=${encodeURIComponent(debounced)}`),
    enabled: open && Boolean(debounced),
    staleTime: 10_000,
  });

  function select(value: string) {
    const [kind, id] = value.split(":");
    close();
    setQuery("");
    if (kind === "task") openTask(id);
    else if (kind === "project") router.push(`/tasks?projectId=${id}`);
    else if (kind === "note") openTask(id);
    else if (kind === "tag") router.push(`/tasks?tagId=${id}`);
  }

  const data = results.data;
  return <Command.Dialog open={open} onOpenChange={(value) => value ? useUIStore.getState().openSearch() : close()} label="Search Daymark" className="search-dialog">
    <div className="search-input-wrap"><TextSearch size={17} /><Command.Input value={query} onValueChange={setQuery} placeholder="Search tasks, projects, notes, tags" /></div>
    <Command.List>
      <Command.Empty>{results.isError ? "Search is unavailable. Try again." : "No results found."}</Command.Empty>
      {!query && recent.data?.items.length ? <Command.Group heading="Recent tasks">{recent.data.items.slice(0, 5).map((task) => <Command.Item key={task.id} value={`${task.title} ${task.id}`} onSelect={() => select(`task:${task.id}`)}><CalendarSearch size={15} />{task.title}</Command.Item>)}</Command.Group> : null}
      {data?.tasks.length ? <Command.Group heading="Tasks">{data.tasks.map((task) => <Command.Item key={task.id} value={`${task.title} ${task.id}`} onSelect={() => select(`task:${task.id}`)}><CalendarSearch size={15} />{task.title}</Command.Item>)}</Command.Group> : null}
      {data?.projects.length ? <Command.Group heading="Projects">{data.projects.map((project) => <Command.Item key={project.id} value={`${project.name} ${project.id}`} onSelect={() => select(`project:${project.id}`)}><Folder size={15} />{project.name}</Command.Item>)}</Command.Group> : null}
      {data?.notes.length ? <Command.Group heading="Notes">{data.notes.filter((note) => note.taskId).map((note) => <Command.Item key={note.id} value={`${note.title} ${note.id}`} onSelect={() => select(`note:${note.taskId}`)}><StickyNote size={15} />{note.title}</Command.Item>)}</Command.Group> : null}
      {data?.tags.length ? <Command.Group heading="Tags">{data.tags.map((tag) => <Command.Item key={tag.id} value={`${tag.name} ${tag.id}`} onSelect={() => select(`tag:${tag.id}`)}><Hash size={15} />{tag.name}</Command.Item>)}</Command.Group> : null}
    </Command.List>
    <div className="search-footer">↑↓ to navigate <kbd>Enter</kbd> to open <kbd>Esc</kbd> to close</div>
  </Command.Dialog>;
}
