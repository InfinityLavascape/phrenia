# Review of steps 3 and 4 (commit fcdd618, pull request #2)

Reviewer: Claude. Date: 30 Nov 2026. Method: cloned `InfinityLavascape/phrenia` at `main`, installed from the lockfile, ran typecheck, tests and build, read the server and web code, wrote extra probe tests against the API, and ran a real browser pass (Chromium, since Firefox is not available to me) including an accessibility scan. Not run by me: the Firefox end-to-end suite (`pnpm --filter @phrenia/web test:e2e`), which needs Firefox.

## Verdict

**Step 3: passes.** The acceptance check (make a branch, change a task on it, main is unchanged, reload and it persisted) works, and the timeline matches the mockup closely.
**Step 4: the engine and API work, with three real bugs; the merge screen does not match the Merge board and the report says it does.** Fix F1 to F5 before step 5.

## What checked out

- Clean install, `pnpm typecheck`, `pnpm build` pass. `pnpm test`: 117 tests (engine 46, shared 6, ai-core 12, api 33, web 20) all pass.
- Migrations match the schema (`drizzle-kit generate` says nothing to migrate). No secrets, `.env`, database folders or build output are committed.
- Two commits sent at once with the same base: exactly one succeeds, the other gets 412, and no stray task is left behind.
- Branch rename, duplicate names (case-insensitive), 61-character names, history order and limit, commit count (excludes the start commit): all correct.
- A branch id used under another project: 404. Viewer: can compare, gets 403 on merge and branch creation.
- Merging the same branch a second time only brings the new changes (the merge base moves correctly).
- Timeline in the browser: empty state, quick-add errors (`#foo`, `@linh`), bars, diamond-only tasks, the "no dates yet" strip, duplicate branch name message, "window ends before it starts" message, grey and coloured bars, reload keeps everything. Accessibility scan (WCAG 2 A and AA): no violations on the empty timeline, the timeline with two lanes and the editor, and the merge page.

## Findings to fix

### F1. Merging a branch into itself creates a junk merge commit (bug)
`POST .../branches/:id/merge` with `targetBranchId` equal to the branch id returns 201 and writes a merge commit whose two parents are the same commit.
Expected: 400 "Pick two different branches", nothing written. Add an API test.

### F2. A custom resolution is stored without any validation (bug, data integrity)
Resolving a conflict with `{ "custom": "banana" }` for `deadline` merged successfully and stored "banana" in main's plan. Confirmed both through the API and by typing it in the "other" box on the merge page. A custom window that ends before it starts would also pass.
Expected: after applying resolutions, validate every touched task with the same rules a commit uses (`PlanFieldsInput` types and dates, window order). On failure answer 400 naming the field, and write nothing. In the web page, use a date input for date fields instead of free text. Add tests: bad date, bad type, window end before start.

### F3. Merge does not check the source branch's head (bug, spec 12.3)
Spec section 12.3 says a merge must check the base and head commit of both branches. The request only carries the target's head. Reproduced: compare, then commit a new task to the source branch, then merge with the old target head. The new task was merged into main although the person never saw it.
Expected: add `sourceCommitId` (the source head shown in the preview) to the merge request; if the source moved, answer 412 with the current head and write nothing. The page sends it and shows a refused-merge message like the one on the timeline ("exam-week changed since you opened this"). Add tests.

### F4. The merge screen does not follow the Merge board
Differences found (compare with `docs/mockup/Merge.dc.html`):
- No per-task mini timelines. The board shows each changed task with rows for base, main, the branch and the result, on one date axis. The app shows plain text.
- Each changed field is its own card, repeating the task name ("geo exam thesis · changed windowEnd", then "· changed windowStart"), with only "auto applied from exam-week". No old or new values are shown, so a person cannot see what they are merging.
- Different-field merges (the board's "lit worksheet", with chips) have no equivalent.
- No commit graph. The board shows two lines, a ringed base commit and a dashed pending merge node, with message, short id, branch and date. The app shows one flat list of circles that mixes both branches without saying which is which.
- The merge message box shows its text as a placeholder; the board has it filled in.
- Warnings show raw task ids and raw codes. The code builds `warning.taskIds.join(" and ")` (these are UUIDs) and prints `warning.kind` for everything except overlap, so a person sees "after_deadline". The board shows sentences with task names and dates.

Decision needed from the product owner (Claude can draw either): (A) build the board as drawn, reusing the timeline's lane and layout code for the mini timelines; (B) Claude redraws a simpler board (one card per task listing "before to after" values and chips, and a plain commit list with branch labels) that Copilot can match fast. Recommendation: A for the mini timelines, because they are the part students will understand, and a simpler commit list for step 4 if the graph is costly. Until decided, do not mark the Merge UI as complete.

### F5. The reports say more than is true
- `docs/PR-STEP-4.md`: the test line still reads "counts per package." (a placeholder), and "Differences from the spec or the mockup" says "None known", which is wrong (F4).
- `docs/STEP-4-CONTINUE.md` says "Merge UI: complete" and "exactly as the board shows".
- `docs/QA-STEP-4.md`: item 19 says the page matches the board (it does not); items 11 and 12 have vague expected results, and item 12 does not describe what the code did (it created a commit; see F1); item 14 (status, Pomodoro and evidence untouched) cannot be tested until step 5 creates that data, so mark it not applicable for now.
Fix the documents after F1 to F4, and write real numbers and real differences.

### F6. Smaller things
- Creating a branch with a name that is taken shows the right message, but also throws an unhandled promise error (`pageerror: Branch name taken` in the console). Catch it.
- On the main lane every bar is grey, because `classifyForLane` compares main with itself. The Timeline board shows main's bars coloured and greys only the unchanged bars on other lanes. Treat the main lane as "changed" style (or add a neutral coloured style for it).
- `routes-planning.ts` types the helper's context as `any`, and `merge-planning.ts` uses `as never` casts to pass the database around. Replace with proper types.
- The end-to-end suite is not part of CI (`ci.yml` runs typecheck, tests and build only). Fine for now; decide whether to add Firefox to CI.

### F7. Missing tests from the step 3 list
Not found in `app.test.ts`: history `limit`, two simultaneous commits, identical field sets sharing one plan version, a branch id from another project (404), and the lazy creation of main for a project that has none. Add them, plus tests for F1 to F3.

## Where to continue

1. Fix F1, F2, F3 and F7 (server, with tests).
2. Wait for the decision on F4, then build the merge screen as decided.
3. Fix F5 and F6.
4. Re-send the pull request with an honest report. Then step 5.
