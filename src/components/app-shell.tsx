"use client";

import { useEffect, useState } from "react";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DayPicker } from "react-day-picker";
import { CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, FolderKanban, Inbox, LayoutList, Monitor, Moon, MoreHorizontal, Plus, Search, Settings2, Sun, StickyNote, CalendarCheck2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { APP_NAME } from "@/lib/config";
import { useUIStore } from "@/stores/ui-store";
import { TaskDetailPanel } from "@/components/task/task-detail-panel";
import { useProjects } from "@/hooks/use-projects";
import { ProjectDot } from "@/components/task/project-dot";
import { QuickCapture } from "@/components/task/quick-capture";
import { SearchPalette } from "@/components/search-palette";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DateTime } from "luxon";
import { useTimeBlocks } from "@/hooks/use-time-blocks";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { applyTheme, currentTheme, type Theme } from "@/lib/theme";
import { infiniteTaskListOptions, taskListOptions, useTasks } from "@/hooks/use-tasks";
import { notesOptions } from "@/hooks/use-notes";
import { useQueryClient } from "@tanstack/react-query";

const views = [
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Today", icon: CalendarCheck2 },
  { href: "/upcoming", label: "Upcoming", icon: CalendarRange },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/tasks", label: "All tasks", icon: LayoutList },
  { href: "/notes", label: "Notes", icon: StickyNote },
];

const mobileViews = [
  { href: "/today", label: "Today", icon: CalendarCheck2 },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/projects", label: "Projects", icon: FolderKanban },
];

const mobileMoreViews = [
  { href: "/upcoming", label: "Upcoming", icon: CalendarRange },
  { href: "/tasks", label: "All tasks", icon: LayoutList },
  { href: "/notes", label: "Notes", icon: StickyNote },
  { href: "/settings", label: "Settings", icon: Settings2 },
];

function MobileMoreMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const active = mobileMoreViews.some(({ href }) => pathname.startsWith(href));
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><button type="button" data-active={active}><MoreHorizontal size={18} /><span>More</span></button></PopoverTrigger>
    <PopoverContent className="more-menu" side="top" align="end">
      <nav aria-label="More views">{mobileMoreViews.map(({ href, label, icon: Icon }) => <Link key={href} className="nav-item" href={href} aria-current={pathname.startsWith(href) ? "page" : undefined} onClick={() => setOpen(false)}><Icon size={16} /><span>{label}</span></Link>)}</nav>
    </PopoverContent>
  </Popover>;
}

function ProjectNavigation({ pathname, collapsed }: { pathname: string; collapsed: boolean }) {
  const [showArchived, setShowArchived] = useState(false);
  const projects = useProjects();
  const active = projects.data?.projects.filter((project) => project.status !== "archived") ?? [];
  const archived = projects.data?.projects.filter((project) => project.status === "archived") ?? [];
  return <>
    {active.map((project) => <Link className="nav-item project-nav-item" key={project.id} href={`/projects/${project.id}`} title={collapsed ? project.name : undefined} aria-current={pathname === `/projects/${project.id}` ? "page" : undefined}>
      <ProjectDot color={project.color} label={project.name} /><span>{project.name}</span><small>{project.progress.open}</small>
      <span className="sidebar-progress"><span style={{ width: `${project.progress.percent}%`, background: project.color }} /></span>
    </Link>)}
    {archived.length > 0 && <><button className="nav-item archived-toggle" aria-expanded={showArchived} onClick={() => setShowArchived((value) => !value)}><ChevronDown size={14} className="disclosure-chevron" /><span>Archived</span> <small>{archived.length}</small></button>{showArchived && archived.map((project) => <Link className="nav-item project-nav-item" key={project.id} href={`/projects/${project.id}`}><ProjectDot color={project.color} label={project.name} /><span>{project.name}</span></Link>)}</>}
  </>;
}

function MiniCalendar({ onSelect }: { onSelect: (date: Date, timezone: string) => void }) {
  const settings = useSettings();
  const [month, setMonth] = useState(() => new Date());
  const zone = settings.data?.settings.timezone ?? "Asia/Kolkata";
  const start = DateTime.fromJSDate(month).setZone(zone).startOf("month").minus({ days: 7 });
  const end = start.plus({ months: 2 });
  const blocks = useTimeBlocks(start.toUTC().toISO()!, end.toUTC().toISO()!);
  const upcoming = useTasks({ view: "upcoming", limit: "100" });
  const dayKeys = new Set([
    ...(blocks.data?.timeBlocks ?? []).filter((block) => block.status === "planned").map((block) => DateTime.fromISO(block.startAt).setZone(zone).toISODate()!),
    ...(upcoming.data?.items ?? []).filter((task) => !["done", "cancelled"].includes(task.status) && task.hardDeadline).map((task) => task.hardDeadline!),
  ]);
  const markedDays = [...dayKeys].map((day) => {
    const parsed = DateTime.fromISO(day, { zone });
    return new Date(parsed.year, parsed.month - 1, parsed.day);
  });
  return <DayPicker
    mode="single"
    showOutsideDays
    fixedWeeks
    month={month}
    onMonthChange={setMonth}
    modifiers={{ hasItems: markedDays }}
    modifiersClassNames={{ hasItems: "mini-calendar-has-items" }}
    onSelect={(date) => date && onSelect(date, zone)}
  />;
}

function subscribeSidebar(callback: () => void) {
  window.addEventListener("daymark:sidebar", callback);
  return () => window.removeEventListener("daymark:sidebar", callback);
}
const getSidebarCollapsed = () => localStorage.getItem("daymark-sidebar-collapsed") === "true";
const noopSubscribe = () => () => {};
const getIsMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const themeIcons = { system: Monitor, light: Sun, dark: Moon } as const;
const themeLabels = { system: "System theme", light: "Light theme", dark: "Dark theme" } as const;

function subscribeNetwork(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getNetworkSnapshot() { return navigator.onLine; }

// Pages that render without the app chrome and must not call the data APIs (signed-out visitors would get 401s).
const publicPaths = new Set(["/", "/login", "/offline"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return publicPaths.has(pathname) ? <>{children}</> : <SignedInShell>{children}</SignedInShell>;
}

function SignedInShell({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeSidebar, getSidebarCollapsed, () => false);
  const isMac = useSyncExternalStore(noopSubscribe, getIsMac, () => true);
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const theme: Theme = settings.data?.settings.theme ?? "system";
  const ThemeIcon = themeIcons[theme];
  function toggleSidebar() {
    localStorage.setItem("daymark-sidebar-collapsed", String(!collapsed));
    window.dispatchEvent(new Event("daymark:sidebar"));
  }
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const online = useSyncExternalStore(subscribeNetwork, getNetworkSnapshot, () => true);
  const pathname = usePathname();
  const router = useRouter();
  const selectedTaskId = useUIStore((state) => state.selectedTaskId);
  const closingTaskId = useUIStore((state) => state.closingTaskId);
  const panelTaskId = selectedTaskId ?? closingTaskId;
  const openCapture = useUIStore((state) => state.openCapture);
  const openSearch = useUIStore((state) => state.openSearch);

  const queryClient = useQueryClient();
  useEffect(() => {
    // Warm the main lists once the current page has loaded, so switching views shows data instead of a skeleton.
    // Params must match each page's own hook call exactly, or the cache keys won't line up.
    const timer = setTimeout(() => {
      for (const params of [{ view: "inbox", limit: "100" }, { view: "today", limit: "100" }, { view: "all", status: "next", limit: "100" }, { view: "all", status: "in_progress", limit: "100" }, { view: "all", status: "done", limit: "100" }]) void queryClient.prefetchQuery(taskListOptions(params));
      for (const view of ["all", "upcoming"]) void queryClient.prefetchInfiniteQuery(infiniteTaskListOptions({ view }));
      void queryClient.prefetchQuery(notesOptions());
    }, 1200);
    return () => clearTimeout(timer);
  // Once per app load; navigating between pages should not re-trigger it.
  }, [queryClient]);

  useEffect(() => {
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("daymark:unauthorized", onUnauthorized);
    return () => window.removeEventListener("daymark:unauthorized", onUnauthorized);
  }, [router]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      const overlayOpen = Boolean(document.querySelector('[role="dialog"]'));
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        if (target instanceof HTMLElement) target.closest("form")?.requestSubmit();
        return;
      }
      if (editing || overlayOpen || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() === "q") {
        event.preventDefault();
        openCapture();
      } else if (event.key === "?") {
        event.preventDefault();
        setShortcutsOpen(true);
      } else if (event.key.toLowerCase() === "t") router.push("/today");
      else if (event.key.toLowerCase() === "c") router.push("/calendar");
      else if (event.key.toLowerCase() === "i") router.push("/inbox");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openCapture, openSearch, pathname, router]);

  function cycleTheme() {
    const current = settings.data?.settings.theme ?? currentTheme();
    const next: Theme = current === "system" ? "light" : current === "light" ? "dark" : "system";
    // Saved to settings too, so the Settings page and other devices agree.
    updateSettings.mutate({ theme: next });
  }
  const tip = (label: string) => collapsed ? label : undefined;
  const savedTheme = settings.data?.settings.theme;
  useEffect(() => {
    // The saved setting wins over this browser's cached copy (e.g. changed on another device).
    if (savedTheme && savedTheme !== currentTheme()) applyTheme(savedTheme);
  }, [savedTheme]);

  return (
    <div className="app-frame" data-online={online}>
      {!online && <div className="offline-banner" role="status">You’re offline. Reconnect to load your tasks or save changes.</div>}
      <aside className="sidebar" data-collapsed={collapsed} aria-label="Main navigation">
        <div className="sidebar-head">
          {!collapsed && <Link className="brand" href="/today">{APP_NAME}</Link>}
          <button className="icon-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggleSidebar}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <div className="sidebar-content">
          <button className="sidebar-action capture-action" onClick={openCapture} title={tip("Quick capture (Q)")}><Plus size={16} /><span>Quick capture</span><kbd>Q</kbd></button>
          <button className="sidebar-action" onClick={openSearch} title={tip("Search")}><Search size={16} /><span>Search</span><kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd></button>
          <div className="mini-calendar-wrap">
            <MiniCalendar onSelect={(date, timezone) => {
              const key = DateTime.fromObject({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() }, { zone: timezone }).toISODate();
              if (key) router.push(`/calendar?date=${key}`);
            }} />
          </div>
          <div className="nav-section-label">Views</div>
          <nav aria-label="Smart views">
            {views.map(({ href, label, icon: Icon }) => <Link key={href} className="nav-item" href={href} title={tip(label)} aria-current={pathname === href ? "page" : undefined}><Icon size={16} /><span>{label}</span></Link>)}
          </nav>
          <div className="nav-section-label">Projects</div>
          <Link className="nav-item" href="/projects" title={tip("All projects")} aria-current={pathname === "/projects" ? "page" : undefined}><FolderKanban size={16} /><span>All projects</span></Link>
          <nav aria-label="Projects"><ProjectNavigation pathname={pathname} collapsed={collapsed} /></nav>
        </div>
        <div className="sidebar-foot">
          <Link className="sidebar-action" href="/settings" title={tip("Settings")}><Settings2 size={16} /><span>Settings</span></Link>
          <button className="sidebar-action theme-toggle" onClick={cycleTheme} title={tip(themeLabels[theme])} aria-label={`${themeLabels[theme]}, change theme`}><ThemeIcon key={theme} size={16} className="theme-icon" /><span>{themeLabels[theme]}</span></button>
        </div>
      </aside>
      <div className="app-main">{children}<div id="task-detail-host" />{panelTaskId && <TaskDetailPanel key={panelTaskId} taskId={panelTaskId} closing={!selectedTaskId} />}</div>
      <button className="quick-capture-fab" onClick={openCapture} aria-label="Quick capture"><Plus size={21} /></button>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {mobileViews.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}><Icon size={18} /><span>{label}</span></Link>)}
        <MobileMoreMenu pathname={pathname} />
      </nav>
      <QuickCapture />
      <SearchPalette />
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent aria-describedby="shortcuts-description">
          <DialogTitle className="dialog-title">Keyboard shortcuts</DialogTitle>
          <DialogDescription id="shortcuts-description" className="dialog-description">Use these shortcuts anywhere outside an editor.</DialogDescription>
          <dl className="shortcut-list">
            <div><dt><kbd>Q</kbd></dt><dd>Quick capture</dd></div>
            <div><dt><kbd>{isMac ? "⌘ K" : "Ctrl K"}</kbd></dt><dd>Search</dd></div>
            <div><dt><kbd>T</kbd></dt><dd>Today</dd></div>
            <div><dt><kbd>C</kbd></dt><dd>Calendar</dd></div>
            <div><dt><kbd>I</kbd></dt><dd>Inbox</dd></div>
            <div><dt><kbd>?</kbd></dt><dd>Show shortcuts</dd></div>
            <div><dt><kbd>Esc</kbd></dt><dd>Close the top dialog</dd></div>
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}
