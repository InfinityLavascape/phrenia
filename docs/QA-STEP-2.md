# QA checklist: step 2 planning engine (plus the style fixes)

Run on Windows. Extract the zip into a NEW, empty folder (see the README), then `pnpm install`. Report each item as pass or fail, with a note or screenshot for any fail. Anything that confuses you counts as a finding.

## A. Automated checks

1. `pnpm typecheck`. Expected: no errors.
2. `pnpm test`. Expected: all pass. Counts: planning-engine 46, shared 6, ai-core 12, api 21, web 7 (92 tests).
3. `pnpm build`. Expected: succeeds.

## B. Style now follows the mockup (Firefox)

Compare the running app with these boards on the mockup canvas: Sign in, First project, Settings.

4. `pnpm dev`, open http://localhost:5173. Expected: the same monospace font as the mockup (JetBrains Mono), the same pale background, light grey buttons, and a card-style sign-in with "continue with google" at the top.
5. The Google button is visible but greyed out, with a line saying Google sign-in is not set up. Expected, because no Google keys are set.
6. Create an account. Expected: a first-project screen with one quick-add line. Type a name and press Enter. Expected: the project opens and its name shows in the top bar after "phrenia /".
7. Open the settings tab. Expected: an index on the left (account, projects, this project) and three boxes like the mockup's Settings board. Add a second project from the "new project" line, switch between projects with the "open" buttons, rename one, and sign out from the account box.
8. Tell me what still looks different from the mockup, even small things. (The "?" help button and the other settings sections are not built yet on purpose.)

## C. The merge rules, by hand

In PowerShell from the project folder:

9. `pnpm scenario exam-week`. Expected: the same numbers as the mockup's Compare and merge board: 3 tasks combine automatically, 2 need your decision (the geo thesis deadline, and the poster draft that was edited on one side and removed on the other), and a warning that calc revision and esl challenge 5 overlap. It also warns that the geo thesis is planned past its deadline, because main's deadline wins by default.
10. `pnpm scenario exam-week theirs`. Expected: the deadline becomes 2026-12-17, the poster draft is gone, and only the overlap warning is left.
11. `pnpm scenario clean-merge`. Expected: 0 decisions, and main's own change to the esl window is kept.
12. `pnpm scenario dependencies`. Expected: write up waits for plot and read (one side removed "clean data", the other added "read papers"; both kept).
13. Make your own case: copy `packages\planning-engine\scenarios\clean-merge.json`, change the same field of the same task on both sides to different values, and run it with the new name. Expected: a decision appears. Change one side back to match the starting plan. Expected: the decision disappears.

## D. Read the rules

14. Read `docs/ENGINE.md` (rules, then the scenario list). Is any rule surprising, wrong or missing for how students would plan? That is the most valuable feedback in this step.
