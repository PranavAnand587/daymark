# AGENTS.md — Daymark   (place at repo root)

Daymark is a **single-owner** personal planner: only the Google account in `OWNER_EMAIL` can sign in. It answers one question, "What do I do right now?": home (`/`) is Today, a short list of blocks with a timer and proof. The week view, calendar, tasks, job applications, LeetCode and parking lot sit behind the menu; notes live inside tasks. It shows the owner's Google Calendar events read-only. See `docs/SPEC.md` §00 (Revision 3) and §0 (Revision 2), which override older sections.

## Read first, in this order
1. `docs/SPEC.md` — what to build. Source of truth. Do not re-ask decisions it already makes.
2. `docs/PLAN.md` — phased checklist. Resume from the first unticked item. Tick items (`- [x]`) only after verifying them.

## Locked stack (do not substitute)
- Next.js (current stable, App Router), React, TypeScript `strict`, single app at the repo root (no monorepo).
- Tailwind CSS, Radix UI primitives (individual `@radix-ui/react-*` packages), lucide-react, `sonner` (toasts), `cmdk` (search palette), `react-day-picker` (mini calendar + date pickers), `react-markdown` + `remark-gfm`.
- Postgres via Drizzle ORM + `postgres` (postgres-js) driver. Supabase is **only hosted Postgres** reached through `DATABASE_URL`.
- Auth.js (`next-auth` v5) with the Google provider, JWT sessions, no DB adapter.
- FullCalendar **free MIT plugins only**: `@fullcalendar/react`, `daygrid`, `timegrid`, `list`, `interaction`, `luxon3` (+ `luxon`). Never install `@fullcalendar/premium-common`, `resource-*`, `timeline`, `scheduler`.
- TanStack Query (server state), Zustand (UI state only), Zod, React Hook Form, luxon (all date logic), Vitest.
- Use current stable, mutually compatible versions. If a package's API differs from what you remember, read its installed types/README rather than guessing.

## Hard rules
- **No** Supabase Auth, `supabase-js`, or RLS. Every data table has an `owner_email` column (the signed-in Google email, lowercased); `settings` and `google_connection` are keyed by it. Every `/api` route handler calls `requireOwner()` first (no session email → 401) and **every query filters by `owner.email`**; ids a request references (projectId, parentId, taskId, tagIds) must be checked with `src/db/ownership.ts`. Sign-in is locked to `OWNER_EMAIL` (`src/lib/owner.ts`): the `signIn` callback, middleware and `requireOwner()` all refuse any other email. The `owner_email` columns stay so the data model doesn't change.
- Secrets never reach the browser. Only `NEXT_PUBLIC_*` vars are client-visible, and there should be almost none.
- Google refresh tokens are stored **encrypted** (AES-256-GCM, key from `TOKEN_ENCRYPTION_KEY`). Never log tokens.
- All timestamps stored UTC (`timestamptz`); deadlines stored as `date`. Display in the timezone from settings (default `Asia/Kolkata`).
- Today, blocks, the week view, the parking lot and LeetCode redos use the day from `dayOf()` in `src/lib/blocks.ts`: always Asia/Kolkata, changing at 04:00. The calendar and tasks keep midnight in the settings timezone.
- Migrations only add. Back up the database first; local and production share one.
- Validate every request body/query with Zod. Return JSON errors as `{ error: string, details?: unknown }` with correct status codes.
- Never silently cascade destructive actions: confirm dialogs must state counts (subtasks, time blocks).
- No mock data in the app. A dev-only `db:seed` script is allowed.
- No placeholder buttons or dead links. If a control isn't implemented, don't render it.
- **Out of scope for V1** (do not build, do not stub): Android widget, AI features, reminders/push notifications, task dependencies, attachments, writing events to Google Calendar, two-way Google sync, offline capture queue, gamification, charts/analytics. (Recurring tasks and the opt-in morning email are in scope since Revision 2; the in-app timer alert since Revision 3. Web push is still out.)
- Do not claim anything works unless you ran it. Do not fabricate test results. If something needs credentials you don't have, implement it fully, then say exactly what remains to verify.

## Conventions
- Folder layout: `src/app` (routes), `src/components`, `src/db` (schema, client, migrations in `/drizzle`), `src/lib` (dates, crypto, google, hierarchy, validation), `src/hooks`, `src/stores`.
- Route handlers under `src/app/api/**/route.ts`. Client data access through TanStack Query hooks in `src/hooks`.
- Optimistic updates for: complete/uncomplete, status/priority changes, time block move/resize, reorder. On failure, roll back and show a toast with the reason.
- Prevent duplicate creates on retry: client sends an `idempotencyKey` (uuid) on task/note/time-block creation; server de-duplicates with a unique column.
- Components are small and reusable; one canonical `TaskRow`, `TaskCheckbox`, `PriorityIcon`, `DeadlineLabel`, `ProjectDot`, `EmptyState`, `ConfirmDialog`.
- `package.json` scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `db:generate`, `db:migrate`, `db:studio`, `db:seed`.

## Design skills (already installed; do not reinstall)
- At the start of Phase 1, list the installed skills (names + descriptions only) and read only the SKILL.md files relevant to: visual design system (Impeccable, Taste), and motion/interaction (Emil Kowalski).
- Use design skills at three points only: (1) before building the app shell, (2) one critique pass after core screens exist, (3) one motion pass at the end. Do not load them repeatedly. Budget is limited.
- Follow the design rules in SPEC §12 even where a skill suggests otherwise.

## Definition of done for every phase
`npm run typecheck`, `npm run lint`, `npm test` pass, and `npm run build` passes at the end of Phases 4, 6 and 7. Fix failures before ticking the phase.

## Budget behaviour
If you are running low on budget: finish the current item, make sure the app builds, update `docs/PLAN.md`, and stop at a phase boundary with the report below. A smaller working app beats a larger broken one.

## Final report (always end a session with this)
1. Done (phases/items ticked). 2. Not done. 3. Commands run and their actual results. 4. What needs credentials/manual verification. 5. Known issues. 6. Exact next step.
