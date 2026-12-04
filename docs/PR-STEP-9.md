## Step and task
<!-- e.g. Step 3: planning API and timeline, tasks T1-T4 -->
Step 9: Agile, hardening and pilot — foundations only; the step is not complete.

## What was done
<!-- Plain sentences: what changed and why. -->
Added backlog, story, sprint scope, retrospective and burndown APIs and screens. Backlog supports adding and removing selected tasks from sprint scope; Sprints shows a schedule strip. Sprint scope and execution status remain project-level and distinct from branch plan data.

## What was implemented, and how
<!-- Files, endpoints, components, decisions. Name the spec section and mockup board each part follows. -->
- Added Agile routes and focused integration coverage in `apps/api/src/routes-agile.ts` and `apps/api/src/app.test.ts`.
- Added backlog and sprint/story persistence in `apps/api/src/db/schema.ts` and the consolidated migration setup.
- Added Backlog and Sprints screens and query hooks in `apps/web/src/BacklogPage.tsx`, `apps/web/src/SprintsPage.tsx`, and `apps/web/src/queries.ts`.
- Added a main-plan schedule strip, sprint scope history, and keyboard-accessible horizontal scrolling.
- Added browser coverage for story linking, scope add/remove, timeline planning, task completion, burndown and retrospective persistence.
- Added project options for sprints and story points.
- Follows development spec sections 4, 7 and 13 and the Backlog, Sprints and Settings boards. Full mockup parity and browser QA remain.

## Tests you ran
<!-- Paste the real output summary. -->
- `corepack pnpm typecheck`: passed.
- `corepack pnpm test` (counts per package):
  - planning-engine: 46 passed
  - shared: 6 passed
  - ai-core: 14 passed
  - API: 59 passed
  - web: 20 passed
- `corepack pnpm build`: passed.
- Browser: `corepack pnpm --filter @phrenia/web exec playwright test e2e/ai-agile.spec.ts --workers=1` passed all 5 scenarios in Chromium. The Agile flow covered story linking, sprint add/remove/re-add, timeline planning, task completion, burndown and retrospective persistence. Axe reported no violations on tested screens, including Sprints. Firefox/manual keyboard QA remains outstanding.

## Differences from the spec or the mockup
<!-- Every place you did not follow them exactly, and why. "None" is a valid answer only if true. -->
- Backlog still omits story-point/task-field editing.
- The schedule strip uses main-plan windows/deadlines; branch-specific plan variants are not shown because sprint detail returns main-plan fields. Confirm this matches the intended board during design review.
- No manual Windows/Firefox, keyboard-only, deployment or pilot check has been completed for this step.

## Questions for the product owner
<!-- Format: Q, options A and B, your default, and whether it blocks you. -->
None for implementation. Backlog now exposes a selected-task remove action beside add-to-sprint; QA/design-owner review is still required.

## Not done yet
<!-- Anything from the task list that is still open. -->
- Windows/Firefox and keyboard-only QA, full Backlog/Sprints mockup review, approved deployment, and pilot with real tasks.
- Google Docs/WakaTime providers and an approved sync trigger from Step 7 remain outstanding; provider activity must not silently affect task status.

## QA
- Checklist: `docs/QA-STEP-9.md`
- Send to: **QA lead** (Windows, Firefox). For a spec and mockup cross-check, also send the diff and this report to **Claude**.
- Where to continue next: Windows/Firefox QA for Step 9 using `docs/QA-STEP-9.md`; then complete approved deployment and the real-task pilot only after QA acceptance.
