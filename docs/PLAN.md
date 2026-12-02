# PLAN.md — Daymark V1   (place at docs/PLAN.md)

Rules: work top to bottom. Tick `[x]` only after the item's check actually ran. If budget runs low, stop at the end of the current phase, keep the app building, and write the report from AGENTS.md. Spec section numbers refer to `docs/SPEC.md`.

## Phase 0 — Orientation (≤ 5 minutes of budget)
- [ ] Read AGENTS.md and docs/SPEC.md. List installed skills (name + description only); read only the SKILL.md files relevant to design system and motion.
- [ ] Confirm `.env.local` exists. Note which vars are missing; continue regardless.

## Phase 1 — Foundation (spec §2, §3, §4, §12)
- [ ] Scaffold Next.js (App Router, TS strict, Tailwind) at repo root; add dependencies from AGENTS.md; npm scripts.
- [ ] `src/lib/env.ts` (fail-fast validation), `src/lib/config.ts` (app name), `.env.example` exactly as spec §2.
- [ ] Design pass #1 with the design skills, then implement tokens in `globals.css`, Geist fonts, theme switching (system/light/dark, no flash).
- [ ] Drizzle schema for all tables in §4 + generated migration in `/drizzle`. Check: `db:generate` succeeds; run `db:migrate` if `DIRECT_URL` works from this sandbox, otherwise say so.
- [ ] Auth.js Google provider with scopes, allowlist, refresh-token encryption into `google_connection`; `requireOwner()`; middleware; `/login`.
- [ ] App shell: sidebar (collapsible, mini calendar, smart views, projects list), header, detail-panel host, mobile bottom nav + FAB, dialog/popover primitives.
- [ ] Check: typecheck, lint, test (crypto + requireOwner tests), `npm run build`.

## Phase 2 — Tasks and projects (spec §5–§7, §9)
- [ ] `src/lib/hierarchy.ts` + unit tests (cycle, depth 5, inheritance).
- [ ] Tasks, projects, tags, settings API routes with Zod, idempotency keys.
- [ ] TanStack Query hooks with optimistic updates and rollback.
- [ ] Shared components: TaskRow, TaskCheckbox, PriorityIcon, DeadlineLabel, ProjectDot, TagChip, ConfirmDialog, EmptyState, ErrorState, Skeleton, BulkBar.
- [ ] Pages: Inbox, All tasks, Projects list, Project detail (Overview + Tasks tabs).
- [ ] Task detail panel/sheet with subtasks tree, deadlines, estimate, tags, complete/delete dialogs.
- [ ] Check: typecheck, lint, test (deadline grouping + progress tests added).

## Phase 3 — Notes, quick capture, search, shortcuts (spec §7 notes, §10)
- [ ] Notes API + editor with autosave states; `/notes`, project Notes tab, task Notes section.
- [ ] Quick capture modal (task/note), `Q` shortcut, FAB.
- [ ] Search API + cmdk palette; global shortcut layer incl. `?` cheat sheet.
- [ ] Today and Upcoming pages (Schedule popover can call the time-blocks API once Phase 4 lands; if Phase 4 isn't done, build the API route now).
- [ ] Check: typecheck, lint, test.

## Phase 4 — Calendar (spec §8)
- [ ] Time-blocks API (`GET` by range, `POST`, `PATCH`, `DELETE`) + hooks.
- [ ] `/calendar` with FullCalendar (free plugins + luxon3), views, header, now indicator, mobile default Day.
- [ ] Time blocks render, move, resize (optimistic + revert); click-slot create popover; block popover (mark done, unschedule, open task).
- [ ] Unscheduled panel with `Draggable`; `eventReceive` creates a block; Undo toast; mobile drawer.
- [ ] Deadline all-day markers with toggle; mini-calendar dots; project Calendar tab.
- [ ] Check: typecheck, lint, test, `npm run build`. Open in a browser (or headless) and confirm drag → persist if the environment allows; otherwise record "needs manual check".

## Phase 5 — Google Calendar, read-only (spec §3, §8 Google, §13)
- [ ] `getGoogleAccessToken()` with refresh + `needs_reauth` handling; retry/backoff helper.
- [ ] `/api/google/status`, `/calendars`, `/events`; event normalizer + unit tests (all-day, timed, declined).
- [ ] Calendar renders Google events read-only with popover and "Open in Google Calendar"; failure banner; refetch on focus/5 min.
- [ ] Settings → Integrations: status, calendar checklist, Reconnect, Refresh.
- [ ] Verify no Google write calls exist: `grep` for `events.insert|events.update|events.patch|events.delete|calendar.events` write scopes. Record the result.
- [ ] Check: typecheck, lint, test. Mark live Google verification "needs manual check" unless real credentials were available.

## Phase 6 — Mobile and PWA (spec §6, §11)
- [ ] Responsive pass at 390px, 768px, 1280px: bottom nav, full-screen detail sheet, 44px targets, safe-area insets, no horizontal scroll.
- [ ] Manifest, icons via `scripts/make-icons.mjs`, `public/sw.js`, `/offline` page, registration in production only, offline banner.
- [ ] Check: typecheck, lint, test, `npm run build`, and `npm run start` smoke (manifest served, `/offline` renders).

## Phase 7 — Settings, export, polish, docs (spec §7 settings, §12, §15)
- [ ] Settings pages (General, Appearance, Integrations, Data), `/api/export`, CSV export.
- [ ] Design pass #2 (critique with design skills on Today, Calendar, Task detail, Mobile) → fix the top issues only.
- [ ] Motion pass with the Emil Kowalski skills; verify `prefers-reduced-motion`.
- [ ] Empty/loading/error states on every page checked.
- [ ] README.md: install, env, migrations, run, test, build, deploy; link to `docs/SETUP.md` for Supabase/Google/Vercel steps.
- [ ] Final: typecheck, lint, test, build. Walk the acceptance criteria in SPEC §15 and write the final report with honest pass / needs-manual-check status for each.

## Deferred (do not start): write events to Google · two-way Google sync · offline capture queue · reminders · recurring tasks · dependencies · Android widget
