# Step 7: integrations — current handoff

## Goal

Build the single Integrations screen from `docs/mockup/Integrations.dc.html`. Implement Canvas import first, then Google Docs activity monitoring and WakaTime daily coding summaries. Integrations are monitoring/import only: no add-ons, extensions, content analysis, or automatic task-status updates.

## Implemented in this session

- Canvas OAuth 2.0 start/callback using a server-configured, administrator-approved HTTPS instance.
- One-use random OAuth state bound to the signed-in user and project, expiring after ten minutes.
- AES-256-GCM token encryption with an environment-supplied key and key ID; an optional key ring supports rotation.
- Canvas access-token refresh, course listing, read-only OAuth scopes for courses/assignments/quizzes, same-origin pagination checks and retry handling for 429/5xx/network failures.
- Project/user-scoped connection status and course/deadline settings. Owners and editors can manage connections; viewers can read status.
- Version checks for settings and disconnect. Disconnect revokes the token at Canvas first; on a provider/network failure the encrypted token stays stored and the API reports the failure.
- Canvas sync endpoint imports selected-course assignments and quizzes into the main branch, links them by stable external IDs, requires an `Idempotency-Key`, and records completed or failed sync runs with replayable results.
- Backlog shows pending Canvas conflicts with local and incoming values. Keep-mine preserves local values and advances the remote baseline; use-Canvas applies upstream title/deadline and versions deadline changes in a main-branch commit. Stale decisions return 412.
- Added project-scoped sync-run history and Docs/WakaTime evidence list APIs. Integrations shows source filters, task links and undo controls for evidence rows. The sync-run API is test-covered; the board has no separate run-history panel.
- Repeated syncs do not duplicate imported tasks. Disappeared upstream items are marked missing without deleting their tasks. Deadline changes respect the selected ask/keep-mine/use-Canvas rule; conflicting local titles or deadlines are retained as pending review.
- Responsive Canvas connection card and explicit not-configured states for the other providers.
- Database tables for connections, OAuth states, external objects, mappings and sync runs.

## Files changed for Step 7

- `apps/api/src/integrations/crypto.ts` and `crypto.test.ts`
- `apps/api/src/integrations/canvas.ts` and `canvas.test.ts`
- `apps/api/src/integrations/canvas-sync.ts`
- `apps/api/src/integrations/routes.test.ts`
- `apps/api/src/routes-integrations.ts`
- `apps/api/src/routes-agile.ts`
- `apps/api/src/config.ts` and `config.test.ts`
- `apps/api/src/db/schema.ts` and consolidated migrations `apps/api/drizzle/0000_real_doomsday.sql`, `0008_premium_rattler.sql`, and `0009_ai_daily_usage.sql`
- `apps/api/src/authz.ts`, `app.ts`, `http.ts`, `planning.ts`, `routes-planning.ts`
- `packages/shared/src/index.ts`
- `apps/web/src/IntegrationsPage.tsx`, `BacklogPage.tsx`, `queries.ts`, `Shell.tsx`, `api.ts`, and `styles/tokens.css`
- `.env.example`, `README.md`, `docs/ARCHITECTURE.md`

## Not implemented yet

1. The Integrations board has no Canvas sync control. The owner/editor sync API and Backlog review actions are implemented; request a board update before adding an Integrations sync control.
2. Docs and WakaTime do not yet create evidence. The list/filter/undo UI and API are in place, but provider-backed evidence remains unimplemented.
3. Google Docs Picker plus `drive.file` metadata-only monitoring (title, link and modified time; never document content). The mockup does not define how to map a newly picked document to a task; request a board/state before implementing that UI.
4. WakaTime OAuth using `read_summaries` only, daily summaries, task mappings, and evidence.
5. Browser verification covers the unconfigured/empty Integrations state and axe only. Real Canvas flow, keyboard-only checks and the configured states remain unverified.
6. Real Canvas verification requires an approved instance and Developer Key configured locally; do not commit credentials.

The Canvas course checkboxes currently save the selected course IDs. Sync is available through the API, not the Integrations screen, because the current board does not show a sync control. The Backlog board's keep-mine/use-Canvas actions are wired. Do not mark Step 7 complete until Docs/WakaTime, an approved sync-trigger design, full browser QA and real-account QA are done.

## Environment

Set these only in `apps/api/.env` or the process environment:

- `PUBLIC_API_URL` — API callback origin, e.g. `http://localhost:8787`
- `CANVAS_INSTANCE_URL` — one approved HTTPS origin, with no path
- `CANVAS_CLIENT_ID` and `CANVAS_CLIENT_SECRET` — Developer Key credentials
- `INTEGRATION_ENCRYPTION_KEY` — 32 random bytes encoded as 64 hexadecimal characters
- `INTEGRATION_ENCRYPTION_KEY_ID` — ID for that key
- Optional `INTEGRATION_ENCRYPTION_KEYRING` — JSON object of retained key IDs to hex keys during rotation

## Verification

Focused Canvas helper and API tests cover encryption, token refresh, OAuth, pagination, retries, course listing, version checks, access isolation and revocation failure behavior. Run `corepack pnpm typecheck`, `corepack pnpm test` and `corepack pnpm build` before handoff; report real output in `docs/PR-STEP-7.md`.

Continue at: T3 — resolve the sync-trigger board decision; then T4 — Google Docs/WakaTime adapters.
