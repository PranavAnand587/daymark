# Daymark setup

## Supabase Postgres

1. Create a Supabase project and open **Project Settings → Database → Connection string**.
2. Set `DATABASE_URL` to the transaction pooler URI on port `6543`. The app uses postgres-js with prepared statements disabled for this pooler.
3. Set `DIRECT_URL` to the session pooler URI on port `5432`; Drizzle uses it for migrations.
4. Put both values in `.env.local` for local development and in the deployment provider's server environment for production.
5. Run `npm run db:migrate`. It is safe to run again after new migrations are added.

Daymark has one owner. Set `OWNER_EMAIL` to your Google address; any other account is refused at sign-in, in middleware and in every API route.

## Google OAuth and Calendar

1. In Google Cloud Console, create or select a project and enable the Google Calendar API.
2. Configure the OAuth consent screen. Leaving it in **Testing** mode with yourself as a test user is enough for a single owner.
3. Create an OAuth client of type **Web application**.
4. Add `http://localhost:3000` as an authorized JavaScript origin for local work.
5. Add `http://localhost:3000/api/auth/callback/google` as a local authorized redirect URI. For production, add `https://YOUR_APP_HOST/api/auth/callback/google`.
6. Copy the client ID and secret into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
7. The app requests `openid email profile https://www.googleapis.com/auth/calendar.readonly`, offline access, and consent. Sign in with the `OWNER_EMAIL` account.
8. Confirm Google events appear in Calendar and the Integrations settings show the connected account. If the refresh token is revoked, use **Reconnect Google**.

The live OAuth flow, calendar selection, refresh-token rotation, and Google event display need manual verification with the configured account.

## Secrets

Generate `AUTH_SECRET` and `TOKEN_ENCRYPTION_KEY` with a secure random source. `TOKEN_ENCRYPTION_KEY` must decode from base64 to exactly 32 bytes. Keep all values server-side; only variables prefixed with `NEXT_PUBLIC_` would be browser-visible, and Daymark does not require any.

## Morning email (optional)

1. Create a Resend account and an API key; set `RESEND_API_KEY`. Without a verified domain Resend only delivers to your own address, which is all Daymark needs; `DIGEST_FROM` defaults to `Daymark <onboarding@resend.dev>`.
2. Set `CRON_SECRET` to a random string. Vercel sends it to `/api/digest` on the daily schedule in `vercel.json` (01:30 UTC = 07:00 IST).
3. Turn on **Morning email** in Settings → General and press **Send one now** to test.

## Vercel

1. Import the repository into Vercel and set the production environment variables from `.env.example`.
2. Set `AUTH_URL` to the deployed HTTPS origin.
3. Add the production Google OAuth redirect URI from the Google setup section.
4. Run migrations against the production `DIRECT_URL` before the first login.
5. Deploy. Confirm owner sign-in, task persistence, Google read-only events, manifest delivery, and the offline page.

## Manual QA checklist

- Sign in with two different Google accounts; confirm each starts empty and cannot see the other's data.
- Create a project, task, nested subtasks, and notes; reload and confirm they persist.
- Check hard and soft deadlines independently, including timezone boundaries.
- Create a time block, drag an unscheduled task onto Calendar, then move and resize it; refresh and confirm the times persisted.
- Confirm Google events are read-only and declined events are hidden.
- Check the app at 390px, 768px, and 1280px. Confirm the mobile navigation and task detail sheet fit without horizontal scrolling.
- Install the PWA, turn off network access, and confirm navigation displays the offline page and edits are not queued.
- Download JSON and CSV exports and inspect that the JSON backup does not include an encrypted refresh token.
