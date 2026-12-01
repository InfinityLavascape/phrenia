## Step and task
Step 6: collaboration (members, invites, roles, project access, optimistic concurrency and audit log).

## What was done
Added workspace invitations, project access, role management, ownership transfer and project audit records.

## What was implemented, and how
- Added `invites`, `project_access`, `audit_log` and workspace-member versions to the database.
- Backfilled project access for existing projects and workspace members in migration `0003`.
- Added `GET/PATCH/DELETE /members`, invitation, project access, ownership and audit routes.
- Updated project lookup and project listing to require project access.
- Added the Members screen following `docs/mockup/Members.dc.html`.
- Kept outside-project ids at 404 and viewer writes at 403.

## Tests you ran
- `pnpm typecheck`: passed.
- `pnpm test`: passed.
  - shared: 6
  - planning-engine: 46
  - AI core: 12
  - API: 40
  - web: 20
- `pnpm build`: passed.
- API collaboration tests cover pending invites, acceptance, role changes, stale writes, project access, ownership and outsider/viewer rules.
- Browser checks: not yet verified.

## Differences from the spec or the mockup
- Invitations are in-app records because no email provider is configured. Accepting requires the invited email to sign in.
- Project access is separate from workspace membership and is grantable per project.

## Questions for the product owner
None blocking. Both collaboration assumptions are recorded in `docs/STEP-6-CONTINUE.md`.

## Not done yet
- Manual Windows/Firefox QA from `docs/QA-STEP-6.md`.
- Browser accessibility scan and visual confirmation.
- Step 7 integrations.

## QA
- Checklist: `docs/QA-STEP-6.md`
- Send to: **QA lead** (Windows, Firefox).
- Continue at: Step 7 integrations.
