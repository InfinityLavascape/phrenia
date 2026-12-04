## Step and task
Step 7: integrations — Canvas sync, sync history, and evidence feed foundations; the step is not complete.

## What was done
Implemented the Canvas import path, API-backed sync history, and the Integrations screen's evidence feed. Sync imports selected-course assignments and quizzes into the main branch, avoids duplicates, preserves local data on upstream changes, and records each run.

## What was implemented, and how
- Added `POST /api/v1/projects/:id/integrations/canvas/sync`. Owner/editor access is checked through `can()`, and each request requires an `Idempotency-Key`.
- Added sync-run idempotency persistence and result counts to the database schema and consolidated migration setup. Replaying a completed key returns the stored result.
- Imported objects are keyed by connection, course, kind and Canvas item id. Repeated syncs update links rather than creating duplicate tasks; disappeared items are marked missing, not deleted.
- Canvas changes update the main branch only. Deadline changes follow the saved ask/keep-mine/use-Canvas rule; a conflicting local title or deadline is retained and marked for review.
- Added API integration coverage for import, replay, repeat sync, upstream failure, edited deadlines, missing items and retained tasks.
- Added Backlog Canvas review data and keep-mine/use-Canvas decisions. Decisions are version checked; keep-mine advances the upstream baseline without overwriting local values, while use-Canvas applies task title and deadline and records a main-branch commit for planning changes.
- Added project-scoped sync-run and Docs/WakaTime evidence list endpoints; the UI filters evidence by source, links to tasks, and supports undo. No separate sync-run panel was added because the mockup has none.
- Updated the root test command to serialize workspace test suites and use one Vitest worker. The default parallel run caused resource-sensitive property tests to time out.
- Follows `docs/spec/development-spec.md` §8 and §13. No mockup files were changed.

## Tests you ran
- `corepack pnpm typecheck`: passed.
- `corepack pnpm test`: passed on a serialized rerun. An earlier run competed with typecheck/build and hit a Vitest worker-start timeout.
  - planning-engine: 46
  - shared: 6
  - ai-core: 14
  - API: 52
  - web: 20
- `corepack pnpm build`: passed.
- The default `corepack pnpm --filter @phrenia/web exec playwright test --workers=1` startup failed because PGlite could not initialize under the synced OneDrive folder. Rerunning with `DEV_DB_DIR` set to a unique temporary directory passed all 8 scenarios in Chromium.
- PowerShell command that passed: `$dbDir = Join-Path $env:TEMP ("phrenia-step7-final-e2e-" + [guid]::NewGuid().ToString("N")); $env:DEV_DB_DIR = $dbDir; corepack pnpm --filter @phrenia/web exec playwright test --workers=1`.
- Browser checks (which browser, what you clicked, axe results): the unconfigured Integrations state and a mocked Backlog Canvas review state passed axe; the Backlog review buttons sent the expected choice and stale version header. Execution, Timeline, AI-off, backlog/sprint and merge scenarios also passed. No live Canvas sync or real-account QA was run because approved instance credentials are not configured.

## Differences from the spec or the mockup
- The evidence feed, undo controls, and Backlog Canvas review actions are wired, but Google Docs and WakaTime do not yet produce evidence. The Integrations board does not show a Canvas sync trigger, so adding one requires a board update rather than an invented control.
- Sync currently covers assignment and quiz titles and deadlines; it does not read submissions, grades or document content.

## Questions for the product owner
Q: How should owners trigger Canvas sync? Options: A) update the Integrations board with a sync action; B) trigger sync through a scheduled/protected job. Your default: A, subject to a board update from the design owner. Blocking: yes for completing the Integrations UI.

Q: After Google Picker selection, how should a document be mapped to a task? The mockup shows mapped rows and “watch another document” but no selection state. Options: A) add a task-selection state before saving; B) save the chosen document unmapped and offer attachment later. Your default: A only after the design owner supplies that state. Blocking: yes for the Google Docs UI.

## Not done yet
- Google Docs Picker and metadata-only monitoring; WakaTime OAuth and summaries.
- An approved sync trigger, Google Docs/WakaTime providers, Firefox/keyboard/full axe verification and live-provider QA.

## QA
- Checklist: `docs/QA-STEP-7.md`
- Send to: **QA lead** (Windows, Firefox). For a spec and mockup cross-check, also send the diff and this report to **Claude**.
- Where to continue next: T3 — resolve the sync-trigger board decision; then T4 — Google Docs/WakaTime adapters and real-provider QA.
