## Step and task
Step 5: execution (Kanban, task detail, subtasks, Pomodoro, evidence and activity).

## What was done
Added project-level execution status and evidence, with server-owned Pomodoro sessions and activity read state.

## What was implemented, and how
- Added Step 5 schemas and a Drizzle migration for execution status, subtasks, Pomodoro sessions, evidence and activity.
- Added protected execution routes using `can()` and project membership checks.
- Added Kanban, Task Detail, Pomodoro and Activity screens following the mockup boards.
- Kept status and evidence project-level and independent of planning branch commits.
- Added optimistic subtask checkbox state and conflict/role-aware API responses.

## Tests you ran
- `pnpm typecheck`: passed.
- `pnpm test`: passed. Shared 6, planning engine 46, AI core 12, API 36, web 20.
- `pnpm build`: passed.
- API test suite: 36 tests passed.
- Web unit suite: 20 tests passed.
- Firefox/Chromium browser pass: not completed. Firefox teardown was unstable in the headless environment; Chromium CDN download failed.

## Differences from the spec or mockup
- No new mockup screens or product states were invented.
- Chrome was configured as an executable fallback for Playwright when Chrome is installed; Firefox remains the preferred runtime.
- Browser result is reported as not verified because the automated browser runtime did not complete.

## Questions for the product owner
None blocking.

## Not done yet
- Manual Windows/Firefox QA from `docs/QA-STEP-5.md`.
- Browser accessibility scan and visual confirmation.
- Step 6 members and invitations.

## QA
- Checklist: `docs/QA-STEP-5.md`
- Send to: **QA lead** (Windows, Firefox).
- Continue at: Step 6 collaboration.
