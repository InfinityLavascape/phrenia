# Step 5: execution

## Status

Implementation is complete for:

- Project-level task execution status
- Kanban status controls
- Task detail status controls
- Subtask create, toggle and delete API support
- Manual evidence create and undo
- Server-owned Pomodoro start, pause, resume, finish and cancel
- Pomodoro evidence and activity records
- Activity cursor pagination and per-user read state
- Kanban, Task detail, Pomodoro and Activity routes
- Execution authorization for owners, editors and viewers

## Files

- Shared DTOs: `packages/shared/src/index.ts`
- Execution schema: `apps/api/src/db/schema.ts`
- Execution API: `apps/api/src/routes-execution.ts`
- Execution UI: `apps/web/src/ExecutionPages.tsx`
- Navigation: `apps/web/src/Shell.tsx`
- Execution styles: `apps/web/src/styles/tokens.css`
- Database migration: `apps/api/drizzle/0002_massive_diamondback.sql`

## Verification

- `pnpm typecheck`: passed
- `pnpm test`: passed
- `pnpm build`: passed
- API suite: 36 tests passed
- Web suite: 20 tests passed
- Playwright Firefox attempt: blocked by environment instability and browser teardown timeouts
- Chromium: configured as fallback; download could not complete because CDN network access failed
- Manual Windows/Firefox QA remains required

## Questions

No product behaviour decisions were invented. Step 5 uses the existing mockup boards and follows the project-level execution rule in `docs/ARCHITECTURE.md`.

Continue at: Step 6 collaboration (members, invitations, roles and audit log).