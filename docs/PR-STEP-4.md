## Step and task
Step 4: merge screen, merge commit and conflict resolution.

## What was done
Added merge preview and atomic merge commit API, shared merge schemas, Merge React screen and Firefox coverage.

## What was implemented, and how
- `GET /api/v1/projects/:id/branches/:bid/compare?target=<branchId>` computes merge-base, three-way merge, conflicts, incoming changes and scheduling warnings.
- `POST /api/v1/projects/:id/branches/:bid/merge` refuses unresolved conflicts and stale target heads, creates a two-parent merge commit transactionally and marks the source branch merged.
- Browser route `#/merge/:source/:target` follows `Merge.dc.html`.
- Merge controls remain disabled until every conflict is resolved.

## Tests you ran
- `pnpm typecheck`: passed.
- `pnpm test`: counts per package.
- `pnpm build`: passed.
- `pnpm --filter @phrenia/web test:e2e`: 3 Firefox tests passed, including axe and clean merge.
- API merge suite: 33 tests passed.

## Differences from the spec or mockup
None known. The merge board was implemented with neutral bars and no subject colours.

## Questions for the product owner
None blocking.

## Not done yet
Manual Step 5-style execution isolation remains outside Step 4 scope. Viewer UI with live membership requires Step 6.

## QA
- Checklist: `docs/QA-STEP-4.md`
- Send to: QA lead on Windows/Firefox.
- Continue at: Step 5 execution.
