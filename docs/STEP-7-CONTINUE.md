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
- Repeated syncs do not duplicate imported tasks. Disappeared upstream items are marked missing without deleting their tasks. Deadline changes respect the selected ask/keep-mine/use-Canvas rule; conflicting local titles or deadlines are retained as pending review.
- Responsive Canvas connection card and explicit not-configured states for the other providers.
- Database tables for connections, OAuth states, external objects, mappings and sync runs.

## Files changed for Step 7

- `apps/api/src/integrations/crypto.ts` and `crypto.test.ts`
- `apps/api/src/integrations/canvas.ts` and `canvas.test.ts`
- `apps/api/src/integrations/canvas-sync.ts`
- `apps/api/src/integrations/routes.test.ts`
- `apps/api/src/routes-integrations.ts`
- `apps/api/src/config.ts` and `config.test.ts`
- `apps/api/src/db/schema.ts` and migrations `0004`–`0007`
- `apps/api/src/authz.ts`, `app.ts`, `http.ts`, `planning.ts`, `routes-planning.ts`
- `packages/shared/src/index.ts`
- `apps/web/src/IntegrationsPage.tsx`, `Shell.tsx`, `api.ts`, and `styles/tokens.css`
- `.env.example`, `README.md`, `docs/ARCHITECTURE.md`

## Not implemented yet

1. The Integrations mockup has no Canvas sync control or pending-change review UI. The owner/editor sync API is implemented, but no control has been added pending an updated board.
2. The sync-run history/evidence feed and undo behavior.
3. Google Docs Picker plus `drive.file` metadata-only monitoring (title, link and modified time; never document content).
4. WakaTime OAuth using `read_summaries` only, daily summaries, task mappings, and evidence.
5. Browser verification against the Integrations board, keyboard-only checks and axe scan.
6. Real Canvas verification requires an approved instance and Developer Key configured locally; do not commit credentials.

The Canvas course checkboxes currently save the selected course IDs. Sync is available through the API, not the Integrations screen, because the current board does not show a sync control. Do not mark Step 7 complete until the sync UI/review behavior, Docs/WakaTime, browser QA and real-account QA are done.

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

Continue at: T3 — Canvas sync history, review UI and approved board update.
