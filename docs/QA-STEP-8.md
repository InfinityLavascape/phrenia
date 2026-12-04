# QA Step 8 — Settings, privacy and AI (in progress)

Run on Windows in Firefox. Local-model checks require Ollama running on the same computer. Gemini checks require an API key configured locally; never commit keys. The automated Chromium run `corepack pnpm --filter @phrenia/web exec playwright test e2e/ai-agile.spec.ts --workers=1` passed 5 scenarios with no axe violations. Ollama model management and suggestion generation were mocked; the live service had no models installed at last check, so real-provider behavior is still unverified.

1. Setup: run `corepack pnpm typecheck`. Expected: every workspace package typechecks. Latest result: passed.
2. Setup: run `corepack pnpm test`. Expected: all package test suites pass. Latest result: planning-engine 46, shared 6, ai-core 14, API 59 and web 20 passed.
3. Setup: run `corepack pnpm build`. Expected: web and API builds succeed. Latest result: passed.
4. Open Settings → data and privacy for a new user. Expected: AI is off, each permission is off, and the UI says no AI request is sent while disabled.
5. With AI disabled, attempt each Planner suggestion action. Expected: the request is refused, no provider is contacted, no suggestion is saved and no plan changes.
6. Enable AI and turn on only task text. Reload Settings. Expected: the choice persists; every other data permission remains off and remains individually controllable.
7. Select Ollama. Expected: the disclosure identifies local processing, and the selected local model tag persists after reload.
8. With a supported local Ollama model available and task-text permission enabled, request an estimate. Expected: a schema-validated estimate shows a range, steps, assumptions and confidence; the task plan remains unchanged. Automated mock coverage passes; repeat with a real installed model.
9. Request an estimate with personal Pomodoro history disabled, then enabled. Expected: only the user's completed sessions are included when permitted; another user's history is never sent.
10. Request a priority suggestion for an unlocked task. Expected: the suggestion is not applied until accepted. Lock the task priority and try again. Expected: the API refuses to suggest a replacement.
11. Request a conflict explanation for two conflicting branches. Expected: the planning engine supplies the conflict; the model explains it without choosing a resolution or modifying either branch.
12. Request a draft branch. Expected: the draft is shown as unsaved, and neither main nor another branch changes until acceptance.
13. Modify and accept a suggestion. Expected: the edited output is validated, acceptance applies only the supported suggestion, and a stale plan head is reported without losing the user's edit.
14. Reject a suggestion. Expected: its decision is recorded and no plan or task status changes.
15. Use the daily limit, then submit one more request. Expected: the API returns a clear limit response; other project features remain usable.
16. With Gemini configured and explicitly selected, inspect the provider disclosure and run one request. Expected: only permitted, minimized input is sent to Gemini; a missing key produces a clear error without saving a plan change.
17. Simulate an unavailable local provider. Expected: the error is visible and the Planner remains usable; no success-shaped fallback or plan change occurs.
18. Keyboard-only: navigate Settings and Planner with Tab, Space and Enter. Expected: focus is visible and every toggle, selector, action and suggestion decision is reachable.
19. Run an accessibility scan on Settings and Planner. Expected: no WCAG 2 A/AA violations; text is at least 12px and interactive targets at least 24px.
20. Inspect the browser console and network panel during the scenarios. Expected: no uncaught UI errors; with AI off, no request reaches Ollama or Gemini.
21. Manual acceptance still required: install a model through Settings and verify real Ollama generation, check outage/retry behavior and Gemini only if configured, compare the UI with the mockups, and repeat keyboard/axe checks in Firefox before accepting this step.
