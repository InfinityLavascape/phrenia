## Step and task
Step 7: integrations — T2 Canvas assignment and quiz sync API.

## What was done
Implemented the Canvas import path on top of the OAuth and connection-management foundation. Sync imports selected-course assignments and quizzes into the main branch, avoids duplicate tasks, preserves user data on upstream changes and records each run.

## What was implemented, and how
- Added `POST /api/v1/projects/:id/integrations/canvas/sync`. Owner/editor access is checked through `can()`, and each request requires an `Idempotency-Key`.
- Added sync-run idempotency persistence and result counts in migrations `0006` and `0007`. Replaying a completed key returns the stored result.
- Imported objects are keyed by connection, course, kind and Canvas item id. Repeated syncs update links rather than creating duplicate tasks; disappeared items are marked missing, not deleted.
- Canvas changes update the main branch only. Deadline changes follow the saved ask/keep-mine/use-Canvas rule; a conflicting local title or deadline is retained and marked for review.
- Added API integration coverage for import, replay, repeat sync, upstream failure, edited deadlines, missing items and retained tasks.
- Updated the root test command to serialize workspace test suites and use one Vitest worker. The default parallel run caused resource-sensitive property tests to time out.
- Follows `docs/spec/development-spec.md` §8 and §13. No mockup files were changed.

## Tests you ran
- `corepack pnpm typecheck`: passed.
- `corepack pnpm test`: passed.
  - shared: 6
  - planning-engine: 46
  - ai-core: 12
  - API: 50
  - web: 20
- `corepack pnpm build`: passed.
- `corepack pnpm --filter @phrenia/api exec vitest run src/integrations/routes.test.ts --maxWorkers=1`: passed, 1 test.
- Browser checks (which browser, what you clicked, axe results): not run. Real-account Canvas QA also remains unverified because no approved instance credentials are configured.

## Differences from the spec or the mockup
- The current Integrations mockup has no Canvas sync trigger or pending-change review state. The API is implemented, but no unmocked UI control was added. This remains a product/design question.
- Sync currently covers assignment and quiz titles and deadlines; it does not read submissions, grades or document content.

## Questions for the product owner
Q: How should owners trigger sync and resolve pending Canvas changes? Options: A) update the Integrations board with a sync action and review controls; B) trigger sync through a scheduled/protected job and defer review UI. Your default: A, subject to a board update from the design owner. Blocking: yes for completing the Integrations UI.

## Not done yet
- Sync-run history/evidence display and undo.
- Canvas sync/review controls on an approved board.
- Google Docs Picker and metadata-only monitoring.
- WakaTime OAuth and daily summaries.
- Firefox browser, keyboard-only and axe verification; real-account Canvas QA.

## QA
- Checklist: `docs/QA-STEP-7.md`
- Send to: **QA lead** (Windows, Firefox). For a spec and mockup cross-check, also send the diff and this report to **Claude**.
- Where to continue next: T3 — Canvas sync history, review UI and approved board update.
