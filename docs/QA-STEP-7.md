# QA Step 7 — Integrations (in progress)

Run on Windows. The real-account checks require an approved Canvas instance and an administrator-issued Developer Key. Keep credentials in `apps/api/.env`; never commit them.

1. Setup: run `corepack pnpm typecheck`. Expected: every workspace package typechecks.
2. Setup: run `corepack pnpm test`. Expected: all package test suites pass, including the mocked Canvas OAuth and pagination cases.
3. Setup: run `corepack pnpm build`. Expected: web and API builds succeed.
4. Sign in as a project owner/editor and open Integrations. Expected: Canvas, Google Docs, WakaTime and optional Google Calendar cards are visible; unconfigured providers are clearly marked, not falsely shown as connected.
5. Without Canvas server configuration, activate Canvas connect. Expected: the API reports that OAuth setup is missing; no token is stored.
6. With an approved Canvas Developer Key configured, connect Canvas. Expected: browser visits the configured HTTPS instance, grants only read scopes for courses/assignments/quizzes, then returns to Integrations.
7. Check Canvas status and courses. Expected: active course names load; no grade, submission, quiz answer or document-content data is shown.
8. Select a course and change the deadline rule. Expected: settings persist after reload; a stale `If-Match` is refused with 412 and the current version is retained.
9. With a selected course, trigger `POST /api/v1/projects/{projectId}/integrations/canvas/sync` from the signed-in browser session. Expected: assignments and quizzes appear in the main plan; the response reports seen/created/updated/missing counts; submissions and grades are not imported.
10. Repeat the same sync request. Expected: no duplicate tasks are created.
11. Change a Canvas deadline after editing it in Phrenia, then sync with the `ask` rule. Expected: the Backlog Canvas review notice shows old, local and incoming values. Choose `keep mine`; expected: the local value remains and the notice clears. Create another conflict and choose `use canvas`; expected: the title/deadline is applied to main and a new immutable plan commit records any deadline change. A stale `If-Match` must return 412.
12. Remove an imported item from the selected Canvas course, then sync. Expected: its external object is marked missing while its task remains in Phrenia.
13. Reconnect Canvas. Expected: a fresh OAuth flow refreshes stored credentials without exposing tokens in the UI or API response.
14. Disconnect Canvas. Expected: Canvas token revocation succeeds before local encrypted access/refresh tokens are cleared. If Canvas is unreachable, the UI reports failure and the connection remains stored for retry.
15. Viewer permissions: open Integrations as a viewer. Expected: status is readable; sync, connect, settings and disconnect writes are refused.
16. Outsider permissions: request an inaccessible project's integrations. Expected: 404, without connection metadata.
17. Narrow viewport: resize below 900px. Expected: cards stack, no horizontal overflow, text remains at least 12px and checkboxes/buttons remain usable.
18. Keyboard: use Tab and Enter/Space only. Expected: connect, course selections, deadline rule and disconnect are reachable with visible focus.
19. Console: inspect the browser console. Expected: no React or API errors during the checks.
20. Pending scope: run-history and evidence APIs/UI have empty-state browser coverage and synthetic API tests, but no real Docs/WakaTime provider produces evidence yet. The Integrations mockup has no Canvas sync trigger, and no document-to-task picker state; request board updates before adding either interaction. Configured-provider keyboard/axe checks and real-account QA remain incomplete; do not accept Step 7 until these checks pass.
