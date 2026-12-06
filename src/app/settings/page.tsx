"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { signIn, signOut } from "next-auth/react";
import { useState } from "react";
import { Download, LogOut, RefreshCw, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { useAccount } from "@/hooks/use-account";
import { useDeleteTag, useTags, type Tag } from "@/hooks/use-tags";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { useGoogleCalendars, useGoogleStatus } from "@/hooks/use-google";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import type { Task } from "@/hooks/use-tasks";
import { apiRequest } from "@/lib/api-client";

const timezones = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Europe/London", "Europe/Paris", "America/New_York", "America/Chicago", "America/Los_Angeles", "UTC"];

function csvCell(value: unknown) {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

async function downloadTasksCsv() {
  const all: Task[] = [];
  let cursor: string | null = null;
  do {
    const requestParams = new URLSearchParams({ view: "all", limit: "100" });
    if (cursor) requestParams.set("cursor", cursor);
    const result: { items: Task[]; nextCursor: string | null } = await apiRequest<{ items: Task[]; nextCursor: string | null }>(`/api/tasks?${requestParams.toString()}`);
    all.push(...result.items);
    cursor = result.nextCursor;
  } while (cursor);
  const columns: (keyof Task)[] = ["id", "parentId", "projectId", "title", "status", "priority", "hardDeadline", "softDeadline", "estimatedMinutes", "completedAt", "createdAt", "updatedAt"];
  const content = [columns.map(csvCell).join(","), ...all.map((task) => columns.map((column) => csvCell(task[column])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "daymark-tasks.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function SettingsPage() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const google = useGoogleStatus();
  const calendars = useGoogleCalendars(google.data?.status === "connected");
  const [csvBusy, setCsvBusy] = useState(false);
  const [durationDraft, setDurationDraft] = useState<string | null>(null);
  if (settings.isPending || google.isPending) return <main className="page-content"><Skeleton rows={6} /></main>;
  if (settings.isError) return <main className="page-content"><ErrorState message={settings.error.message} onRetry={() => void settings.refetch()} /></main>;
  const prefs = settings.data.settings;
  const selectedIds = prefs.selectedCalendarIds.length ? prefs.selectedCalendarIds : calendars.data?.calendars.filter((calendar) => calendar.primary).map((calendar) => calendar.id) ?? [];

  async function exportCsv() {
    setCsvBusy(true);
    try { await downloadTasksCsv(); }
    catch (error) { import("sonner").then(({ toast }) => toast.error(error instanceof Error ? error.message : "Could not export tasks.")); }
    finally { setCsvBusy(false); }
  }

  return <>
    <header className="page-header"><h1 className="page-title">Settings</h1></header>
    <main className="page-content settings-content">
      <Tabs.Root defaultValue="general">
        <Tabs.List className="tabs-list" aria-label="Settings sections"><Tabs.Trigger value="general">General</Tabs.Trigger><Tabs.Trigger value="appearance">Appearance</Tabs.Trigger><Tabs.Trigger value="integrations">Integrations</Tabs.Trigger><Tabs.Trigger value="tags">Tags</Tabs.Trigger><Tabs.Trigger value="data">Data</Tabs.Trigger><Tabs.Trigger value="account">Account</Tabs.Trigger></Tabs.List>
        <Tabs.Content value="general" className="settings-panel">
          <label>Timezone<select value={prefs.timezone} onChange={(event) => update.mutate({ timezone: event.target.value })}>{timezones.map((timezone) => <option key={timezone}>{timezone}</option>)}</select></label>
          <label>Default task duration<input type="number" min={5} max={720} step={5} value={durationDraft ?? String(prefs.defaultDurationMinutes)} onChange={(event) => setDurationDraft(event.target.value)} onBlur={() => {
            if (durationDraft === null) return;
            const value = Number(durationDraft);
            if (Number.isInteger(value) && value >= 5 && value <= 720 && value !== prefs.defaultDurationMinutes) update.mutate({ defaultDurationMinutes: value });
            setDurationDraft(null);
          }} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} /></label>
          <label>Week starts on<select value={prefs.weekStart} onChange={(event) => update.mutate({ weekStart: Number(event.target.value) })}><option value={1}>Monday</option><option value={0}>Sunday</option><option value={6}>Saturday</option></select></label>
          <label>Time format<select value={prefs.timeFormat} onChange={(event) => update.mutate({ timeFormat: event.target.value as typeof prefs.timeFormat })}><option value="12h">12 hour</option><option value="24h">24 hour</option></select></label>
          <label>Default calendar view<select value={prefs.defaultCalendarView} onChange={(event) => update.mutate({ defaultCalendarView: event.target.value as typeof prefs.defaultCalendarView })}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option><option value="list">List</option></select></label>
        </Tabs.Content>
        <Tabs.Content value="appearance" className="settings-panel">
          <label>Theme<select value={prefs.theme} onChange={(event) => update.mutate({ theme: event.target.value as typeof prefs.theme })}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
        </Tabs.Content>
        <Tabs.Content value="integrations" className="settings-panel">
          <section className="settings-integration"><div className="settings-integration-heading"><div><h2>Google Calendar</h2><p>{google.data?.status === "connected" ? `Connected as ${google.data.connectedEmail ?? "Google account"}` : "Not connected"}</p></div><span className={`connection-status${google.data?.status === "connected" ? " is-connected" : ""}`}>{google.data?.status === "connected" ? "Connected" : "Reconnect required"}</span></div>
            <div className="settings-integration-actions"><button className="secondary-button" onClick={() => void signIn("google", { callbackUrl: "/settings" })}>{google.data?.status === "connected" ? "Reconnect" : "Connect Google Calendar"}</button><button className="secondary-button" onClick={() => { void google.refetch(); window.dispatchEvent(new Event("daymark:refresh-calendar")); }}><RefreshCw size={14} />Refresh events</button></div>
            {google.data?.status === "connected" && (calendars.isPending ? <Skeleton rows={3} /> : calendars.isError ? <ErrorState message={calendars.error.message} onRetry={() => void calendars.refetch()} /> : <fieldset className="calendar-checklist"><legend>Show calendars</legend>{calendars.data.calendars.map((calendar) => <label key={calendar.id}><input type="checkbox" checked={selectedIds.includes(calendar.id)} onChange={(event) => {
              const nextIds = event.target.checked ? [...new Set([...selectedIds, calendar.id])] : selectedIds.filter((id) => id !== calendar.id);
              update.mutate({ selectedCalendarIds: nextIds });
              window.dispatchEvent(new Event("daymark:refresh-calendar"));
            }} /><span className="calendar-color-dot" style={{ background: calendar.color }} /><span>{calendar.summary}{calendar.primary ? " · Primary" : ""}</span></label>)}</fieldset>)}
          </section>
        </Tabs.Content>
        <Tabs.Content value="tags" className="settings-panel"><TagManager /></Tabs.Content>
        <Tabs.Content value="data" className="settings-panel">
          <section className="settings-data-item"><div><h2>JSON backup</h2><p>Download your projects, tasks, notes, time blocks, tags, and settings.</p></div><a className="secondary-button" href="/api/export"><Download size={14} />Download JSON</a></section>
          <section className="settings-data-item"><div><h2>Tasks CSV</h2><p>Export every task, including parent IDs and deadlines.</p></div><button className="secondary-button" onClick={() => void exportCsv()} disabled={csvBusy}><Download size={14} />{csvBusy ? "Preparing…" : "Export CSV"}</button></section>
        </Tabs.Content>
        <Tabs.Content value="account" className="settings-panel"><AccountPanel /></Tabs.Content>
      </Tabs.Root>
    </main>
  </>;
}

function AccountPanel() {
  const account = useAccount();
  const [signingOut, setSigningOut] = useState(false);
  if (account.isPending) return <Skeleton rows={2} />;
  if (account.isError) return <ErrorState message={account.error.message} onRetry={() => void account.refetch()} />;
  const user = account.data?.user;
  const label = user?.name || user?.email || "Google account";
  return <>
    <section className="settings-data-item settings-account">
      <span className="account-avatar" aria-hidden="true">{label.charAt(0).toUpperCase()}</span>
      <div><h2>{label}</h2>{user?.email && user.email !== label && <p>{user.email}</p>}<p>Signed in with Google. Your projects and tasks are private to this account.</p></div>
    </section>
    <section className="settings-data-item"><div><h2>Sign out</h2><p>Sign out of Daymark on this device. Your data stays saved.</p></div>
      <button className="secondary-button" disabled={signingOut} onClick={() => { setSigningOut(true); void signOut({ redirectTo: "/" }); }}><LogOut size={14} />{signingOut ? "Signing out…" : "Sign out"}</button>
    </section>
  </>;
}

function TagManager() {
  const tags = useTags();
  const remove = useDeleteTag();
  const [pending, setPending] = useState<Tag | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  if (tags.isPending) return <Skeleton rows={3} />;
  if (tags.isError) return <ErrorState message={tags.error.message} onRetry={() => void tags.refetch()} />;
  return <section className="settings-tags">
    <p className="muted-copy">Tags you add to tasks. Deleting a tag removes it from every task; the tasks themselves stay.</p>
    {tags.data.tags.length ? <ul className="settings-tag-list">{tags.data.tags.map((tag) => <li key={tag.id}>
      <span className="calendar-color-dot" style={{ background: tag.color }} /><span>{tag.name}</span>
      <button className="icon-button danger-icon-button" aria-label={`Delete tag ${tag.name}`} title="Delete tag" onClick={() => { setPending(tag); setConfirmOpen(true); }}><Trash2 size={15} /></button>
    </li>)}</ul> : <p className="muted-copy">No tags yet. Add one from a task’s details.</p>}
    <ConfirmDialog open={confirmOpen} onOpenChange={setConfirmOpen} title={`Delete tag “${pending?.name ?? ""}”?`} description="It will be removed from every task that uses it. The tasks are not deleted. This can’t be undone." confirmLabel={remove.isPending ? "Deleting…" : "Delete tag"} onConfirm={() => pending && remove.mutate(pending.id, { onSuccess: () => setConfirmOpen(false) })} />
  </section>;
}
