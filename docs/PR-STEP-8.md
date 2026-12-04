## Step and task
<!-- e.g. Step 3: planning API and timeline, tasks T1-T4 -->
Step 8: Settings, privacy and AI — foundations only; the step is not complete.

## What was done
<!-- Plain sentences: what changed and why. -->
Added AI preference and permission controls, provider disclosure, minimized suggestion requests, Ollama-in-browser and Gemini provider paths, suggestion decisions, and atomic per-user daily usage tracking. Settings now checks Ollama, downloads and removes models, and reports download progress. The Planner uses structured suggestion editing. AI remains opt-in and does not change a plan until acceptance.

## What was implemented, and how
<!-- Files, endpoints, components, decisions. Name the spec section and mockup board each part follows. -->
- Added AI preference, suggestion preparation/output/decision routes and tests in `apps/api/src/routes-ai.ts` and `apps/api/src/app.test.ts`.
- Added prompt/output schemas and the Gemini provider under `packages/ai-core/`.
- Added the AI Planner and Settings controls in `apps/web/src/AiPlannerPage.tsx` and `apps/web/src/SettingsPage.tsx`.
- Added browser coverage for opt-in defaults, Ollama model management, mocked local generation, and accept/modify/reject decisions in `apps/web/e2e/ai-agile.spec.ts`.
- Added the daily usage table and migration `apps/api/drizzle/0009_ai_daily_usage.sql`.
- Follows development spec sections 7, 9 and 13, with the Planner and Settings boards. The current UI still needs a design-owner cross-check.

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
- Browser: `corepack pnpm --filter @phrenia/web exec playwright test e2e/ai-agile.spec.ts --workers=1` passed all 5 scenarios in Chromium. Axe reported no violations on Settings, Planner, Integrations, Canvas review, Backlog and Sprints. Ollama endpoints are mocked for model download/generation; this does not verify a real model.

## Differences from the spec or the mockup
<!-- Every place you did not follow them exactly, and why. "None" is a valid answer only if true. -->
- Settings model detection/download/removal and Planner accept/modify/reject flows are covered by browser tests using mocked Ollama endpoints. The live Ollama service returned an empty model list (`{"models":[]}`), so real model download and generation remain unverified.
- Gemini requires an API key and was not verified against a real provider account.
- Firefox/manual keyboard QA and a visual cross-check against the design boards remain outstanding.

## Questions for the product owner
<!-- Format: Q, options A and B, your default, and whether it blocks you. -->
None for implementation. The structured editor follows the documented suggestion-card controls; QA/design-owner review is still required.

## Not done yet
<!-- Anything from the task list that is still open. -->
- Real Ollama model download/generation, Gemini with an approved key, and real-provider outage/retry checks.
- Windows Firefox and keyboard-only acceptance, full mockup parity review, deployment, and pilot.

## QA
- Checklist: `docs/QA-STEP-8.md`
- Send to: **QA lead** (Windows, Firefox). For a spec and mockup cross-check, also send the diff and this report to **Claude**.
- Where to continue next: Windows/Firefox QA for Step 8 using `docs/QA-STEP-8.md`, then Step 9 QA. Do not mark the step complete until the real-provider and owner checks are recorded.
