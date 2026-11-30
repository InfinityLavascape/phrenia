# How we work: Copilot builds, Claude designs and reviews, the product owner decides and tests

## Who does what

**GitHub Copilot: builder**
- Writes the code, the automated tests and the QA checklist for each build step, following the development spec and the mockup.
- Cross-references every screen it builds with the matching mockup board (`docs/MOCKUP-MAP.md`) and every behaviour with the spec.
- Runs its own checks (typecheck, tests, build, a browser pass with an accessibility scan) and reports the real results.
- Hands the work to QA with a pull request report, and says where the next person should continue.
- Does not decide product behaviour, does not edit the mockup or the spec, and does not invent screens. It asks.

**Product owner and QA lead (the user)**
- Tests every delivery on Windows in Firefox against the numbered checklist, and reports pass or fail with notes or screenshots.
- Answers the builder's questions, makes the product decisions, merges pull requests after QA, and owns accounts, keys and deployment.
- Exports the development spec into `docs/spec/development-spec.md` whenever it changes (Copilot cannot open claude.ai links).

**Claude: design owner, QA support, document keeper**
- Owns the mockup (the design canvas). When the builder needs a screen or state that is not drawn, Claude draws it first. The static export in `docs/mockup/` is refreshed after each change.
- Owns the development spec and the development journal. A journal entry is added after each QA pass.
- Reviews work against the spec and the mockup when the user sends a diff or a zip plus the report: a pass or fail for each spec item and each screen, with exact differences. Can also run the automated tests and a browser pass in its own sandbox from a zip.
- Writes or extends QA checklists on request.
- Cannot see the GitHub repository. Anything Claude should review must be sent as a zip, or as the output of `git diff main...<branch>`, together with the pull request report.

## Sources of truth and what wins

1. Behaviour and data: `docs/spec/development-spec.md`, then the original product spec (`docs/spec/product-spec-v1.0.vi.md`).
2. How it looks and which controls exist: the mockup boards in `docs/mockup/`.
3. Decisions already taken in code: `docs/ARCHITECTURE.md`, `docs/ENGINE.md`.
4. When two of these disagree, or one is silent: stop, write the question in the report, and wait. Do not choose silently.
5. A screen or state that is not in the mockup is not built until Claude has drawn it. (Step 1 QA found an invented screen; this rule prevents it.)

## Branches and pull requests

- One branch per step or task group: `step-3/planning-api`, `step-3/timeline`, and so on. Small commits with plain messages.
- Open a pull request into `main` with the template in `.github/pull_request_template.md`. The report in the pull request is the handover: what was done, how, test results, differences from the spec or mockup, questions, what is not done, and where to continue.
- CI (typecheck, tests, build) must be green before QA starts.
- The product owner merges after QA passes. Nobody pushes to `main` directly.

## Definition of done for a step

1. `pnpm typecheck`, `pnpm test`, `pnpm build` pass, with new tests for new behaviour (bugs get a test that fails first).
2. The UI matches the mockup boards for that step (fonts, spacing, wording, states).
3. A browser pass was run (Firefox if possible, otherwise Chromium) including keyboard-only use and an accessibility scan with no violations.
4. `docs/QA-STEP-N.md` exists: numbered checks, each with the exact action and the expected result.
5. The pull request report is complete and honest. "Not verified" is a valid thing to write; hiding it is not.
6. QA passes. Then the journal entry is added.

## Reporting format

Use the pull request template. Rules for the content:
- Test results are real output, with counts per package.
- Every difference from the spec or the mockup is listed with a reason.
- Questions use one format: `Q`, options A and B, your default, and whether it blocks you.
- End with "Continue at:" and the next task id.

## Who tests what

| Kind of check | Who | How |
|---|---|---|
| Automated tests, typecheck, build | Copilot (CI repeats it) | `pnpm test` and friends |
| Browser pass and accessibility scan | Copilot first, Claude can repeat | Playwright with axe |
| Manual checks on Windows in Firefox | QA lead | `docs/QA-STEP-N.md` |
| Spec and mockup cross-check | Claude on request, or the QA lead | Send the diff and the report; reply lists pass or fail per item |
| Roles and permissions with several people | Automated tests; manual once the Members screen exists (step 6) | Test accounts |

## Escalation

- Product question, missing screen, or spec conflict: put it in the report under "Questions", mark blocking or not, and continue with unblocked work.
- A decision the product owner makes is recorded by Claude in the development spec, then re-exported.
- A bug found in QA: the QA lead writes the number and what happened; Copilot fixes it with a test; QA rechecks that item.

## Environment facts

- QA machine: Windows, Firefox as the main browser. Node 22 and pnpm 12.
- No Google Cloud access at the moment: Google sign-in is built but stays switched off without keys.
- No budget for paid services: AI uses a local model first, then free tiers with opt-in.
- Free hosting limits apply later (see the development spec, section 2).
