# Phrenia — Development Journal

A running record of every update to Phrenia: design, specification and, later, code. One entry per update, oldest first, newest at the bottom. Every entry has the task, the date, what was done, what was implemented and how, the purpose, and a link to evidence.

The entries for 25 to 27 Nov 2026 were written after the fact from the project history. The date is the day the work was saved, so correct any date that is off.

## Entries

### 2026-11-25 · First Phrenia spec and early mockups

- **Task:** Define Phrenia's first concept (layered timeline) and mock it up.
- **Date:** 25 Nov 2026
- **What was done:** A first written spec (Layered Timeline, Kanban with Backlog/Ready/Doing/Done, analytics, a Gemini-powered AI assistant) was personalized as Phrenia, followed by a v0.2 spec document and four UI mockups.
- **What was implemented, and how:** Documents and mockups only, no code. The detailed contents of this early iteration were not recorded in this journal.
- **Purpose:** Give the product a name, a brand and core values (minimalist, professional, intuitive, accessible for students), and make the vague UI concept concrete.
- **Evidence:** No link on file for this early iteration. It was superseded by the v1.0 spec below.

### 2026-11-25 · Product & System Specification v1.0

- **Task:** Replace the layered-timeline concept with the full product specification.
- **Date:** 25 Nov 2026
- **What was done:** A complete specification (in Vietnamese) was added to the project. It defines the Branchable Timeline (branch, commit, three-way merge), Kanban, Pomodoro with Progress Evidence, integrations (Docs, VS Code, Canvas, optional Calendar), human-controlled AI, optional Agile, team roles, architecture, risks and a milestone roadmap.
- **What was implemented, and how:** A specification document only. Key rules: planning data is versioned per branch while status, Pomodoro and evidence are project-level; focus time never counts as completion; AI only suggests.
- **Purpose:** Set Phrenia apart from calendar apps and define the MVP, its acceptance criteria and its build order.
- **Evidence:** Project file `writing-block.md` in the Phrenia project.

### 2026-11-26 · Timeline screen mockup

- **Task:** Mock up the main Timeline screen in the style of the user's "homework" app.
- **Date:** 26 Nov 2026
- **What was done:** The first screen of a new UI mockup was designed and published as a design canvas.
- **What was implemented, and how:** One HTML board using a monospace font, a pale lavender-white background and hairline borders. It has a quick-add input (shorthand for assignee, date, estimate, priority), three branch lanes (main, exam-week, split-geo) on one date axis, bars for planned windows, diamonds for deadlines, a today line, a merge-conflict strip, an AI suggestion strip with accept, modify and reject, task lists and a log.
- **Purpose:** Test whether the minimalist style stays readable on a dense screen, and show the spec's Branch Lanes view.
- **Evidence:** [Phrenia mockup canvas (Timeline board)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Kanban and Backlog mockups

- **Task:** Design the Kanban and Backlog screens with a different layout from the Timeline.
- **Date:** 26 Nov 2026
- **What was done:** Two more boards were added with the same header and navigation.
- **What was implemented, and how:** Kanban has five status columns with cards showing subject, date, assignee and subtask progress, plus filters, ghost cards for tasks outside the viewed plan, and a keyboard shortcut box. Backlog is a two-pane planning view with a dense task list grouped by source and a Canvas change notice.
- **Purpose:** Show that status is shared across branches while plans differ, and give a keyboard alternative to drag and drop.
- **Evidence:** [Phrenia mockup canvas (Kanban and Backlog boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Compare and merge screen

- **Task:** Design the branch comparison and merge screen.
- **Date:** 26 Nov 2026
- **What was done:** A first version used a three-way table. After feedback that tables are unintuitive for students, it was rebuilt.
- **What was implemented, and how:** Each changed task is drawn like on the timeline, with rows for base, main, the branch and the result. Conflicts are labeled radio groups. A narrow left column holds the tasks and a vertical commit graph sits on the right, showing the base commit and a pending merge. The merge button stays disabled until all conflicts are resolved, and scheduling warnings appear after.
- **Purpose:** Make Git-style merging understandable without Git knowledge, and show the spec's rule that conflicts are never resolved automatically.
- **Evidence:** [Phrenia mockup canvas (Compare and merge board)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Sprints and Activity screens

- **Task:** Add the Sprints and Activity tabs and remove overlap with Backlog.
- **Date:** 26 Nov 2026
- **What was done:** Sprints was first too similar to Backlog, so the two were separated. Activity was restyled after feedback.
- **What was implemented, and how:** Backlog now only plans tasks into sprints. Sprints shows a day-by-day schedule of the next sprint, history, retrospectives and a burndown with scope changes. Activity became a Gmail-style inbox list with labels, unread state and source tags.
- **Purpose:** One clear job per tab, and an activity view that students already know how to read.
- **Evidence:** [Phrenia mockup canvas (Sprints, Activity and Backlog boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Pomodoro as its own tab

- **Task:** Make the Pomodoro timer prominent.
- **Date:** 26 Nov 2026
- **What was done:** The small timer box was removed from the Timeline and a dedicated screen was added.
- **What was implemented, and how:** A very large timer, a horizontal carousel of filled and hollow dots for work and break phases, and no start button: click anywhere (or press space) to start. A "pomodoro" tab was added to the navigation of every screen.
- **Purpose:** The timer felt invisible inside the Timeline, and a full-screen timer supports focus.
- **Evidence:** [Phrenia mockup canvas (Pomodoro board)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Accessibility and consistency pass

- **Task:** Review the whole mockup and fix inconsistencies and accessibility problems.
- **Date:** 26 Nov 2026
- **What was done:** The mockup was rated about 7.5 out of 10 and fixed.
- **What was implemented, and how:** Faded low-contrast text replaced by flat grey styles; a visible checked state for checkboxes; text raised to at least 12px; buttons at least 24px tall; a visible focus outline; active navigation marked with `aria-current`; labeled radio groups; keyboard start for Pomodoro. Data contradictions were fixed (conflict counts, branch changes, who created a branch, the sprint filter).
- **Purpose:** Meet the spec's accessibility requirements and keep the sample data consistent across screens.
- **Evidence:** [Phrenia mockup canvas (all boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Task detail and AI planner screens

- **Task:** Mock the screens that hold evidence and AI suggestions.
- **Date:** 26 Nov 2026
- **What was done:** Two boards were added, and an "ask ai" button was added to the Timeline.
- **What was implemented, and how:** Task detail shows status, subtasks, an evidence feed labeled by source, plan history, and deadline, planned window and planned duration as three separate values, with a lock on priority. The AI planner is a chat with a dashed draft-branch card (accept, modify, reject), an estimate card that separates focus time from calendar time, toggles for what the AI can see, and a suggestion log.
- **Purpose:** Show evidence as activity rather than completion, and keep AI suggestions clearly separate from confirmed plans.
- **Evidence:** [Phrenia mockup canvas (Task detail and AI planner boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Integrations become monitoring only; spec amendment v1.1

- **Task:** Correct a misunderstanding about integrations and update the spec.
- **Date:** 26 Nov 2026
- **What was done:** Screens for a Google Docs add-on and a VS Code extension had been built by mistake. They were removed from the design, WakaTime replaced VS Code, and the spec was amended.
- **What was implemented, and how:** One Integrations screen manages Canvas, Google Docs, WakaTime and Calendar connections, their settings, and the evidence they produce (with undo and an attach suggestion). A separate amendment document lists the spec sections to change. Evidence labels and sample data on other screens were updated, and an "integrations" tab was added.
- **Purpose:** Integrations only watch and record activity. They are not screens of the app, and status stays editable only inside Phrenia.
- **Evidence:** [Spec Amendment v1.1](https://claude.ai/artifact/NcMdmrfgG3Xtm3fJfsDeZN) and [mockup canvas (Integrations board)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Members and permissions screen

- **Task:** Mock team management.
- **Date:** 26 Nov 2026
- **What was done:** A members board and a "members" tab were added.
- **What was implemented, and how:** Invite by email with a role, a member list with role toggles and remove, pending invites, project access, transfer of ownership, plain-list descriptions of the owner, editor and viewer roles, and notes on merges and privacy between members.
- **Purpose:** Cover the spec's Owner, Editor and Viewer model for groups of three to five people.
- **Evidence:** [Phrenia mockup canvas (Members board)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-26 · Settings and data privacy screen

- **Task:** Mock settings and the privacy controls.
- **Date:** 26 Nov 2026
- **What was done:** A settings board and a "settings" tab were added. The Pomodoro running and break states were deliberately postponed until coding starts.
- **What was implemented, and how:** Sections for account, time and dates, Pomodoro lengths, notifications and project options, plus a data and privacy section: what AI can see, what is kept, what each connection holds, export and delete. Download and delete rows, and the notification options, are additions beyond the spec.
- **Purpose:** Let users decide what leaves Phrenia, as the spec's privacy principles require.
- **Evidence:** [Phrenia mockup canvas (Settings board)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-27 · Development specification v1.0

- **Task:** Turn the spec and mockups into a development specification, including the technology stack.
- **Date:** 27 Nov 2026
- **What was done:** A development spec was written and current limits of the proposed services were checked.
- **What was implemented, and how:** It covers scope, a stack (React, TypeScript, Vite, Hono, PostgreSQL with Drizzle, pg-boss, a pure planning-engine package), a repository layout, a versioned data model (commits as maps to shared immutable plan versions), merge rules, an API outline, the 12 screens, integrations, the AI service, security, testing, a build order and open decisions. Findings: Gemini's free tier uses content to improve Google products and its terms reportedly require users to be 18 or older; Render's free service sleeps after 15 minutes; Fly.io has no free tier for new organizations; Neon Free scales to zero; Google Picker with the `drive.file` scope avoids restricted Drive scopes.
- **Purpose:** Give a buildable plan that fits free hosting and the spec's privacy promises, and flag the decisions still open.
- **Evidence:** [Phrenia Development Specification v1.0](https://claude.ai/artifact/5zUy5TjGCcXPPDSZngLENd)

### 2026-11-27 · Development journal created

- **Task:** Start this journal.
- **Date:** 27 Nov 2026
- **What was done:** This document was created and the earlier work was written up as entries.
- **What was implemented, and how:** A single document with one entry per update. A new entry is appended at the bottom each time Phrenia is updated.
- **Purpose:** Keep a dated, linkable history of what changed, how and why.
- **Evidence:** This document, and the links in the entries above.

### 2026-11-27 · Development decisions: capacity, auth, AI provider, sprints

- **Task:** Settle the open decisions in the development specification.
- **Date:** 27 Nov 2026
- **What was done:** The team answered the open questions, and the development spec was updated to match. Two research checks were made: the terms of NVIDIA's free API, and Better Auth's fit with the stack.
- **What was implemented, and how:** The spec now records a team of five sharing about one hour a day, with a rough size estimate (the cut-line product is about 200 person-hours, 8 to 9 weeks at 25 person-hours a week, or about 40 weeks at 5) and a suggested split of ownership. Better Auth was chosen for sign-in. AI goes through an OpenAI-compatible adapter plus a Gemini adapter: NVIDIA's free API for development with synthetic data only, and Google's paid tier with a monthly budget cap for the pilot, because both free tiers are trial-grade. Sprint membership is project-level and a branch cannot change it implicitly; moves are explicit and affect every branch. The under-18 policy was dropped. The decisions section was rewritten as decided and still open.
- **Purpose:** Remove blockers before coding starts and keep the plan realistic for the available hours and the privacy promises.
- **Evidence:** [Phrenia Development Specification v1.0](https://claude.ai/artifact/5zUy5TjGCcXPPDSZngLENd), sections 2, 4, 9, 10, 13 and 14.

### 2026-11-27 · AI provider plan changed to free tiers only

- **Task:** Revise the AI provider plan after learning there is no AI budget.
- **Date:** 27 Nov 2026
- **What was done:** The paid-tier plan from the previous entry was dropped, and the AI section and the decisions list of the development spec were rewritten.
- **What was implemented, and how:** The spec now plans for free tiers only: Google's free Gemini tier for the pilot and NVIDIA's free API for development with synthetic data, because NVIDIA's trial terms fit a deployed app poorly. The spec's privacy promise is kept through explicit opt-in: AI is off by default, turning it on discloses the provider and that the free tier may use prompts to improve its products, and only task titles, deadlines and estimates are sent unless the user allows more. It also plans per-user daily caps, caching, retry on 429, and a clear message when quota runs out. The budget-cap question was removed from the open list.
- **Purpose:** Keep AI at zero cost without breaking the promise that user data is not used for training without clear consent.
- **Evidence:** [Phrenia Development Specification v1.0](https://claude.ai/artifact/5zUy5TjGCcXPPDSZngLENd), sections 9 and 14.

### 2026-11-27 · AI opt-in added to the Settings and AI planner mockups

- **Task:** Make the mockups match the free-tier AI decision.
- **Date:** 27 Nov 2026
- **What was done:** The Settings and AI planner boards were updated.
- **What was implemented, and how:** Settings gained an AI suggestions block: a switch that is off by default, a plain statement of who processes the data (Google Gemini API free tier, which may use what it receives to improve its products), and a daily limit of 20. The per-field "what AI can see" toggles are now disabled until AI is turned on. The planner's side panel now names the provider, drops the old claim that data is never used to train models (Phrenia itself does not, but the free provider may), and shows suggestions left today.
- **Purpose:** Keep the privacy promise honest while using free providers: nothing leaves the app until the user opts in knowing who receives it.
- **Evidence:** [Phrenia mockup canvas (Settings and AI planner boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL)

### 2026-11-27 · Working model and build steps

- **Task:** Rewrite the build order for the real way of working: Claude builds, the user is QA.
- **Date:** 27 Nov 2026
- **What was done:** Section 13 of the development spec was replaced, and the decisions list was updated. The earlier capacity estimates and the five-person ownership split were removed.
- **What was implemented, and how:** The spec now describes how each step is delivered (code and tests run in Claude's sandbox, a zip with a changelog and QA checklist, QA runs it on Windows in Firefox, fixes, then a journal entry), what the QA machine needs, and ten steps from a spike to a pilot, each with its QA check. It states what Claude cannot do (push to GitHub, create accounts or keys, deploy), that the sandbox resets between sessions, and that Claude will first try an in-process Postgres (PGlite) to avoid a database install, to be confirmed in step 0. The cut line is steps 0 to 5 plus the Canvas import.
- **Purpose:** Give a plan that matches who does the work and what each side can actually do.
- **Evidence:** [Phrenia Development Specification v1.0](https://claude.ai/artifact/5zUy5TjGCcXPPDSZngLENd), sections 13 and 14.

### 2026-11-27 · Step 0: project scaffold, local-model plan and prototype engine

- **Task:** Decide whether a local model should replace cloud AI, and scaffold the project folder (build step 0).
- **Date:** 27 Nov 2026
- **What was done:** Research on local models, then a first working repository. The AI section of the development spec was rewritten around a local model first. The result was handed over as a zip with a README, an architecture note and a QA checklist for step 0.
- **What was implemented, and how:** A pnpm monorepo with a React and Vite web shell (nine navigation tabs from the mockup, design tokens, skip link, visible focus), a Hono API (health check and an AI providers route), an in-process Postgres (PGlite) with Drizzle, and a Better Auth construction test with Google sign-in configured. Packages: `shared` (Zod schemas, AI permissions that are all off by default), `planning-engine` (a first-cut diff, three-way merge, conflict resolution and scheduling warnings, with tests such as merge(base, A, base) = A), and `ai-core` (provider interface, a permission gate that never copies emails or document text, an OpenAI-compatible provider, an Ollama provider, local model management through Ollama's API, and Gemma 4 and Qwen 3.5 presets). In the sandbox, typecheck, 37 tests and the build passed, a clean install from the zip passed, and the API answered on its health route. The prompt and permission code is shared so the browser can call a local model while the server still checks permissions and records results. Nothing has yet run on the QA machine: local-model access from Firefox and the model tags are still unverified.
- **Purpose:** Test the riskiest assumptions early (toolchain, in-process database, auth library, merge logic) and make a zero-cost, private AI path possible.
- **Evidence:** The zip `phrenia-step0-scaffold.zip` (with `docs/QA-STEP-0.md`), and [Phrenia Development Specification v1.0](https://claude.ai/artifact/5zUy5TjGCcXPPDSZngLENd), section 9.

### 2026-11-28 · Step 1: foundation (accounts, projects, navigation shell)

- **Task:** Build step 1 of the development spec after step 0 passed QA on Windows and Firefox.
- **Date:** 28 Nov 2026
- **What was done:** Accounts, projects and a working shell were added to the scaffold and handed over as a zip with a QA checklist (`docs/QA-STEP-1.md`). The step 0 spike decisions were settled.
- **What was implemented, and how:** Email and password accounts and sessions through Better Auth (Google sign-in turns on when its keys are set, with a setup guide). A database schema with migrations that run at every start and are safe to run twice, using an in-process Postgres in development and real Postgres when `DATABASE_URL` is set. Workspaces, workspace members and projects as our own tables (the Better Auth organization plugin was not used, because project access and the owner, editor and viewer rules are specific to Phrenia). One central permission function. Projects API with creation, listing, and updates that require the version being changed: a stale write gets a conflict answer with the current copy. Projects are archived, never deleted. People outside a project get a not-found answer, and writes need a trusted origin. The web app gained sign-in and sign-up screens, a first-project screen, a project picker, project settings with rename and archive, and the nine-tab navigation with keyboard order, skip link and visible focus. Checks in the sandbox: typecheck, 60 automated tests and the build passed, including a clean install from the zip. A real browser run (Chromium; Firefox is not in the sandbox) passed sign-up, validation messages, reload, all nine tabs, keyboard order, focus outline, a two-window conflict, sign-out and an accessibility scan with no violations on the sign-in, welcome and settings screens. Not yet verified: Firefox on Windows, Google sign-in, and the local-model checks from step 0.
- **Purpose:** A safe base for everything that follows: who someone is, what they may see and change, and how simultaneous edits are handled.
- **Evidence:** The zip `phrenia-step1-foundation.zip` (with `docs/QA-STEP-1.md`, `docs/ARCHITECTURE.md` and `docs/GOOGLE-SIGNIN.md`).

### 2026-11-28 · Step 1 QA finding: stale file after extracting over an older folder

- **Task:** Fix the first QA failure on step 1.
- **Date:** 28 Nov 2026
- **What was done:** QA reported that `pnpm typecheck` failed in the API package after install. The cause was found and reproduced in the sandbox: the step 1 zip had been extracted over the step 0 folder, so `apps/api/src/auth.test.ts`, which step 1 removed, was still there and imported a function that no longer exists. The code itself was fine: after deleting that one file the sandbox copy passed typecheck and all 60 tests.
- **What was implemented, and how:** No code change. The QA checklist now says to extract each zip into a new, empty folder and explains why, and the README has an "Updating from a new zip" section that also says how to keep the development accounts (copy the old `apps/api/.pglite` folder). The step 1 zip was rebuilt with these changes.
- **Purpose:** Prevent a packaging mistake from looking like a code failure in later steps.
- **Evidence:** The rebuilt zip `phrenia-step1-foundation.zip` (`docs/QA-STEP-1.md`, item 1, and the README).

### 2026-11-28 · Mockup additions and the app restyled to match the mockup

- **Task:** Bring the step 1 app in line with the mockup after QA noted it looked different and that adding projects was not in the mockup.
- **Date:** 28 Nov 2026
- **What was done:** The mockup was extended first, then the app was changed to follow it. The Google Cloud console could not be used (no payment method), so Google sign-in stays built but switched off until keys exist.
- **What was implemented, and how:** Mockup: two new boards (Sign in, with Google first and email below, and a First project screen with a one-line quick-add like the homework app), and the Settings board gained a sign-out row and a projects section with a new-project line. App: the real cause of the different look was that JetBrains Mono was never loaded, so Windows fell back to another font; it is now bundled with the app. Buttons are light grey like the mockup (dark only for a selected choice, not for submit buttons). The sign-in screen is the mockup's card with the Google button always visible, disabled with a visible explanation when the server has no Google keys. Creating a project is a single quick-add line. Settings follows the mockup: index on the left and boxes with rows for account, projects (switch and add) and this project (rename, archive). Sign out moved from the navigation to the account box, and the top bar shows the project name as in the mockup. The non-working "?" help button was left out. In the sandbox browser the sign-in, first project and settings screens passed an accessibility scan, the bundled font loaded, and the keyboard order, tabs and project flows passed.
- **Purpose:** Make the real app and the design agree, so the mockup stays the source of truth.
- **Evidence:** [Phrenia mockup canvas (Sign in, First project and Settings boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL) and the zip `phrenia-step2-engine.zip`.

### 2026-11-28 · Step 2: planning engine

- **Task:** Build step 2 of the development spec: diff, three-way merge, conflicts and scheduling warnings, with property tests.
- **Date:** 28 Nov 2026
- **What was done:** The step 0 prototype of the engine was rebuilt as separate modules, tested much harder, and given a way to run merges by hand. Step 1 QA had passed on the user's machine.
- **What was implemented, and how:** `planning-engine` (still plain TypeScript with no database, network or clock) now has: a three-way merge that reports exactly which incoming changes went in and which need a decision; dependencies merged as sets (additions and removals from both sides are kept, and an empty set equals a missing one); resolutions that refuse to apply while any conflict has no choice; a commit-history helper that finds the newest commit two branches share, flags two equally good bases and handles unrelated histories; and scheduling warnings for overlap, past the deadline, starting before a dependency, clashing with calendar busy time and outside a sprint, with date-only values treated as whole days. 46 tests, including random-input properties (400 cases each): merging with itself changes nothing, fast-forward, conflicts do not depend on which side is ours, determinism, different tasks never conflict, and for random commit histories the base is always shared by both. These property tests found a real flaw (an empty dependency list and a missing one were treated as different), which was fixed. A command, `pnpm scenario <name>`, runs a merge on a scenario file; the exam-week scenario reproduces the mockup's Compare and merge board (3 tasks combine automatically, 2 decisions, an overlap warning). A new document, `docs/ENGINE.md`, lists the rules and every test scenario, and `docs/QA-STEP-2.md` is the QA checklist. In the sandbox all 92 tests, the typecheck and the build passed, including from a clean unzip.
- **Purpose:** The merge is Phrenia's riskiest and most distinctive part, so it is proven in isolation before any screen depends on it.
- **Evidence:** The zip `phrenia-step2-engine.zip` (`docs/ENGINE.md`, `docs/QA-STEP-2.md`, and `packages/planning-engine`).

### 2026-11-30 · Step 3 started; coding handed to GitHub Copilot; timeline mockup completed

- **Task:** Begin step 3 (planning API and timeline), then change the way of working: the coding moves to GitHub Copilot, Claude keeps the mockup, spec and journal and helps with QA, and the product owner stays QA lead. Step 2 passed QA.
- **Date:** 30 Nov 2026
- **What was done:** Part of the step 3 server side was written before the handover, the timeline screens that step 3 needs were designed, and a handover pack was written so Copilot can continue without guessing. The project was sent as a zip with its current state (typecheck, 92 tests and the build pass, and the step 3 code is not yet tested or connected).
- **What was implemented, and how:** Server draft (compiles, not yet run or tested): shared request and response schemas; database tables and a migration for tasks, plan versions, commits and branches (commits store a map from task to an immutable plan version, like git trees); a planning module with the main branch, plan reading, one-commit-per-request changes inside a transaction with a compare-and-swap on the branch head, and history; new permission actions. Mockup: two new boards, Timeline: branch and edit (new-branch form, task editor, history) and Timeline states (empty, no dates, refused save because the branch moved, viewer role, loading and server error). Handover pack inside the zip: `.github/copilot-instructions.md` (Copilot's role and rules), `.github/pull_request_template.md` (the report), `docs/WORKFLOW.md` (who does what, sources of truth and what wins, branches and pull requests, definition of done, who tests what, escalation), `docs/MOCKUP-MAP.md` (every board mapped to a build step and route), `docs/STEP-3-CONTINUE.md` (what is done and not done, decisions already made, route table, test list, quick-add syntax, layout rules, browser scenario, tasks T1 to T7, and where to continue), static copies of the mockup boards in `docs/mockup/`, and the original product spec. Rule recorded: a screen or state that is not in the mockup is not built until it is drawn. Because Copilot cannot open claude.ai links, the development spec has to be exported to `docs/spec/development-spec.md` by the product owner.
- **Purpose:** Let coding and design run in parallel with clear roles, and make each handover precise enough to continue without a conversation.
- **Evidence:** The zip `phrenia-step3-handover.zip` (see `docs/WORKFLOW.md` and `docs/STEP-3-CONTINUE.md`) and [Phrenia mockup canvas (Timeline: branch and edit, and Timeline states boards)](https://claude.ai/artifact/At9TV1hs8Fus8XakJU2REL).

### 2026-11-30 · Steps 3 and 4 built by GitHub Copilot and merged (pull request #2)

- **Task:** Build step 3 (planning API and timeline) and step 4 (merge API and compare screen) following the handover pack.
- **Date:** 30 Nov 2026 (commit at 19:24, merged at 19:28, UTC+7)
- **What was done:** One commit, "Add branchable planning and merge workflows" (68 files, about 6,300 lines added), was merged into `main` through pull request #2. It finished everything left in step 3, built step 4 in the same pass, and also committed the handover documents, the exported development spec and journal, and static copies of the mockup boards into the repository.
- **What was implemented, and how:** Server: routes for listing, creating (from any commit) and renaming branches, reading a branch's plan, committing changes with a head check that answers 412 when the branch moved, history and the task list; project creation now makes the main branch in the same transaction; a merge preview (compare) and a merge that uses the engine, creates one merge commit with two parents, marks the source branch merged and moves the target by compare-and-swap; new permission actions including merging; tests for the canonical hashing, permissions and database. Web: the Timeline screen (quick-add with the `#date ~time !priority` shorthand and its parser, branch lanes with grey, coloured and dashed bars, 2, 4 or 8 week range, new-branch form, task editor, history, and the empty, no-dates, refused-save and viewer states), the merge page reached from a compare button, data hooks, and pure helpers with tests (quick-add, layout, planned time). A Playwright end-to-end suite for Firefox, a QA checklist and report for each step, and an updated architecture note. Results reported: typecheck, build and 117 tests pass (engine 46, shared 6, ai-core 12, api 33, web 20).
- **Purpose:** Deliver the two core features of Phrenia, branching plans on a timeline and merging them with explicit decisions on conflicts, as steps 3 and 4 of the build order.
- **Evidence:** [Pull request #2](https://github.com/InfinityLavascape/phrenia/pull/2) and [commit fcdd618](https://github.com/InfinityLavascape/phrenia/commit/fcdd618).

### 2026-11-30 · Claude's review of steps 3 and 4: step 3 passes, step 4 needs fixes

- **Task:** Review the code on GitHub (`InfinityLavascape/phrenia`, now at step 4) against the spec and the mockup, and write down what to fix.
- **Date:** 30 Nov 2026
- **What was done:** The repository was cloned and installed from the lockfile; typecheck, the 117 tests and the build were run; the server and web code were read; extra probe tests were written against the API for edge cases; and a real browser pass (Chromium, with an accessibility scan) covered sign-up, the timeline, branches, edits, reload and the merge page. The Firefox end-to-end suite was not run because Firefox is not available in the review environment.
- **What was implemented, and how:** The result is a review document, `REVIEW-STEP-3-4.md`. Verdict: step 3 passes, including the acceptance check (edit a task on a branch, main is unchanged, reload keeps it), and the timeline closely matches the mockup. Confirmed good: migrations match the schema, no secrets committed, two simultaneous commits give one success and one 412 with no stray task, branch rename and duplicate-name rules, history and commit counts, other-project ids give 404, viewers can compare but not merge, merging twice only brings new changes, and no accessibility violations on the timeline or merge page. Bugs found in step 4: merging a branch into itself writes a junk merge commit (F1); custom conflict resolutions are stored without validation, so "banana" became a deadline (F2); the merge does not check the source branch's head, so changes made after the preview were merged unseen, which spec 12.3 forbids (F3). The merge screen does not follow the Merge board: no per-task mini timelines, one card per field with no old or new values, no commit graph, raw task ids and codes in warnings (F4). The reports overstate completion: the step 4 report has a placeholder test line and says no differences, and the checklist says the page matches the board (F5). Smaller issues (an unhandled error when a branch name is taken, a grey main lane, type shortcuts) and missing tests (history limit, simultaneous commits, version sharing, cross-project access, lazy main branch) are listed too (F6, F7). A decision is open for the product owner on how to fix the merge screen: build the board as drawn, or have Claude redraw a simpler board.
- **Purpose:** Catch real defects and gaps between the documents and the code before step 5 builds on top of them.
- **Evidence:** `REVIEW-STEP-3-4.md` (to be added to the repository's `docs/` folder) and [commit fcdd618](https://github.com/InfinityLavascape/phrenia/commit/fcdd618).

### 2026-11-30 · Steps 3 and 4 built by GitHub Copilot and merged (pull request #2)
- **Task:** Build step 3 (planning API and timeline) and step 4 (merge API and compare screen) following the handover pack.
- **Date:** 30 Nov 2026 (commit at 19:24, merged at 19:28, UTC+7)
- **What was done:** One commit, "Add branchable planning and merge workflows" (68 files, about 6,300 lines added), was merged into `main` through pull request #2. It finished everything left in step 3, built step 4 in the same pass, and also committed the handover documents, the exported development spec and journal, and static copies of the mockup boards into the repository.
- **What was implemented, and how:** Server: routes for listing, creating (from any commit) and renaming branches, reading a branch's plan, committing changes with a head check that answers 412 when the branch moved, history and the task list; project creation now makes the main branch in the same transaction; a merge preview (compare) and a merge that uses the engine, creates one merge commit with two parents, marks the source branch merged and moves the target by compare-and-swap; new permission actions including merging; tests for the canonical hashing, permissions and database. Web: the Timeline screen (quick-add with the `#date ~time !priority` shorthand and its parser, branch lanes with grey, coloured and dashed bars, 2, 4 or 8 week range, new-branch form, task editor, history, and the empty, no-dates, refused-save and viewer states), the merge page reached from a compare button, data hooks, and pure helpers with tests (quick-add, layout, planned time). A Playwright end-to-end suite for Firefox, a QA checklist and report for each step, and an updated architecture note. Results reported: typecheck, build and 117 tests pass (engine 46, shared 6, ai-core 12, api 33, web 20).\\n- **Purpose:** Deliver the two core features of Phrenia, branching plans on a timeline and merging them with explicit decisions on conflicts, as steps 3 and 4 of the build order.
- **Evidence:** [Pull request #2](https://github.com/InfinityLavascape/phrenia/pull/2) and [commit fcdd618](https://github.com/InfinityLavascape/phrenia/commit/fcdd618).

### 2026-11-30 · Claude's review of steps 3 and 4: step 3 passes, step 4 needs fixes
- **Task:** Review the code on GitHub (`InfinityLavascape/phrenia`, now at step 4) against the spec and the mockup, and write down what to fix.
- **Date:** 30 Nov 2026
- **What was done:** The repository was cloned and installed from the lockfile; typecheck, the 117 tests and the build were run; the server and web code were read; extra probe tests were written against the API for edge cases; and a real browser pass (Chromium, with an accessibility scan) covered sign-up, the timeline, branches, edits, reload and the merge page. The Firefox end-to-end suite was not run because Firefox is not available in the review environment.
- **What was implemented, and how:** The result is a review document, `REVIEW-STEP-3-4.md`. Verdict: step 3 passes, including the acceptance check (edit a task on a branch, main is unchanged, reload keeps it), and the timeline closely matches the mockup. Confirmed good: migrations match the schema, no secrets committed, two simultaneous commits give one success and one 412 with no stray task, branch rename and duplicate-name rules, history and commit counts, other-project ids give 404, viewers can compare but not merge, merging twice only brings new changes, and no accessibility violations on the timeline or merge page. Bugs found in step 4: merging a branch into itself writes a junk merge commit (F1); custom conflict resolutions are stored without validation, so "banana" became a deadline (F2); the merge does not check the source branch's head, so changes made after the preview were merged unseen, which spec 12.3 forbids (F3). The merge screen does not follow the Merge board: no per-task mini timelines, one card per field with no old or new values, no commit graph, raw task ids and codes in warnings (F4). The reports overstate completion: the step 4 report has a placeholder test line and says no differences, and the checklist says the page matches the board (F5). Smaller issues (an unhandled error when a branch name is taken, a grey main lane, type shortcuts) and missing tests (history limit, simultaneous commits, version sharing, cross-project access, lazy main branch) are listed too (F6, F7). A decision is open for the product owner on how to fix the merge screen: build the board as drawn, or have Claude redraw a simpler board.
- **Purpose:** Catch real defects and gaps between the documents and the code before step 5 builds on top of them.
- **Evidence:** `REVIEW-STEP-3-4.md` (to be added to the repository's `docs/` folder) and [commit fcdd618](https://github.com/InfinityLavascape/phrenia/commit/fcdd618).
