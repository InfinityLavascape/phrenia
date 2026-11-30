# QA Step 3

Run on Windows with Firefox. Set up the API and web with `pnpm dev`.

1. Setup: run `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm --filter @phrenia/web test:e2e`. Expected: every command passes.
2. Empty state: sign up, create a project, open Timeline. Expected: `main` is shown with `0 commits`, no bars, and the quick-add is available.
3. Deadline shorthand: submit `read notes #12/14`. Expected: a bar or deadline diamond appears and the editor shows the deadline.
4. Window shorthand: submit `lit worksheet #12/10-12/14`. Expected: the task is a window bar from 10 Dec to 14 Dec.
5. Short-end shorthand: submit `worksheet #12/10-14`. Expected: window ends on 14 Dec, with no deadline.
6. Relative shorthand: submit `review #today`, then `review #tmrw`. Expected: deadlines are today and tomorrow respectively.
7. Weekday shorthand: submit `plan #mon-fri`. Expected: a window starts on the next Monday and ends on that week's Friday.
8. Estimate and priority: submit `study ~90m !p2`. Expected: planned time is 90m and priority is p2.
9. Invalid shorthand: submit `bad #foo ~x !p9 @linh`. Expected: every unreadable token and the members error are listed and no task is created.
10. Empty title: submit only `#today`. Expected: title error is shown and no task is created.
11. Window validation: submit `bad #12/20-12/14`. Expected: window-end-before-start error is shown and no task is created.
12. No-dates strip: add a task without a date. Expected: it appears in `no dates yet` and can be selected to open the editor.
13. Branch copy: create `exam-week` from main. Expected: both lanes appear, the copied bars are grey, and the branch history is readable.
14. Branch edit: change the task window on `exam-week` and save. Expected: exam-week bar changes and becomes coloured; main stays unchanged.
15. Reload: reload the page. Expected: main and exam-week plans persist as previously displayed and history remains visible.
16. Refused save: open a stale task copy in two browser windows, change a field and save once, then change a different field in the old copy and save. Expected: 412 alert appears with `show the latest` and `keep my edit open`; no edit is saved over the first change. QA must make an actual field change in the stale copy; saving unchanged fields intentionally does nothing.
17. Keyboard: use Tab and Enter only. Expected: quick-add, lane label, bars, editor controls and save are reachable and operable.
18. Narrow viewport: resize below 800px. Expected: lane tracks scroll inside their box and controls do not fall off screen.
19. Mockup comparison: compare empty, Timeline, edit, refused-save and viewer states with the three Timeline boards. Expected: wording and layout follow the boards; no invented controls or subject colours. Nearby deadlines must occupy separate rows or remain visibly labeled rather than overlapping.
20. Viewer: the Members screen is not built yet. Create a viewer membership directly in the API/Postgres test setup or automated role test. Expected: plan is readable, quick-add and branch controls are disabled or read-only, and a clear role message is shown. QA may skip this manual UI check until Step 6; automated API viewer coverage remains required.
21. Console: inspect browser console. Expected: no application, API or React console errors.

Automated coverage: branch isolation, stale rollback, clearing fields, role checks, canonical hashes and Timeline parser/layout tests are covered by the unit/API suites. QA may skip duplicating those automated cases.
