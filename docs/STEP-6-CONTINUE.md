# Step 6: collaboration

## Status

Implementation is complete for:

- Members list by project
- Pending workspace invitations by email
- Invite resend and cancellation
- Invitation acceptance for the signed-in email
- Editor/viewer role changes with member version checks
- Project access rows
- Owner-only project access changes
- Ownership transfer
- Project-scoped audit log
- Members screen
- Outsider 404 and viewer write refusal

## Assumptions

- Invitations are in-app records rather than email delivery. A future email provider can notify an invited address, but acceptance requires the user to sign in.
- Project access is separate from workspace membership. Workspace members can be granted access per project.

## Files

- Shared collaboration DTOs: `packages/shared/src/index.ts`
- Collaboration schema: `apps/api/src/db/schema.ts`
- Collaboration API: `apps/api/src/routes-collaboration.ts`
- Members UI: `apps/web/src/MembersPage.tsx`
- Members navigation: `apps/web/src/Shell.tsx`
- Members styles: `apps/web/src/styles/tokens.css`
- Database migration: `apps/api/drizzle/0003_dear_living_mummy.sql`

## Verification

- `pnpm typecheck`: passed
- `pnpm test`: passed — shared 6, planning-engine 46, AI core 12, API 40, web 20
- `pnpm build`: passed
- Manual Firefox/QA and browser accessibility remain required

Continue at: Step 7 integrations (Canvas first, then Google Docs and WakaTime).
