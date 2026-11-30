## Step and task
Step 3: planning API and timeline, tasks T1-T6.

## What was done
Implemented the planning API, branch/commit persistence, Timeline React page, parser/layout utilities, Firefox E2E coverage and Step 3 documentation.

## What was implemented, and how
- Transactional project creation creates `main` and the empty start commit.
- Planning routes cover branches, plans, commits, history and tasks with role and 404 rules.
- Branch commits use compare-and-swap and immutable plan-version rows.
- Timeline uses one branch-plan query per lane, quick-add parsing, branch editing, history and 412 refusal state.
- Mockup boards: `Main.dc.html`, `TimelineEdit.dc.html`, `TimelineStates.dc.html`.

## Tests you ran
- `pnpm typecheck`: passed.
- `pnpm test`: passed: planning-engine 46, shared 6, ai-core 12, API 30, web 20.
- `pnpm build`: passed.
- `pnpm --filter @phrenia/web test:e2e`: passed 2 Firefox tests; branch edit, reload, axe scan and stale 412 alert.
- Live browser smoke: project creation, quick-add, branch creation, branch edit, reload persistence and history passed.

## Differences from the spec or the mockup
None known. The development-spec export was absent from the workspace, so the implementation followed `STEP-3-CONTINUE.md`, development architecture and the three mockup boards.

## Questions for the product owner
None blocking.

## Not done yet
- Complete narrow-viewport and keyboard-only manual matrix remains for QA.

## QA
- Checklist: `docs/QA-STEP-3.md`
- Send to: **QA lead** (Windows, Firefox).
- Continue at: Step 4 merge API and branch compare.
