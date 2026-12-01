# QA Step 5

Run on Windows with Firefox. If Firefox is unavailable, use Chromium.

1. Setup: run `pnpm typecheck`. Expected: all workspace packages pass.
2. Setup: run `pnpm test`. Expected: shared, planning-engine, ai-core, API and web suites pass.
3. Setup: run `pnpm build`. Expected: the web application builds successfully.
4. Setup: run `pnpm --filter @phrenia/web test:e2e`. Expected: Firefox runs; if unavailable in the environment, Chromium passes.
5. Create a task: open Kanban for a project with a planned task. Expected: the task is visible in the matching execution status column.
6. Change status: move a task through backlog, planned, in progress, review and done. Expected: each change persists after reload and the status text is clear.
7. Branch isolation: change status while on a feature branch. Expected: status remains the same after viewing main or another branch.
8. Add subtask: open task detail and add a subtask. Expected: the subtask appears immediately and contributes to progress.
9. Toggle subtask: check and uncheck a subtask. Expected: completion state persists and progress counts only completed subtasks.
10. Add evidence: enter a progress note. Expected: the note appears under evidence and remains after reload.
11. Undo evidence: remove an undoable manual evidence entry. Expected: it disappears and integration evidence remains protected.
12. Start Pomodoro: start a timer for a task. Expected: running state and remaining time are visible.
13. Pause and resume: pause and resume the timer. Expected: elapsed time stops while paused and continues after resume.
14. Recover Pomodoro: close the tab and reopen Pomodoro. Expected: the running timer recovers from server time.
15. Finish Pomodoro: finish a session. Expected: a completed Pomodoro evidence entry is recorded for the task.
16. Cancel Pomodoro: cancel a running or paused session. Expected: the session ends and interrupted evidence is recorded.
17. Idempotency: repeat the same start or finish request. Expected: no duplicate timer or evidence entry is created.
18. Activity: open Activity. Expected: status, evidence and Pomodoro events appear with source labels and unread state.
19. Mark read: mark activity read and reload. Expected: unread state updates and is retained per user.
20. Viewer role: open execution screens as a viewer. Expected: status and evidence are readable while all writes show a role refusal.
21. Outsider: open project execution URLs as a non-member. Expected: the app receives 404 and reveals no project data.
22. Narrow viewport: resize below 800px. Expected: Kanban remains usable without page overflow, task detail stacks, and controls wrap.
23. Keyboard: use Tab and Enter. Expected: navigation, status controls, subtasks, evidence, Pomodoro and activity controls are reachable.
24. Mockup: compare Kanban, Task Detail, Pomodoro and Activity boards. Expected: neutral colours, 12px text, 24px targets, JetBrains Mono and shared status wording match.
25. Console: inspect browser console. Expected: no React, API or accessibility errors.

Automated coverage: API tests cover status, subtasks, evidence, Pomodoro state transitions, idempotency and roles. Unit tests cover shared packages and web helpers. Browser coverage is included in the Playwright suite.
