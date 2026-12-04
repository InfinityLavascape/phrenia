# QA Step 9 — Agile, hardening and pilot (in progress)

Run on Windows in Firefox. Use a disposable project and synthetic tasks. Deployment and a pilot require the QA owner's accounts and approval. Automated Chromium run `corepack pnpm --filter @phrenia/web exec playwright test e2e/ai-agile.spec.ts --workers=1` passed all 5 scenarios with no axe violations. The Agile scenario covers story linking, sprint scope add/remove/re-add, timeline planning, completion, burndown and retrospective persistence; manual Firefox/keyboard acceptance remains outstanding.

1. Setup: run `corepack pnpm typecheck`. Expected: every workspace package typechecks. Latest result: passed.
2. Setup: run `corepack pnpm test`. Expected: all package test suites pass. Latest result: planning-engine 46, shared 6, ai-core 14, API 59 and web 20 passed.
3. Setup: run `corepack pnpm build`. Expected: web and API builds succeed. Latest result: passed.
4. In project Settings, enable sprints and story points. Expected: both options persist after reload and are reflected in Backlog and Sprints.
5. In Backlog, add a task using the quick-add field. Expected: the task appears once in the manual backlog and the backlog count updates.
6. Sort tasks by deadline and priority. Expected: the visible order follows the selected sort, while task identities and persisted fields remain unchanged.
7. Select one or more backlog tasks and link them to a new story. Expected: the story and task links persist; unrelated tasks remain unlinked.
8. Create a sprint with a name, goal, start and end. Expected: valid dates are accepted, invalid or reversed dates are rejected, and the sprint appears in Sprints and Backlog.
9. Add a selected task to a sprint. Expected: the sprint scope, task count and story-point total update; a task cannot be active in two sprints at once.
10. Select a scoped backlog task and choose “remove selected from sprint.” Expected: it is removed from active scope while add/remove events remain in scope history; the browser scenario also removes and re-adds the task.
11. Plan a backlog task onto the timeline. Expected: it appears in the main plan and its project-level execution status advances from backlog to planned without being stored in branch plan data.
12. Change a task's execution status, then inspect multiple branches. Expected: status is shared across branches and is never reverted by a branch-plan change.
13. Update sprint dates, goal or status with the current version. Expected: changes persist and the version increases; a stale `If-Match` receives 412 and does not overwrite newer data.
14. Open a sprint detail. Expected: its tasks, captured story points, status, burndown and scope history match the recorded project data.
15. Save retrospective notes, reload, and reopen the sprint. Expected: the notes persist; retrospective data does not alter task status or plan fields.
16. Complete a sprint and inspect history. Expected: it is no longer offered as an active scope target and remains available as historical sprint data.
17. Compare the Backlog and Sprints screens to their mockups. Expected: review the schedule strip and implemented scope controls; report any visual differences. The schedule uses main-plan fields, not branch-specific variants, and Backlog still lacks story-point/task-field editing.
18. Keyboard-only: create a backlog task, link a story, create a sprint, and save retrospective notes. Expected: every control is reachable with visible focus and operable without a pointer.
19. At narrow viewport widths, inspect Backlog and Sprints. Expected: no content is clipped off-screen and any wide task table scrolls within its own container.
20. Run axe on Backlog and Sprints and inspect the console. Expected: no WCAG 2 A/AA violations and no uncaught errors. The automated Chromium run passed; repeat in Firefox.
21. Run the end-to-end scenario with synthetic project data. Expected: backlog → story/sprint scope add/remove → timeline plan → completion → burndown and retrospective persist across reload; no integration activity changes task status automatically. Automated Chromium coverage passes.
22. Deploy only after the QA owner configures the approved free hosts and secrets. Expected: production checks pass without exposing credentials. Do not mark deployment or pilot complete until real-user QA is recorded.
