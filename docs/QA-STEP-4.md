# QA Step 4

Run on Windows with Firefox. Start the app with `pnpm dev`.

1. Setup: run `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm --filter @phrenia/web test:e2e`. Expected: every command passes.
2. Open compare: from a non-main working branch, activate `compare`. Expected: the Merge board opens with source → target and a merge preview.
3. Clean merge: add a task only on the source branch, compare and merge. Expected: merge button is enabled; merge creates one commit; main contains the task; the source branch is marked merged.
4. Same field conflict: edit the same field differently on main and the source branch. Expected: merge preview lists one field conflict and merge is disabled.
5. Resolve field conflict: choose main, source or a custom value. Expected: merge enables only after a choice; merged value is the selected value.
6. Delete-versus-edit: remove a task on one branch while the other edits it. Expected: preview lists an edit-versus-delete conflict with keep/delete choices.
7. Resolve delete-versus-edit: choose keep or remove. Expected: merge applies the chosen result and never partially writes.
8. Different fields: edit different fields on each branch. Expected: clean merge combines both fields without a conflict.
9. Unresolved merge: try merge with no resolution. Expected: merge is disabled and the API refuses with unresolved conflict keys.
10. Stale target: open compare, move target main, submit the old merge preview. Expected: API returns 412 with `currentHeadCommitId`; no merge commit or source merge is written.
11. Merge twice: merge the same source again. Expected: no duplicate merge applies and the history remains consistent.
12. Merge with itself: compare a branch to itself. Expected: no conflict or duplicate task loss; result preserves the plan.
13. Merge history: inspect history after merge. Expected: merge commit has target and source as parents and is newest for target.
14. Status/evidence isolation: merge with execution state present. Expected: status, Pomodoro and evidence are unchanged.
15. Viewer role: open compare as viewer. Expected: preview is readable and merge is disabled with a role message.
16. Branch or project ids: compare ids outside the project. Expected: outsider gets 404 and data reveals nothing.
17. Narrow viewport: resize below 800px. Expected: merge sections stack, controls do not overflow, and history remains readable.
18. Keyboard: use Tab and Enter only. Expected: compare navigation, radio choices, merge message and merge/cancel controls are reachable.
19. Mockup: compare the Merge board. Expected: source/target direction, automatic/conflict summaries, radio choices, warning box and merge controls match the board.
20. Console: inspect browser console. Expected: no React, API or console errors.

Automated coverage: merge-base, clean merges, field conflicts, edit-versus-delete, merge transactions and stale targets are API/engine tested. The Firefox E2E suite covers clean merge and merge page accessibility.
