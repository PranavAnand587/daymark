# PLAN.md — Daymark V1   (place at docs/PLAN.md)

Rules: work top to bottom. Tick `[x]` only after the item's check actually ran. If budget runs low, stop at the end of the current phase, keep the app building, and write the report from AGENTS.md. Spec section numbers refer to `docs/SPEC.md`.

## Phase 0 — Orientation (≤ 5 minutes of budget)
- [x] Read AGENTS.md and docs/SPEC.md. List installed skills (name + description only); read only the SKILL.md files relevant to design system and motion.
- [x] Confirm `.env.local` exists. Note which vars are missing; continue regardless.

## Phase 1 — Foundation (spec §2, §3, §4, §12)
- [x] Scaffold Next.js (App Router, TS strict, Tailwind) at repo root; add dependencies from AGENTS.md; npm scripts.
- [x] `src/lib/env.ts` (fail-fast validation), `src/lib/config.ts` (app name), `.env.example` exactly as spec §2.
- [x] Design pass #1 with the design skills, then implement tokens in `globals.css`, Geist fonts, theme switching (system/light/dark, no flash).
- [x] Drizzle schema for all tables in §4 + generated migration in `/drizzle`. Check: `db:generate` succeeds; `db:migrate` applied successfully.
- [x] Auth.js Google provider with scopes, owner-only sign-in (`OWNER_EMAIL`, verified email), refresh-token encryption into `google_connection`; `requireOwner()`; middleware; `/login`.
- [x] App shell: sidebar (collapsible, mini calendar, smart views, projects list), header, detail-panel host, mobile bottom nav + FAB, dialog/popover primitives.
- [x] Check: typecheck, lint, test (crypto + requireOwner tests), `npm run build`.

## Phase 2 — Tasks and projects (spec §5–§7, §9)
- [x] `src/lib/hierarchy.ts` + unit tests (cycle, depth 5, inheritance).
- [x] Tasks, projects, tags, settings API routes with Zod, idempotency keys.
- [x] TanStack Query hooks with optimistic updates and rollback.
- [x] Shared components: TaskRow, TaskCheckbox, PriorityIcon, DeadlineLabel, ProjectDot, TagChip, ConfirmDialog, EmptyState, ErrorState, Skeleton, BulkBar.
- [x] Pages: Inbox, All tasks, Projects list, Project detail (Overview + Tasks tabs).
- [x] Task detail panel/sheet with subtasks tree, deadlines, estimate, tags, complete/delete dialogs.
- [x] Check: typecheck, lint, test (deadline grouping + progress tests added).

## Phase 3 — Notes, quick capture, search, shortcuts (spec §7 notes, §10)
- [x] Notes API + editor with autosave states; `/notes`, project Notes tab, task Notes section.
- [x] Quick capture modal (task/note), `Q` shortcut, FAB.
- [x] Search API + cmdk palette; global shortcut layer incl. `?` cheat sheet.
- [x] Today and Upcoming pages (Today scheduling and the calendar use the time-blocks API).
- [x] Check: typecheck, lint, test (run after Upcoming and shortcut implementation).

## Phase 4 — Calendar (spec §8)
- [x] Time-blocks API (`GET` by range, `POST`, `PATCH`, `DELETE`) + hooks.
- [x] `/calendar` with FullCalendar (free plugins + luxon3), views, header, now indicator, mobile default Day.
- [x] Time blocks render, move, resize (optimistic + revert); click-slot create dialog; block actions (mark done, unschedule, open task).
- [x] Unscheduled panel with `Draggable`; `eventReceive` creates a block; Undo toast; mobile drawer.
- [x] Deadline all-day markers with toggle; mini-calendar dots; project Calendar tab.
- [x] Check: typecheck, lint, test, `npm run build` pass. Drag, move, resize and persistence: needs manual check (browser automation unavailable in this session).

## Phase 5 — Google Calendar, read-only (spec §3, §8 Google, §13)
- [x] `getGoogleAccessToken()` with refresh + `needs_reauth` handling; retry/backoff helper.
- [x] `/api/google/status`, `/calendars`, `/events`; event normalizer + unit tests (all-day, timed, declined).
- [x] Calendar renders Google events read-only with popover and "Open in Google Calendar"; failure banner; refetch on focus/5 min.
- [x] Settings → Integrations: status, connected email, calendar checklist, Reconnect, Refresh.
- [x] Verify no Google write calls exist: `rg` audit for `events.insert|events.update|events.patch|events.delete|calendar.events` write scopes. No matches found.
- [x] Check: typecheck, lint, test pass. Live Google verification: needs manual check; OAuth was not completed in this environment.

## Phase 6 — Mobile and PWA (spec §6, §11)
- [ ] Responsive pass at 390px, 768px, 1280px: bottom nav, full-screen detail sheet, 44px targets, safe-area insets, no horizontal scroll.
- [x] Manifest, icons via `scripts/make-icons.mjs`, `public/sw.js`, `/offline` page, registration in production only, offline banner.
- [x] Check: typecheck, lint, test, `npm run build`, and `npm run start` smoke (manifest, precache list, service worker, and `/offline` returned 200).

## Phase 7 — Settings, export, polish, docs (spec §7 settings, §12, §15)
- [x] Settings pages (General, Appearance, Integrations, Data), `/api/export`, CSV export.
- [x] Design pass #2 (critique with design skills on Today, Calendar, Task detail, Mobile) → fix the top issues only; numeric preferences now save on blur to avoid repeated save toasts.
- [x] Motion pass with the Emil Kowalski skills; source review confirmed `prefers-reduced-motion` handling; removed unnecessary layout/background transitions.
- [ ] Empty/loading/error states on every page checked.
- [x] README.md: install, env, migrations, run, test, build, deploy; link to `docs/SETUP.md` for Supabase/Google/Vercel steps.
- [x] Final: typecheck, lint, test, build. Walk the acceptance criteria in SPEC §15 and record honest pass / needs-manual-check status below.

### SPEC §15 acceptance status
- Needs manual check: 1 (Google login with real OAuth), 2–5 (interactive persistence, hierarchy, notes, and deadline behavior), 6 (Q capture timing/keyboard behavior), 7 (calendar drag/move/resize persistence), 8 (live Google events; source audit found no write calls), 9–10 (Today/Upcoming grouping and search results), 11 (390px layout and Schedule popover), 12 (install/offline behavior in a browser), 14 (downloaded JSON contents).
- Passed in this environment: 13 (typecheck, lint, test, build); production smoke returned 200 for the manifest, generated precache list, service worker, and offline page.

## Revision 2: single owner, calendar-first (SPEC §0)
- [x] Lock sign-in to `OWNER_EMAIL`; remove landing page; `/` → `/calendar`.
- [x] Calendar home: task panel (To plan / Due soon / Overdue), drag to schedule, find-a-slot, click-to-create inline, block checkboxes, task-linked blocks open the task panel, unfinished banner.
- [x] One Tasks list (All / Inbox / Today / Upcoming / Done); removed Inbox, Today, Upcoming, Notes, Projects pages; Settings → Projects; inline notes in the task panel.
- [x] Smart capture parser + tests; recurring tasks (migration 0003) + tests; morning email (migration 0004) + tests.
- [x] Verified: typecheck, lint, 46 tests, build; browser run on a production build with throwaway rows (35/35 checks).
- [ ] Needs manual check: real email delivery (needs `RESEND_API_KEY`), Vercel Cron firing, Google sign-in refusing a non-owner account.

## Revision 3: Today first (SPEC §00)
- [x] Backed up every table, then migration 0005 (adds tables and columns only).
- [x] Today, blocks, weekly template, days off, timer, proof, offline view.
- [x] Bad day with undo, parking lot, week view with Markdown copy.
- [x] Job applications, LeetCode redo.
- [x] Verified: typecheck, lint, 73 tests (`src/db/today.test.ts` runs the real migrations in an in-memory Postgres), build, and browser runs on a production build at 375 px and 1280 px with throwaway rows.
- [ ] Needs manual check: a full day on the owner's real phone, and the timer notification on Android and iPhone.

## Deferred (do not start): write events to Google · two-way Google sync · offline capture queue · reminders · dependencies · Android widget
