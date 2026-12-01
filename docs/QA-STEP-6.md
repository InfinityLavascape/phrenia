# QA Step 6

Run on Windows with Firefox. If Firefox is unavailable, use Chromium.

1. Setup: run `pnpm typecheck`. Expected: all workspace packages pass.
2. Setup: run `pnpm test`. Expected: shared, planning-engine, AI core, API and web suites pass.
3. Setup: run `pnpm build`. Expected: the web application builds successfully.
4. Open Members: sign in as project owner and open the Members tab. Expected: the Members board shows the owner, pending invites, project access and role descriptions.
5. Invite: enter a valid email and choose editor or viewer. Expected: the invite appears in Pending invites and can be resent or cancelled.
6. Duplicate invite: submit the same email while it is pending. Expected: an existing-invitation conflict is shown and no duplicate row appears.
7. Accept invite: sign in as the invited email and accept the pending invitation. Expected: the user becomes a workspace member and gains project access.
8. Wrong account: open an invite while signed in with another email. Expected: the server refuses it and access is unchanged.
9. Role change: owner changes an editor to viewer and a viewer to editor. Expected: role updates and the member row reflects it.
10. Stale role: open a member row in one browser, change it in another, then submit the stale change. Expected: 412 returns the current role and no stale update applies.
11. Viewer write: sign in as viewer and open Members. Expected: role, invite and project access controls are absent or refuse writes.
12. Remove project access: owner removes a member's project access. Expected: that member gets 404 for the project and other workspace access remains intact.
13. Restore project access: owner restores access. Expected: the member can open the project again.
14. Owner transfer: owner chooses a member and transfers ownership. Expected: the chosen member becomes owner and the prior owner becomes editor.
15. Transfer guard: owner tries to choose nobody or a member outside project access. Expected: no transfer occurs and a clear error or disabled choice is shown.
16. Audit: change a role, invitation or project access. Expected: recent changes records actor, action and target.
17. Outsider: open a project as a non-member. Expected: 404, with no project name or member data exposed.
18. Two-browser concurrency: two browsers edit the same member role concurrently. Expected: stale write is clear and only the first version applies.
19. Narrow viewport: resize below 900px. Expected: Members sections stack and controls do not overflow.
20. Keyboard: use Tab and Enter only. Expected: invite fields, role choices, member controls, access checkboxes and audit content are reachable.
21. Mockup: compare the Members board. Expected: invite box, member rows, pending invites, project access and role explanation panels match neutral mockup styling.
22. Console: inspect browser console. Expected: no React, API or console errors.
