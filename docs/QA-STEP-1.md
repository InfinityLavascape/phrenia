# QA checklist: step 1 foundation

Run on Windows in Firefox. Report each item as pass or fail, with a note or screenshot for any fail. If step 0 items 11 to 13 (local model check) are still undone, please do them too and report them.

## A. Setup and automated checks

1. Extract the zip into a NEW, empty folder (not over an older version: extracting over one keeps files that were removed, and an old `apps\api\src\auth.test.ts` makes typecheck fail). Then in PowerShell: `pnpm install`. Expected: no errors. (If it stops with `ERR_PNPM_IGNORED_BUILDS`, run `pnpm approve-builds esbuild`.)
2. `pnpm typecheck`. Expected: no errors.
3. `pnpm test`. Expected: all pass. Counts: planning-engine 14, shared 6, ai-core 12, api 21, web 7 (60 tests).
4. `pnpm build`. Expected: succeeds.

## B. Accounts

5. `pnpm dev`, open http://localhost:5173 in Firefox. Expected: the sign-in screen.
6. Choose "create account". Enter a name, an email and a password of 5 characters, then submit. Expected: a message saying to use at least 8 characters.
7. Use a password of 8 or more characters. Expected: you land on "welcome, <your name>" with a form to create your first project.
8. Click "sign out". Expected: back on the sign-in screen. Sign in with a wrong password. Expected: an error message, still signed out. Sign in with the right one. Expected: signed in.
9. Press F5 on the signed-in page. Expected: still signed in.

## C. Projects

10. Create a project with an empty name. Expected: a message asking for a name.
11. Create a project called "term project". Expected: the nav shows `/ term project` and the timeline tab opens.
12. Open the settings tab. Rename the project and press save. Expected: "Saved", and the nav shows the new name.
13. In settings, create a second project. Expected: a project picker appears in the nav; choosing a project changes the name shown and survives F5.
14. Archive a project from settings. Expected: it disappears from the picker. (Restoring comes later.)

## D. Navigation and keyboard

15. Click all nine tabs. Expected: heading, underlined tab and address bar (`#/kanban` and so on) always agree; F5 keeps the tab.
16. Reload, then use only the keyboard. Expected: the first Tab shows "Skip to content", then the tabs in order, then "sign out"; every focused item has a visible outline; Enter on a tab opens it; the forms can be filled and submitted without the mouse.

## E. Two windows at once

17. Sign in to the same account in a normal window and a private window. Open settings in both. Save a new name in the first window, then a different name in the second. Expected: the second shows "Someone else changed this project first..." and now shows the first window's name.

## F. Keeping data

18. Stop `pnpm dev` (Ctrl+C), start it again. Expected: you can still sign in and your projects are there. To start fresh, delete the `apps\api\.pglite` folder.

## G. Optional

19. Google sign-in: see `docs/GOOGLE-SIGNIN.md`. Expected: "continue with google" appears and signs you in.

## Report back

Pass or fail for each number, plus Node and Windows versions. Anything that felt confusing counts as a finding too, even if it passed.
