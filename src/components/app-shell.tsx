"use client";

import { useEffect, useState } from "react";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Archive, Briefcase, CalendarDays, ChartNoAxesColumn, ChevronLeft, ChevronRight, CodeXml, LayoutList, Menu, Monitor, Moon, Plus, Search, Settings2, Sun, Target } from "lucide-react";
import { APP_NAME } from "@/lib/config";
import { useUIStore } from "@/stores/ui-store";
import { TaskDetailPanel } from "@/components/task/task-detail-panel";
import { QuickCapture } from "@/components/task/quick-capture";
import { SearchPalette } from "@/components/search-palette";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { applyTheme, currentTheme, type Theme } from "@/lib/theme";
import { infiniteTaskListOptions } from "@/hooks/use-tasks";
import { useParking } from "@/hooks/use-review";
import { TODAY_CACHE } from "@/hooks/use-today";
import { getNetworkSnapshot, subscribeNetwork } from "@/lib/network";
import { TimerAlert } from "@/components/today/timer-alert";
import { DropdownMenu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useQueryClient } from "@tanstack/react-query";

const views = [
  { href: "/", label: "Today", icon: Target, key: "D" },
  { href: "/week", label: "Week", icon: ChartNoAxesColumn, key: "W" },
  { href: "/calendar", label: "Calendar", icon: CalendarDays, key: "C" },
  { href: "/tasks", label: "Tasks", icon: LayoutList, key: "L" },
];

const moreViews = [
  { href: "/jobs", label: "Job applications", icon: Briefcase },
  { href: "/leetcode", label: "LeetCode", icon: CodeXml },
  { href: "/parking", label: "Parking lot", icon: Archive },
];
const isCurrent = (pathname: string, href: string) => href === "/" ? pathname === "/" : pathname.startsWith(href);

function subscribeSidebar(callback: () => void) {
  window.addEventListener("daymark:sidebar", callback);
  return () => window.removeEventListener("daymark:sidebar", callback);
}
const getSidebarCollapsed = () => localStorage.getItem("daymark-sidebar-collapsed") === "true";
const noopSubscribe = () => () => {};
const getIsMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const themeIcons = { system: Monitor, light: Sun, dark: Moon } as const;
const themeLabels = { system: "System theme", light: "Light theme", dark: "Dark theme" } as const;

// Pages that render without the app chrome and must not call the data APIs (signed-out visitors would get 401s).
const publicPaths = new Set(["/login", "/offline"]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return publicPaths.has(pathname) ? <>{children}</> : <SignedInShell>{children}</SignedInShell>;
}

function SignedInShell({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeSidebar, getSidebarCollapsed, () => false);
  const isMac = useSyncExternalStore(noopSubscribe, getIsMac, () => true);
  const settings = useSettings();
  const updateSettings = useUpdateSettings();
  const parked = useParking().data?.count;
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
      void queryClient.prefetchInfiniteQuery(infiniteTaskListOptions({ view: "all" }));
    }, 1200);
    return () => clearTimeout(timer);
  // Once per app load; navigating between pages should not re-trigger it.
  }, [queryClient]);

  useEffect(() => {
    const onUnauthorized = () => { localStorage.removeItem(TODAY_CACHE); router.replace("/login"); };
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
      } else if (event.key.toLowerCase() === "d") router.push("/");
      else if (event.key.toLowerCase() === "w") router.push("/week");
      else if (event.key.toLowerCase() === "c") router.push("/calendar");
      else if (event.key.toLowerCase() === "l") router.push("/tasks");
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
      {!online && <div className="offline-banner" role="status">You’re offline. You can look, but changes need a connection.</div>}
      <aside className="sidebar" data-collapsed={collapsed} aria-label="Main navigation">
        <div className="sidebar-head">
          {!collapsed && <Link className="brand" href="/">{APP_NAME}</Link>}
          <button className="icon-button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggleSidebar}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
        <div className="sidebar-content">
          <button className="sidebar-action capture-action" onClick={openCapture} title={tip("Quick capture (Q)")}><Plus size={16} /><span>Quick capture</span><kbd>Q</kbd></button>
          <button className="sidebar-action" onClick={openSearch} title={tip("Search")}><Search size={16} /><span>Search</span><kbd>{isMac ? "⌘K" : "Ctrl K"}</kbd></button>
          <nav aria-label="Main">
            {views.map(({ href, label, icon: Icon, key }) => <Link key={href} className="nav-item" href={href} title={tip(`${label} (${key})`)} aria-current={isCurrent(pathname, href) ? "page" : undefined}><Icon size={16} /><span>{label}</span><kbd>{key}</kbd></Link>)}
            {moreViews.map(({ href, label, icon: Icon }) => <Link key={href} className="nav-item" href={href} title={tip(label)} aria-current={isCurrent(pathname, href) ? "page" : undefined}><Icon size={16} /><span>{label}</span>{href === "/parking" && Boolean(parked) && <kbd aria-label={`${parked} saved`}>{parked}</kbd>}</Link>)}
          </nav>
        </div>
        <div className="sidebar-foot">
          <Link className="sidebar-action" href="/settings" title={tip("Settings")}><Settings2 size={16} /><span>Settings</span></Link>
          <button className="sidebar-action theme-toggle" onClick={cycleTheme} title={tip(themeLabels[theme])} aria-label={`${themeLabels[theme]}, change theme`}><ThemeIcon key={theme} size={16} className="theme-icon" /><span>{themeLabels[theme]}</span></button>
        </div>
      </aside>
      <div className="app-main">{children}<div id="task-detail-host" />{panelTaskId && <TaskDetailPanel key={panelTaskId} taskId={panelTaskId} closing={!selectedTaskId} />}</div>
      <button className="quick-capture-fab" onClick={openCapture} aria-label="Quick capture"><Plus size={21} /></button>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {views.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined}><Icon size={18} /><span>{label}</span></Link>)}
        <DropdownMenu>
          <MenuTrigger asChild><button data-active={[...moreViews, { href: "/settings" }].some(({ href }) => isCurrent(pathname, href))}><Menu size={18} /><span>Menu</span></button></MenuTrigger>
          <MenuContent>
            {moreViews.map(({ href, label, icon: Icon }) => <MenuItem key={href} asChild><Link className="menu-item" href={href}><Icon size={16} />{label}{href === "/parking" && Boolean(parked) && <small>{parked}</small>}</Link></MenuItem>)}
            <MenuItem onSelect={openSearch}><Search size={16} />Search</MenuItem>
            <MenuItem asChild><Link className="menu-item" href="/settings"><Settings2 size={16} />Settings</Link></MenuItem>
          </MenuContent>
        </DropdownMenu>
      </nav>
      <QuickCapture />
      <TimerAlert />
      <SearchPalette />
      <Dialog open={shortcutsOpen} onOpenChange={setShortcutsOpen}>
        <DialogContent aria-describedby="shortcuts-description">
          <DialogTitle className="dialog-title">Keyboard shortcuts</DialogTitle>
          <DialogDescription id="shortcuts-description" className="dialog-description">Use these shortcuts anywhere outside an editor.</DialogDescription>
          <dl className="shortcut-list">
            <div><dt><kbd>Q</kbd></dt><dd>Save to the parking lot</dd></div>
            <div><dt><kbd>{isMac ? "⌘ K" : "Ctrl K"}</kbd></dt><dd>Search</dd></div>
            <div><dt><kbd>D</kbd></dt><dd>Today</dd></div>
            <div><dt><kbd>W</kbd></dt><dd>Week</dd></div>
            <div><dt><kbd>C</kbd></dt><dd>Calendar</dd></div>
            <div><dt><kbd>L</kbd></dt><dd>Task list</dd></div>
            <div><dt><kbd>T</kbd></dt><dd>Calendar: jump to today</dd></div>
            <div><dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>Calendar: day, week, month, list</dd></div>
            <div><dt><kbd>?</kbd></dt><dd>Show shortcuts</dd></div>
            <div><dt><kbd>Esc</kbd></dt><dd>Close the top dialog</dd></div>
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}
