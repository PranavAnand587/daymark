# SPEC.md — Daymark V1   (place at docs/SPEC.md)

## 00. Revision 3: Today first (overrides everything below where they disagree)
- **Home is Today** (`/`, PWA `start_url`, sign-in redirect). At most four blocks in order, the current one large with Start; the rest small. Above them, one line of hard deadlines due within 3 days (overdue ones are left to Tasks). No counts, badges or lists.
- **Blocks** (`day_blocks`) are separate from calendar `time_blocks`. Types: learning, leetcode, jobs, paid_work, project, other, plus an optional label ("Stage work", "Maths"). Statuses: planned, running, done, skipped; a paused block is `planned` with banked seconds. Next actions carry over per type and label (`next_actions`). Editing today never changes the template.
- **Weekly template:** `settings.week_template` (null = default in `src/lib/blocks.ts`), edited in Settings. The `days` primary key makes creating a day twice impossible. "Day off" covers a range and never counts against a week.
- **The day** is Asia/Kolkata and changes at 04:00 (`dayOf()`), whatever the calendar timezone is.
- **Timer:** server timestamps; one running block, enforced by a partial unique index. Alerts once at the planned time while the app is open, and keeps counting. After 4 hours, finishing asks for the real time. A block left running past 04:00 must be closed first.
- **Proof** is required for done (database check too). Skipping is always allowed, with an optional reason.
- **Bad day:** the open blocks become skipped ("bad day") and two short ones appear (LeetCode 30, jobs 15). Undo works the same day; work already started is kept in place of the original.
- **Parking lot:** Q and + save one line to `tasks.parked_at` and close. Parked rows stay out of every task list, search and email. The list opens on Sunday: delete, keep, make a task. Smart capture stays on Calendar and Tasks.
- **Jobs** (`job_applications`): plain list by status. Finishing a jobs block offers to add one. `applied` for 7 days with no next action shows in the week view.
- **LeetCode** (`leetcode_attempts`, one row per attempt): not solved alone returns after 3 days, then 10 days after each failed redo; solved alone stops it.
- **Week** (`/week`): minutes per type this week and the one before, days, proof, totals, "What got in the way?" (`week_reviews`), copy as Markdown. Blocks set aside by a bad day or day off aren't counted; days never opened aren't either.
- **Offline:** Today opens read-only from the last copy saved on the device.
- **Shortcuts added:** `D` Today, `W` Week.

## 0. Revision 2 (overrides the sections below where they disagree)
- **One owner.** Only `OWNER_EMAIL` can sign in (`signIn` callback, middleware, `requireOwner()`). No landing page: `/` redirects to `/calendar`; `/login` is a single sign-in panel.
- **Calendar is home** (`/calendar`, PWA `start_url`). Week view on desktop, Day on phones. Right-hand task panel (phone: drawer) with a smart capture field and three filters: *To plan* (open tasks with no upcoming planned block, inbox included), *Due soon* (deadline within 7 days), *Overdue*; plus search and a project select. Each row: checkbox, title, deadline, estimate, and "Find me a slot" (books the next free gap 09:00–21:00 around Daymark blocks and Google events, with Undo). Rows drag onto the calendar.
- **Less clicking.** Click/drag an empty slot → inline field → Enter creates a task + block (single click = default duration; month view = soft deadline that day). Every block has a checkbox; ticking a task's last planned block completes the task (Undo toast). Clicking a task-linked block or deadline opens the task panel; blocks without a task and Google events keep the small popover.
- **Unfinished banner.** Planned blocks that ended before today (last 7 days): *Move to today* (next free slots today), *They're done*, *Clear* (cancel).
- **Screens:** Calendar, Tasks, Settings only. `/tasks` has view chips All / Inbox / Today / Upcoming / Done, filters (project via `?projectId=`, priority, tag via `?tagId=`, search), group and sort. Inbox, Today, Upcoming, Notes, Projects pages are removed. Projects are managed in Settings → Projects (create, rename, colour, archive, delete with counts). Notes are edited inline in the task panel. Search: project → `/tasks?projectId=`, note → its task.
- **Smart capture** (`src/lib/capture.ts`, used by Q, the calendar panel and Tasks): `Dentist fri 3pm`, `Gym 6-7:30am`, `Pay rent fri !high #Flat`, `Report by 20 dec` (hard), `~45m`, `every monday`. A time puts it on the calendar; a date alone is a soft deadline (`by`/`due` → hard). Chips preview what was understood and can be dismissed.
- **Recurring tasks:** `tasks.recurrence` ∈ daily, weekdays, weekly, monthly, yearly. Completing (either `/complete` or PATCH status done) clears it on the finished task and creates the next copy with deadlines shifted, tags copied and a block at the same local time if the task had one.
- **Morning email** (opt-in, Settings → General): Resend via `RESEND_API_KEY` (`DIGEST_FROM` optional). Vercel Cron calls `GET /api/digest` at 01:30 UTC (07:00 IST) with `Bearer CRON_SECRET`; `POST /api/digest` sends one now. Contents: today's blocks + Google events, overdue, due today, hard deadlines tomorrow.
- **Shortcuts:** `C` Calendar, `L` Tasks, `Q` capture, `Ctrl/⌘K` search; on the calendar `T`, `←/→`, `1–4`.
- **Env additions:** `OWNER_EMAIL` (required); `RESEND_API_KEY`, `DIGEST_FROM`, `CRON_SECRET` (optional).

## 1. Goal
One person dumps everything from their head into an Inbox, organises it into projects with nested tasks and notes, gives tasks hard and soft deadlines, and time-blocks work on a calendar that also shows their real Google Calendar events. Works on desktop and as an installable PWA on a phone.

Capture first, organise later. The Inbox is not the schedule: having 40 inbox items must never imply 40 things to do today.

## 2. Environment variables (`.env.example` must contain exactly these)
```
DATABASE_URL=            # Supabase *transaction pooler* URI (port 6543), used by the app
DIRECT_URL=              # Supabase *session pooler* URI (port 5432), used only by drizzle-kit migrations
AUTH_SECRET=             # openssl rand -base64 32
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
TOKEN_ENCRYPTION_KEY=    # openssl rand -base64 32  (32 bytes, base64)
AUTH_URL=http://localhost:3000   # set to the production URL on Vercel
```
- App DB client: `postgres(DATABASE_URL, { prepare: false })` (required for the transaction pooler).
- `drizzle.config.ts` uses `DIRECT_URL`.
- App must fail fast at startup with a readable error if a required var is missing.

## 3. Auth and Google (one OAuth flow does both sign-in and calendar access)
- Auth.js Google provider, JWT session strategy, no adapter.
- Authorization params: `scope: "openid email profile https://www.googleapis.com/auth/calendar.readonly"`, `access_type: "offline"`, `prompt: "consent"`.
- `signIn` callback: return false unless `profile.email` exists and `email_verified` is true. Sign-up is open to any Google account.
- On sign-in (jwt callback, when `account` is present): if `account.refresh_token` exists, encrypt it and upsert into `google_connection` (one row per user, keyed by `owner_email`). Also store `google_account_email`, scope, and set `status = 'connected'`.
- `getGoogleAccessToken()` (server only): load row, decrypt refresh token, exchange at `https://oauth2.googleapis.com/token`, cache the access token in memory until ~60s before expiry. On `invalid_grant` or 401 set `status = 'needs_reauth'` and throw a typed `GoogleAuthError`.
- If the row is missing or `needs_reauth`, the UI shows a banner "Reconnect Google Calendar" whose button calls `signIn("google")` (forces consent, yields a fresh refresh token).
- Middleware: every route except `/login`, `/api/auth/*`, `/manifest.webmanifest`, `/sw.js`, `/icons/*`, `/offline` requires a session; unauthenticated → redirect to `/login`. Login page is a single "Continue with Google" button.

## 4. Data model (Drizzle, Postgres)
Use `uuid` primary keys (`defaultRandom()`), `created_at`/`updated_at` `timestamptz` defaults, and enums as Postgres enums. Every data table has `owner_email text not null` (lowercased Google email); all reads and writes are filtered by it.

**projects**: id, name (not null), description, color (hex, from preset palette), status enum(`active`,`on_hold`,`completed`,`archived`) default active, start_date date null, target_date date null, sort_order double precision, timestamps.

**tasks**: id, project_id → projects (on delete set null), parent_id → tasks (on delete cascade), title (not null), description text, status enum(`inbox`,`next`,`in_progress`,`waiting`,`done`,`cancelled`) default `inbox`, priority enum(`none`,`low`,`medium`,`high`,`urgent`) default `none`, hard_deadline date null, soft_deadline date null, estimated_minutes int null, completed_at timestamptz null, sort_order double precision, idempotency_key uuid unique null, timestamps.
- Indexes: (parent_id), (project_id), (status), (hard_deadline), (soft_deadline).
- Check: `soft_deadline <= hard_deadline` when both set is **not** enforced; show a gentle warning in UI only.
- Hierarchy rules (implement in `src/lib/hierarchy.ts`, unit-tested): max depth 5 (top-level = depth 1); reject setting a parent that is the task itself or any descendant; a subtask moved under a new parent inherits that parent's `project_id`; changing a parent task's project asks whether to move subtasks too (default yes).
- Inbox = tasks with `status = 'inbox'` and `parent_id is null`. Giving an inbox task a project, or changing its status, moves it out of the Inbox: assigning a project sets status to `next` if it was `inbox`.

**notes**: id, project_id null (cascade), task_id null (cascade), title, content text (Markdown), idempotency_key unique null, timestamps. A note with neither is a "general note". Check: not both project_id and task_id set.

**time_blocks**: id, task_id → tasks (on delete cascade) null, title, start_at timestamptz, end_at timestamptz, status enum(`planned`,`completed`,`cancelled`) default planned, google_event_id text null (reserved, unused in V1), idempotency_key unique null, timestamps. Check `end_at > start_at`. Index (start_at). Overlaps are allowed; the calendar shows them side by side. Completing a block does **not** complete its task.

**tags**: id, name (unique, case-insensitive via lower() unique index), color. **task_tags**: task_id, tag_id (composite pk, cascade both).

**settings** (one row per user, primary key `owner_email`): timezone default `Asia/Kolkata`, default_duration_minutes default 60, week_start smallint default 1 (Mon), default_calendar_view enum(`day`,`week`,`month`,`list`) default `week`, theme enum(`system`,`light`,`dark`) default system, time_format enum(`12h`,`24h`) default `12h`, selected_calendar_ids text[] default `{}`, sidebar_collapsed boolean default false.

**google_connection** (one row per user, primary key `owner_email`): google_account_email, encrypted_refresh_token (iv:tag:ciphertext, base64), scope, status enum(`connected`,`needs_reauth`), last_event_fetch_at, timestamps.

Migrations: `npm run db:generate` then `db:migrate` must build a fresh DB from scratch. Commit the generated SQL in `/drizzle`. Settings row is created lazily on first read.

## 5. API surface (route handlers, all behind `requireOwner()`, Zod-validated)
| Resource | Endpoints |
|---|---|
| tasks | `GET /api/tasks` (params: `view`=inbox\|today\|upcoming\|all, `projectId`, `status`, `priority`, `tagId`, `q`, `limit`, `cursor`); `POST /api/tasks`; `GET/PATCH/DELETE /api/tasks/[id]`; `GET /api/tasks/[id]/tree` (descendants); `POST /api/tasks/[id]/complete` body `{ completeSubtasks: boolean }`; `POST /api/tasks/reorder` |
| projects | `GET/POST /api/projects`; `GET/PATCH/DELETE /api/projects/[id]` (GET returns progress counts); `POST /api/projects/reorder` |
| notes | `GET /api/notes` (params `projectId`,`taskId`,`general`); `POST`; `PATCH/DELETE /api/notes/[id]` |
| time blocks | `GET /api/time-blocks?start&end&taskId`; `POST`; `PATCH/DELETE /api/time-blocks/[id]` |
| tags | `GET/POST /api/tags`; `PATCH/DELETE /api/tags/[id]`; tag assignment via task PATCH `tagIds` |
| search | `GET /api/search?q=` → up to 8 each of tasks, projects, notes, tags (case-insensitive `ILIKE`) |
| settings | `GET/PATCH /api/settings` |
| google | `GET /api/google/status`; `GET /api/google/calendars`; `GET /api/google/events?start&end` (ISO) |
| export | `GET /api/export` → one JSON download (all tables, nested tasks as flat rows with `parent_id`) |

Dates in API: ISO 8601 strings; deadlines `YYYY-MM-DD`.

## 6. Layout
**Desktop (≥ 1024px)**: persistent left sidebar (264px), main workspace, optional right detail panel (420px, resizable 360–560px) that opens when a task is selected without navigating away.
**Tablet (768–1023px)**: sidebar collapses to icons; detail panel overlays.
**Mobile (< 768px)**: no sidebar. Bottom nav: Today, Inbox, Calendar, Projects, More (More → All tasks, Upcoming, Notes, Settings, search). Floating "+" quick-capture button above the nav. Task detail is a full-screen sheet. Minimum touch target 44px. No horizontal page scroll.

**Sidebar (top → bottom)**: app name "Daymark" (read from `src/lib/config.ts`) + collapse button; Quick capture button (shows `Q`); Search button (shows `⌘K`); mini calendar (react-day-picker, month nav, today highlighted, small dot on days having time blocks or hard deadlines; clicking a day goes to `/calendar?date=YYYY-MM-DD` in Day view); smart views — Inbox (count), Today (count), Upcoming, All tasks, Notes; Projects section with "+" and each project: color dot, name, open-task count, thin progress bar (non-archived only; archived collapsed under "Archived"); bottom: Settings, theme toggle. Sidebar scrolls independently; collapsed state persisted in `settings.sidebar_collapsed`.

## 7. Screens
All screens need: loading skeleton, empty state with a primary action, error state with Retry.

**/inbox** — single-line add field pinned at top (Enter adds, stays focused for rapid entry). List of inbox tasks newest first. Each row: checkbox, title, hover/focus actions: set project (popover), set priority, set deadline, delete. Bulk select (checkbox on hover, shift-click range) with bar: Move to project, Set priority, Delete. Empty: "Nothing waiting in your inbox."

**/today** — header with today's date in settings timezone. Sections in this order, each collapsible, hidden when empty except Scheduled:
1. **Overdue** — hard_deadline < today, not done/cancelled.
2. **Scheduled today** — time blocks today in start order with times; checkbox marks the *block* complete; clicking opens the task.
3. **Due today** — hard or soft deadline = today, not done, not already shown above.
4. **Ready to schedule** — status `next` or `in_progress`, not done, no planned block today, not already shown above. Each row has a "Schedule" button → popover with start time (default: next free half-hour today) and duration (default = estimate or settings default) → creates a time block.
5. **Done today** — tasks completed today (collapsed by default).
Empty Scheduled: "Your schedule is clear." with a "Plan the day" link scrolling to Ready to schedule. Show `DeadlineLabel` with distinct styles for hard vs soft.

**/upcoming** — groups: Overdue, Today, Tomorrow, This week, Next week, Later, No deadline excluded. Based on hard_deadline, falling back to soft_deadline (label shows which). Filters: project, priority, status, tag.

**/tasks** — all tasks. Group-by selector: None, Project, Status, Priority. Sort selector. Filters as above plus text filter. Shows top-level tasks with expand chevrons for subtasks. Cursor pagination, 50 per page, "Load more". Multi-select with the same bulk bar as Inbox. Done/cancelled hidden unless filter `status` includes them.

**/projects** — grid-free list (rows): color dot, name, status, progress (done/total), target date, next hard deadline. "New project" is an inline row: type a name, Enter creates (color auto-assigned from palette, rest editable later).

**/projects/[id]** — header (name editable inline, status select, target date, color). Tabs: **Overview** (description editable, progress, open tasks count, upcoming deadlines list, "last 5 completed"), **Tasks** (nested tree with inline add at each level, expand/collapse all, "Add task" row), **Notes** (list + editor), **Calendar** (read-only FullCalendar week of this project's time blocks, plus link to full calendar). Progress = done / (all non-cancelled tasks in project, at every depth).

**/notes** — two-pane: list (title, snippet, date; filter: all / general / project / task) and editor. Editor = textarea with monospace toggle plus Preview toggle (react-markdown). Toolbar buttons insert Markdown for heading, bold, italic, list, checklist, link, code. Autosave 800ms after last keystroke; status text "Saving…" / "Saved" / "Couldn't save — Retry". Flush on blur and on route change; warn on tab close if unsaved. Never lose text on a failed save: keep the local draft and retry.

**/calendar** — see §8.

**/settings** — sections via tabs: General (timezone select, default task duration, week start, time format, default calendar view), Appearance (theme), Integrations (Google: status, connected email, calendar checklist with color dots, "Reconnect", "Refresh events"; never show tokens), Data (Download JSON backup via `/api/export`, Export tasks CSV client-side from `/api/tasks?view=all`). Changes save immediately with a toast.

## 8. Calendar (the core screen)
- FullCalendar with `daygrid`, `timegrid`, `list`, `interaction`, `luxon3`; `timeZone` = settings timezone (via luxon plugin), `firstDay` = week_start, `nowIndicator`, `slotDuration` 15 min with `snapDuration` 15 min, `slotMinTime` 06:00, `slotMaxTime` 24:00, scroll to current time on load, `height: "100%"`, `editable`, `droppable`, `eventResizableFromStart`, `selectable`.
- Header: prev / Today / next, range title, view switcher (Day, Week, Month, List), Google status chip (Connected / Reconnect), Refresh, "Show deadlines" toggle. Mobile default view = Day.
- Load events with `events` as a function for the visible range (+1 day buffer): fetch `/api/time-blocks`, `/api/google/events`, and tasks with deadlines in range, in parallel via TanStack Query. If Google fails, still render the rest and show the banner; never block the calendar on Google.
- Event kinds, distinguishable by more than color:
  - **Time block**: solid, project color (neutral if no project), task title. Completed = reduced opacity + strikethrough + check icon. Editable (move/resize).
  - **Google event**: neutral muted fill with a left border in the Google calendar color and a small "G" glyph; `editable: false`; clicking opens a read-only popover (title, time, calendar, location, "Open in Google Calendar" link using `htmlLink`). Declined events hidden. All-day Google events go in the all-day row.
  - **Deadlines** (when toggle on): all-day row. Hard = solid flag icon + title; soft = outlined flag icon, dashed border. Not draggable. Click opens task.
- **Unscheduled panel** (desktop: collapsible right-hand panel, 280px, remembers state; mobile: bottom drawer via a "Unscheduled" button): tasks that are not done/cancelled, status not `inbox`, with no planned time block in the future; filter by project and priority; each item shows title, estimate (or "—"), deadline label. Items are draggable via FullCalendar `Draggable` (`itemSelector`, `eventData` returning `{ title, duration, extendedProps: { taskId } }`).
- **Drop** (`eventReceive`): immediately remove the temporary event, POST a time block with `start` and `end = start + (estimated_minutes ?? default_duration)`, then refetch/insert; snap to 15 min. Toast "Scheduled — Undo" (undo deletes the block).
- **Move / resize** (`eventDrop`, `eventResize`): optimistic; PATCH start/end; revert via `info.revert()` + toast on failure. Dragging a time block into the all-day area is rejected.
- **Click empty slot / drag-select** (`select`): popover with title field, optional task combobox (search tasks), start/end pre-filled (default length = default duration for single click). Enter creates. A block with no task is allowed.
- **Click a time block**: popover with task title (link opens detail panel), time range editable, "Mark done" (block only), "Unschedule" (delete block), "Open task".
- **Keyboard**: `T` jump to today, `←/→` previous/next period when focus isn't in an input, `1/2/3/4` Day/Week/Month/List.
- Overlap: allowed, rendered side by side by FullCalendar. No warning dialog needed in V1.
- Google events fetched via `/api/google/events`: for each id in `settings.selected_calendar_ids` (default: the primary calendar), call Calendar API `events.list` with `singleEvents=true`, `orderBy=startTime`, `timeMin`/`timeMax`, `maxResults=250`, `fields` limited to what's rendered; merge; return `{ id, calendarId, calendarColor, title, start, end, allDay, htmlLink, location, status }`. Cache per (range, calendars) in TanStack Query with `staleTime` 2 min, refetch on window focus and every 5 minutes while the tab is visible. Do not describe this as real-time.

## 9. Task detail (panel on desktop, full-screen sheet on mobile)
Editable inline, autosave on blur/Enter (debounced 400ms for text), each field optimistic:
title; checkbox (complete); status; priority; project; parent task (searchable select, excludes self/descendants, respects depth); hard deadline; soft deadline (date pickers + clear button; soft after hard shows a warning text); estimated duration (input in minutes with quick chips 15/30/60/90/120); tags (combobox, create-on-enter); description (Markdown textarea); **Subtasks** (collapsible tree, inline add at any level with Enter, indent/outdent with Tab / Shift+Tab, "3/7 done" counter, reorder via the row menu "Move up/Move down"; drag handle reorder with `@dnd-kit` only if budget remains); **Notes** (list of this task's notes + "Add note", opens the same editor inline); **Time blocks** (list with date/time, delete; "Schedule…" button opens the same schedule popover as Today with date + time + duration pickers — this is also the touch-friendly alternative to drag); Created/Updated/Completed timestamps.
- Completing a task with open subtasks → confirm dialog with three choices: "Complete all (N subtasks)", "Complete only this task", "Cancel".
- Un-completing sets status back to `next` and clears `completed_at`.
- Deleting → confirm dialog stating "This will also delete N subtasks and M time blocks." Notes attached to the task are deleted too and counted.
- Deadline vs schedule are visually and conceptually separate: deadlines are labels with flag icons; scheduled time is a clock icon with a time range.

## 10. Quick capture, search, shortcuts
- **Quick capture** (`Q`, sidebar button, mobile FAB): modal with a Task / Note switch (default Task). Task: title (autofocus), optional project select, optional hard deadline, optional priority. `Enter` saves and closes; `Shift+Enter` saves and keeps the modal open for another entry; `Esc` closes. Note: title + content; saves to general notes unless a project is chosen. Task with no project lands in Inbox.
- **Search** (`⌘/Ctrl+K`, cmdk palette): debounced 200ms, grouped Tasks / Projects / Notes / Tags, arrow keys + Enter, Enter on a task opens the detail panel, on a project navigates, on a note opens `/notes?id=`, on a tag opens `/tasks?tagId=`. Empty query shows recent 5 tasks.
- **Shortcuts** (ignored while focus is in input/textarea/contenteditable or a dialog is open, except Esc and ⌘/Ctrl+Enter): `Q` capture, `⌘/Ctrl+K` search, `T` Today, `C` Calendar, `I` Inbox, `⌘/Ctrl+Enter` save current form, `Esc` close top-most overlay. Show shortcut hints in tooltips. A `?` key opens a small shortcuts cheat sheet dialog.

## 11. PWA and offline (V1 level only)
- `src/app/manifest.ts`: name "Daymark", short_name "Daymark", `display: "standalone"`, `start_url: "/today"`, `theme_color` and `background_color` from the palette, icons 192, 512 and a maskable 512. Generate icons with a one-off script (`scripts/make-icons.mjs` using `sharp` as a devDependency) from a simple SVG mark; commit the PNGs to `public/icons`.
- Hand-written `public/sw.js` (no PWA plugin): precache the offline page and static assets (`/_next/static/*`, icons), cache-first for those; **network-only** for HTML, `/api/*` and anything authenticated; if a navigation fails, serve `/offline` ("You're offline. Reconnect to see your tasks."). Register only in production. Bump a `CACHE_VERSION` constant to invalidate.
- Show an offline banner when `navigator.onLine` is false; disable create/edit actions with an explanatory tooltip rather than silently failing. No offline queue in V1.
- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`; respect safe-area insets for the bottom nav.

## 12. Visual design (be strict; this must not look like a generic AI dashboard)
- Character: calm, editorial, dense but not cluttered; closest references are Linear (density, interaction quality) and Things 3 (task rows). Do not copy their UI.
- **Type**: Geist Sans (via `next/font`) for UI, Geist Mono only for keyboard hints and times in tooltips. Base 14px/20px, small 12px/16px, section labels 11px uppercase with 0.04em tracking in muted color, page title 20px/28px weight 600. Use `font-variant-numeric: tabular-nums` for times, counts and dates. Maximum 4 font sizes in the app.
- **Color tokens** (CSS variables, both themes; define in `globals.css`, Tailwind reads them):
  - Light: bg `#FAFAF8`, surface `#FFFFFF`, sunken `#F3F2EE`, border `#E7E5E0`, text `#1C1B19`, muted `#6F6C66`, accent `#2E5E4E`, accent-fg `#FFFFFF`.
  - Dark: bg `#141413`, surface `#1B1B19`, sunken `#111110`, border `#2A2926`, text `#ECEAE5`, muted `#8F8B84`, accent `#6FB59C`, accent-fg `#0E1512`.
  - Semantic: danger `#C2410C`-family for overdue, warning amber for soft-deadline-passed, success = accent. Priority: urgent = filled red flag, high = orange flag, medium = outlined blue flag, low = gray flag, none = nothing. **Priority and deadline state must also be conveyed by icon shape or text, never color alone.**
  - Project palette (10 muted hues, each with light/dark variants, defined once in `src/lib/palette.ts`); used only as small dots, event left-borders, and progress bars.
- **Shape**: radius 6px for controls, 8px for popovers/dialogs, 4px for chips; no pill-shaped buttons except tags. No shadows except popovers/dialogs (one soft shadow token). 1px borders only where they separate regions; prefer spacing and background steps (bg → surface → sunken). No gradients. No decorative illustrations. No nested cards.
- **Density**: task row height 36px (44px on touch), 8px spacing grid, sidebar items 32px.
- **States**: every interactive element has visible `:focus-visible` (2px accent ring, 2px offset), hover, active and disabled styles. Contrast ≥ 4.5:1 for text in both themes.
- **Motion** (Emil Kowalski principles): 120–200ms, `cubic-bezier(0.2, 0, 0, 1)` ease-out for enter, ease-in 100ms for exit; animate only `opacity` and `transform`; panel slide 180ms, dialog fade+scale from 0.98, checkbox check draw 150ms, row removal collapses over 150ms; drag feedback = slight lift (scale 1.02 + token shadow). Respect `prefers-reduced-motion` (disable all but opacity fades). Do not animate lists on initial load.
- **Copy** is plain and short: sentence case, no exclamation marks, no emoji in UI.
- Required reusable components: TaskRow, TaskCheckbox, PriorityIcon, DeadlineLabel (hard/soft/overdue variants), ProjectDot, TagChip, TimeBlockEvent, GoogleEvent, QuickCapture, SearchPalette, DatePickerPopover, TimeField, ConfirmDialog, EmptyState, ErrorState, Skeleton, Toast (sonner), Sidebar, MiniCalendar, TaskDetail, BulkBar.

## 13. Error, loading, edge cases
- API failures: toast with message + Retry where applicable; lists show ErrorState with Retry. 401 anywhere → redirect to `/login`.
- Google: `needs_reauth` → banner on Calendar and Settings; Google API 403/429/5xx → inline notice "Couldn't load Google events", rest of calendar works; exponential backoff (max 3 tries) in the server fetch helper.
- Long titles truncate with ellipsis in rows and wrap in detail; tooltips show full text.
- Handle 500+ tasks: paginate lists, memoize rows, never fetch all tasks for the calendar (only tasks with deadlines in range + unscheduled panel limited to 100 with search).
- Timezone: "today" for all server queries is computed from settings timezone via luxon, never server local time.

## 14. Tests (Vitest; keep the suite small and meaningful)
Required unit tests: hierarchy (cycle rejection, depth limit 5, project inheritance on move); deadline grouping (`Overdue/Today/Tomorrow/This week/Later`, hard-vs-soft fallback) in a fixed timezone; project progress calc; time-block default duration (estimate vs default); token encrypt/decrypt round-trip and tamper detection; Google event normalization (all-day vs timed, declined filtered); `requireOwner()` rejects missing session and non-allowed email; Zod schemas reject bad input. Playwright is **not** required in V1 (auth blocks it); a manual QA checklist lives in `docs/SETUP.md`.

## 15. Acceptance criteria (V1 is done when all are true; mark anything unverifiable as "needs manual check", never as passed)
1. Any Google account with a verified email can sign in; a first sign-in creates an empty private workspace. No user can read or change another user's data.
2. Create project; create task with no optional fields; tasks persist across reload.
3. Nested subtasks to depth 5; cycles and depth 6 rejected; progress counter correct.
4. Notes attach to tasks and projects, autosave, survive navigation.
5. Hard and soft deadlines independently editable and shown distinctly; neither schedules anything.
6. Inbox capture by `Q` in under 3 keystrokes after the title; Enter saves.
7. Drag a task from the Unscheduled panel to the calendar creates a persisted time block; move and resize persist after refresh; a task can have several blocks.
8. Google events appear read-only alongside time blocks; no Google write calls exist in the codebase.
9. Today and Upcoming group items as specified.
10. Search palette finds tasks, projects, notes, tags.
11. Layout works at 390px width (no horizontal scroll), bottom nav + FAB present, Schedule… popover works without drag.
12. PWA installable (valid manifest + service worker) and shows offline page without network.
13. `typecheck`, `lint`, `test`, `build` all pass; results reported honestly.
14. JSON export downloads and contains nested tasks, notes, projects, time blocks.
