# Phrenia — Development Specification

**Version:** 1.0 draft · **Date:** 26 Nov 2026\
**Built from:** Product & System Specification v1.0, Spec Amendment v1.1 (integrations are monitoring only), and the 12-screen UI mockup.\
**Purpose:** what to build, in which order and with which stack, precisely enough to start coding.

## 1. Scope on one page

- **Planning:** a branchable timeline (branch, commit, three-way merge) and scheduling-conflict warnings.
- **Execution:** tasks, subtasks, Kanban, Pomodoro and evidence. Execution data lives at project level and never depends on a branch.
- **Integrations (monitoring only):** Canvas (import), Google Docs (activity of chosen documents), WakaTime (coding time), Google Calendar (busy times, optional). One Integrations screen manages all of them.
- **AI (suggests only):** estimate, prioritize, explain a conflict, draft a branch. It never changes main.
- **Collaboration:** owner, editor and viewer roles for 3 to 5 people.
- **Out of scope:** native apps, payments, real-time co-editing, two-way sync, Git commit evidence, add-ons or extensions for other tools.

## 2. Recommended stack

**Decision drivers:** a desktop web app; a team of five sharing about one hour a day; free hosting for the pilot; a modern TypeScript and React stack; a relational model with history; strict privacy promises.

**Frontend**

- React + TypeScript + Vite as a single-page app. The app sits behind login, so SEO and server rendering are not needed. React Router for routes.
- TanStack Query for server state (caching, polling, optimistic updates). Keep local state small (useReducer or Zustand).
- Tailwind CSS with the mockup's design tokens as CSS variables (monospace font, palette, 12px minimum text).
- React Aria Components for dialogs, menus, radio groups and focus handling, so accessibility is built in rather than hand-written.
- Timeline and commit graph: custom SVG/DOM plus d3-scale for the time axis. dnd-kit for dragging, always paired with a menu or keyboard alternative. Burndown: small custom SVG.

**Backend**

- Node.js + TypeScript with Hono. Zod schemas live in a shared package, and Hono's typed client gives end-to-end types without code generation.
- PostgreSQL through Drizzle ORM (SQL-first, readable migrations).
- Auth: Better Auth, decided. It has an official Hono example, a Drizzle and Postgres adapter, Google sign-in and built-in rate limiting. Decided in step 1: Better Auth handles accounts, sessions and Google sign-in only. Workspaces, members and projects are our own tables, because project access and the owner, editor and viewer rules are specific to Phrenia.
- Background jobs: pg-boss (a queue stored in Postgres, no Redis). Workers run inside the API process at first.
- Realtime: polling with ETags first. Server-Sent Events later only if polling proves too slow.
- Style: a modular monolith with modules identity, workspace, planning, execution, integrations, ai and audit.

**Planning engine as a pure package**

- `packages/planning-engine` has no database, no HTTP and no clock. Input and output are plain JSON.
- The server uses it as the authority. The browser uses the same code for merge preview and scheduling checks.
- Written in TypeScript first. Because it is pure and JSON in, JSON out, it can later be rewritten in Rust and compiled to WebAssembly without changing any caller. Treat that as an optional later step, not an MVP task.

**Tooling:** pnpm workspaces, Vitest, Playwright with axe for end-to-end and accessibility checks, ESLint with jsx-a11y, GitHub Actions for CI.

**Free hosting for the pilot** (checked Nov 2026; limits change, so recheck before committing)

- Web: any static host (Cloudflare Pages, Netlify, Vercel).
- API: Render free web service. It spins down after 15 minutes idle and takes about a minute to wake, has no persistent disk, and gives 750 free instance hours a month. Fly.io no longer has a free tier for new organizations.
- Database: Neon Free. Compute scales to zero after 5 minutes and cannot be turned off. Its FAQ (updated 3 Nov 2026) lists 100 CU-hours a month and 1 GB storage per project; some older pages show 0.5 GB, so confirm the current numbers.
- **Consequences to design for:** the first request after idle can wait a minute for the API plus a database wake. Use skeleton screens and retry with backoff on first load. A sleeping server runs nothing, so scheduled syncs must be triggered by an external cron (for example GitHub Actions) calling a protected endpoint. Do not keep the database awake all day, because that burns the free compute hours.
- Move to a small paid host or managed tier when real users arrive.

**Alternatives considered**

- Python + FastAPI: a familiar language, but it loses the shared types and the shared engine in the browser.
- Rust (Axum) backend: a great fit for the engine, but it slows the first milestone and doubles the tooling. Revisit later.
- Next.js full-stack: workable, but this is a logged-in app, and Vite keeps frontend, backend and engine cleanly separated.
- Supabase or Firebase: quick to start, but merge and commit logic needs server-side transactions you fully control.

## 3. Repository layout

```
phrenia/
  apps/web/                 React SPA
  apps/api/                 Hono server and workers
  packages/shared/          Zod schemas, types, constants (roles, statuses)
  packages/planning-engine/ pure TS: diff, merge, conflicts, scheduling rules
  packages/ui/              tokens and base components (optional at first)
```

## 4. Data model

**Rules:** ids are UUIDv7. Timestamps are timestamptz in UTC. Dates shown to users follow the user's timezone. A date-only deadline is stored as a date with `is_date_only = true`. Mutable rows carry a `version` integer for optimistic concurrency.

**Identity and access**

- `users`, `user_settings` (timezone, week start, pomodoro lengths, notification choices, `ai_permissions` jsonb).
- `workspaces` (owner), `workspace_members` (role: owner, editor, viewer), `invites` (email, role, status, expiry).
- `projects` (workspace, name, status active or archived, `use_sprints`, `use_story_points`), `project_access` (project, user).

**Planning (versioned, like git trees)**

- `tasks`: identity only. id, project, title, description, source (manual or canvas), created\_by. Title and description edits are not versioned.
- `task_plan_versions`: immutable. `fields` jsonb holds deadline, `is_date_only`, window start and end, planned minutes, estimate, story points, priority, `priority_locked`, assignee, depends\_on, `in_plan`, and the subtask structure (id, title, estimate, assignee). A `content_hash` with a unique (task, hash) lets identical versions be shared.
- `commits`: immutable. `parent_ids` (one parent, or two for a merge), author, message, and `plan` = a small map of task id to plan version id, plus a `changes` summary for the UI.
- `branches`: name, description, creator, `base_commit_id`, `head_commit_id`, status (active, merged, abandoned), merged commit. Main is the default branch. The head moves by compare-and-swap inside a transaction.
- Why this shape: a commit stores only a map to shared immutable versions, so storage stays small (important on a 1 GB database) and a diff compares two maps.

**Execution (never versioned)**

- `execution_state` (task, status: backlog, planned, in\_progress, review, done), `subtasks` and `subtask_state` (done\_at).
- `pomodoro_sessions` (user, task, optional subtask, planned seconds, started\_at, ended\_at, paused seconds, status running, completed, interrupted or cancelled, note). A partial unique index allows one running session per user.
- `evidence` (project, task, kind: pomodoro, subtask\_done, note, document\_activity, coding\_time; source: phrenia, integration, manual; actor, occurred\_at, body jsonb, external\_ref, `undone_at`).

**Agile:** `sprints`, `sprint_tasks` (added\_at, removed\_at, points at the time, so burndown shows scope changes), `user_stories` and links.

**Sprint rule:** sprint membership and dates are project-level. A branch cannot change which sprint a task belongs to, not even implicitly. Moving a task between sprints is an explicit action in Backlog or Sprints, applies to every branch, and is recorded in the audit log and in the sprint scope history. The planning engine only warns when a branch schedules a task outside its sprint's dates.

**Integrations:** `integrations` (owner, provider, status, scopes, encrypted token, key id, last sync, settings), `external_objects` (unique on integration and external id, content hash, status active or missing), `sync_runs` (counts, cursor, error), `integration_mappings` (WakaTime project to task, document to task).

**AI and audit:** `ai_suggestions` (kind, requester, decision open, accepted, modified or rejected, data scopes used, output, whether full input is stored), `audit_log` (actor, action, target, before, after).

## 5. Planning engine

**Pure functions**

- `diffPlans(a, b)`: field changes per task.
- `threeWayMerge(base, ours, theirs)` returns the merged plan and a list of conflicts.
- `applyResolutions(merge, choices)`.
- `findSchedulingConflicts(plan, busyIntervals, members)`.

**Merge rules**

- Go through every task id in base, ours and theirs.
- Only one side changed: take that side. Both made the same change: take it.
- Both changed different fields: combine field by field.
- Both changed the same field to different values: a field conflict.
- One side removed the task from the plan and the other edited it: an edit-versus-delete conflict.
- Decided in step 2: dependencies merge as sets (additions and removals from both sides are kept, and an empty set equals a missing one); the subtask list stays one field for now.
- A merge always creates a merge commit with parents \[target head, source head\], even when it could fast-forward, because the spec records who merged.
- Nothing is written until every conflict is resolved. The write is one transaction. If the target head moved meanwhile, recompute the merge.

**Scheduling conflicts** (warnings, never automatic fixes)

- Overlapping windows for the same assignee, unless a task is marked as parallel.
- A task scheduled before the task it depends on finishes.
- A window that ends after its deadline.
- A window that overlaps a Google Calendar busy interval.

**Invariants to test**

- Commits are immutable and task ids are stable across branches.
- Viewing an old commit or merging never changes execution state or evidence.
- Removing a task from a plan is not deleting the task.
- Merging a branch with itself changes nothing, and merge(base, A, base) equals A.

**Required cases:** same field on both sides, different fields, delete versus edit, tasks added on both branches, two merges racing, merging twice, branching from an old commit.

## 6. API

REST under `/api/v1`, JSON, session cookie authentication.

**Cross-cutting rules**

- Every route checks workspace membership, project access and role. An id in a URL is never trusted by itself.
- `Idempotency-Key` on creating tasks from Canvas, starting or finishing a Pomodoro, and merging.
- Updates use `ETag` with `If-Match`. A stale write returns 412 with the current data, so the client can reload or resolve.
- History, evidence and activity use cursor pagination. Errors use problem+json.

**Groups**

- Auth, me and settings. Workspaces, members, invites. Projects and project settings.
- Tasks, subtasks, status changes, dependencies.
- Plan: list branches, create a branch from a commit, read a branch's plan, post a commit (changeset), list commits, `compare?source&target` (diff plus conflicts), `merge` (with resolutions).
- Sprints, stories, burndown.
- Pomodoro: start, pause, resume, finish, cancel, and read the current session.
- Evidence: list, add a note, undo an integration entry.
- Integrations: list, start OAuth, callback, disconnect, change settings, sync now, mappings.
- AI: estimate, prioritize, explain conflict, draft branch, and record a decision on a suggestion.
- Activity feed and read state. Data export.

## 7. Screens (the 12 mockup boards)

1. **Timeline** `/p/:id/timeline`: branch lanes on one date axis (cap the visible lanes), today marker, bars for windows, diamonds for deadlines, quick-add (`@assignee #date ~estimate !priority`), ask-ai button. Moving a bar is a commit. Keyboard and menu alternatives for every drag.
2. **Kanban**: columns by execution status. Filters for branch, sprint and assignee. Tasks outside the viewed plan show as ghosts. A status change is an execution update, never a commit. Shortcuts j, k, m, p.
3. **Backlog**: tasks not in the plan, planned into a sprint or the timeline, with a Canvas change notice.
4. **Compare and merge**: engine diff drawn as mini timelines per task, a vertical commit graph, labeled radio groups for conflicts, merge disabled until resolved, scheduling warnings after.
5. **Sprints**: schedule strip, history, retrospective, burndown in points or task count, with scope changes shown.
6. **Pomodoro**: a full-screen timer, click anywhere or press space to start, a dot carousel for work and break phases. The server owns the start time, so a closed app recovers. One running timer per user.
7. **Activity**: an inbox list with unread state per user, labels, and sources.
8. **Task detail**: subtasks, evidence, plan history, and deadline, window and duration shown as three separate values. Priority can be locked.
9. **AI planner**: a chat with structured cards (draft branch, estimate), accept, modify and reject, data-access toggles, and a suggestion log.
10. **Integrations**: one screen for connections, their settings and the evidence they produce (see section 8).
11. **Members**: roles, invites, project access, transfer of ownership.
12. **Settings**: account, time and dates, Pomodoro lengths, notifications, project options, and data and privacy.

**Every screen:** the shared nav, visible focus, 12px minimum text, 24px minimum targets, and a clear statement of which branch scope is being shown.

## 8. Integrations

**Common:** one adapter interface (connect, refresh, disconnect, sync from a cursor, map objects). Tokens are encrypted with AES-256-GCM using a key from the environment, with a key id for rotation, and are never logged. Syncs run as pg-boss jobs with exponential backoff on 429 and 5xx. Objects are upserted by (integration, external id), so a repeated sync never duplicates. Every run is recorded. One failing adapter must not affect the others.

**Canvas**

- OAuth 2.0 through a Developer Key; a personal token only for the pilot, if the school allows it.
- Courses, assignments and quizzes with link-header pagination. Store the external id and a content hash.
- If Canvas changes something the user edited, apply the user's rule (ask, keep mine, use Canvas). If an assignment disappears, mark the task as missing upstream and keep it.
- Read-only. Grades and weights are stored only with permission.
- **Milestone 0 must prove access on at least one real Canvas instance**, because it depends on the school's settings.

**Google Docs (monitoring)**

- Use Google Picker with the `drive.file` scope. It is non-sensitive and gives access only to the files the user picks.
- Read the last modified time and revision count, never the content. Aggregate into one document-activity evidence entry per document per day.
- While the consent screen is in testing mode there is a 100-user cap. Broader Drive scopes bring verification and possibly a security assessment, so avoid them.

**WakaTime**

- OAuth 2.0 with the `read_summaries` scope only. Do not request raw heartbeats.
- Read daily summaries per project, a few times a day. The documented default limit (under 10 requests per second averaged over 5 minutes) is not a concern at this scale. Confirm scopes and limits on WakaTime's own developer page.
- Map a WakaTime project to a task. Unmapped time becomes a suggestion to attach, never an automatic guess.

**Google Calendar (optional):** FreeBusy, read-only.

**Evidence from integrations** is always labeled with its source, can be undone, and never changes status or progress.

## 9. AI service

- A provider interface: `generate(promptId, input, schema)` returns validated JSON. The provider stays swappable.
- Pipeline: check the user's AI permissions, build the smallest possible input (no names or emails, no unpermitted fields), call the model, validate with Zod, save an `ai_suggestions` row, return the suggestion. The AI never writes a plan.
- **Draft branch:** the AI returns a changeset proposal kept in the suggestion. Only Accept creates a real branch and commit, authored by the user.
- **Estimate:** minutes with a range, steps, assumptions and confidence. It says plainly when there is no history.
- **Conflict explanation:** the engine finds the conflict. The model only words it.
- **Priority:** respects locked priorities.
- Per-user daily limits. Every core screen must work when AI is down.

**AI provider decision**

- There is no AI budget, so AI runs on free options only: a local model on the user's own computer first, then free cloud tiers with opt-in. The order is local if detected, then a free cloud tier if the user opted in, then off.
- **Local model (preferred when available):** Ollama runs Gemma 4 (tags gemma4:e2b, gemma4:e4b, gemma4:26b) or Qwen 3.5 (for example qwen3.5:0.8b and qwen3.5:4b). Data never leaves the user's computer, and there are no quotas and no provider terms. The costs: the user must install Ollama and have enough memory; small models write weaker plans and JSON, so output is always validated and retried once; and the browser must be allowed to reach Ollama (one-time OLLAMA\_ORIGINS setting on Windows). Whether this works in Firefox is checked in step 0 QA. Confirm every model tag with an actual download, because Ollama's library changes quickly.
- **Setup and model management:** Ollama is the installer and model manager. Phrenia adds a setup panel instead of its own installer: detect Ollama, show the one-time command, pick Light, Standard or Strong (or type any model tag), download with progress, list and remove. LM Studio and similar tools work through the OpenAI-compatible provider.
- **Where it runs:** the server checks permissions and builds the smallest allowed input, the browser calls the local model, and the server records the result and the user's decision. The prompt, permission gate and validation are shared code in the ai-core package.
- **Free cloud tiers (fallback):** Google's free Gemini tier is meant for testing and uses content to improve Google products. NVIDIA's free API runs under trial terms (prototyping and testing; production needs a paid license). Use Google's free tier for the pilot only with explicit opt-in, and NVIDIA's free API for development with synthetic data only.
- **Privacy through opt-in:** AI is off by default. Turning it on shows who processes the data and exactly which fields are sent; with a local model, nothing leaves the computer. Send the minimum: task titles, deadlines and estimates unless the user allows more.
- **Limits:** daily caps, caching of repeated requests, retry with backoff on 429, and a clear message when a quota runs out while the rest of the app keeps working.

## 10. Security and privacy

- httpOnly, SameSite cookies, CSRF protection, and OAuth state with PKCE.
- One central `can(user, action, resource)` policy. Every query is scoped by project membership. Write tests that try to read another project's data by changing ids.
- Secrets in the environment only. Rate limits on login and AI routes.
- Audit log for task edits, merges, role changes, and connecting or disconnecting a service.
- Data minimization as in section 8. AI data scopes follow the settings screen. Full AI inputs are off by default.
- Data export as a background job. Account deletion removes personal data and leaves shared project content attributed to a deleted user.
- Before the pilot, re-read the terms of the AI provider and of each connected service, because they change.

## 11. Rules carried over from the design

- Monospace UI, palette and spacing from tokens. Text at least 12px, targets at least 24px, a 2px focus outline.
- Never meaning by color alone, never faded text. Contrast at least 4.5 to 1.
- Every drag has a menu or keyboard alternative. Active nav uses `aria-current`. Radio groups have labels. Icon buttons have `aria-label`.
- AI output is visually distinct (dashed) and never styled as confirmed.

## 12. Testing

- **Engine:** unit and property tests, including the invariants in section 5.
- **API:** integration tests against a real Postgres, access tests, and concurrency tests (two merges, two edits).
- **Integrations:** recorded fixtures and contract tests for pagination, 429, token expiry and repeated sync.
- **End to end:** Playwright for the scenarios in spec section 16.8, plus an axe accessibility check on every screen.

## 13. Build order

**Working model:** GitHub Copilot is the builder: it writes the code, tests and documentation from this spec and the mockup. The QA owner runs every delivery against its checklist and reports pass or fail. Claude owns the mockup, this spec and the development journal, and reviews work against them on request. The full rules are in docs/WORKFLOW.md in the repository. The five-person team is the audience for the product, not a build constraint.

**How each step is delivered and checked:** Copilot works on a branch per step and opens a pull request whose report lists what was done, the real test results, any difference from this spec or the mockup, questions, and where to continue. The automated checks must be green. QA runs it on Windows in Firefox against the numbered checklist and reports pass or fail with notes or screenshots. Copilot fixes, QA rechecks, and Claude adds a journal entry. A step is done only when the automated tests pass, the QA checklist passes and the journal entry exists. Copilot cannot create accounts or API keys or deploy to Render, Neon or Cloudflare; those are for the QA owner. Claude cannot see the repository, so a review request needs a zip, or a diff plus the report. A screen or state that is not in the mockup is not built until Claude has drawn it.

**What the QA machine needs (Windows, Firefox):**

- Node.js (current LTS) and pnpm.
- Git, and a GitHub repository to keep the zips in.
- Firefox for manual checks, plus Chrome or Edge as a second browser for end-to-end runs.
- A local database: Claude will first try an in-process Postgres (PGlite) so nothing needs installing, to be confirmed in step 0. The fallback is Docker Desktop or a local Postgres.
- Accounts to create when asked: a Google Cloud project (OAuth client in testing mode), a free Google AI Studio key, a free NVIDIA build key, a WakaTime account, and Canvas access if the school allows it.
- Later, for deployment: free accounts on a static host, Render and Neon.

0. **Spike.** Claude scaffolds the repository, confirms the toolchain works (Hono, Drizzle with PGlite, Better Auth and its organization plugin) and prototypes the merge engine on JSON fixtures. QA creates the OAuth, AI, WakaTime and Canvas credentials it can and reports which are unavailable. Check: install and test commands run cleanly on Windows.
1. **Foundation.** Monorepo, tests in CI, Google sign-in, workspaces and projects, schema and migrations, design tokens, nav shell. Check: sign in, create a project, move through every tab in Firefox, and reach the nav with the keyboard alone.
2. **Planning engine.** Diff, three-way merge, conflicts and scheduling warnings, with property tests. Check: read the scenario list, run the test command, and verify three merge scenarios by hand.
3. **Planning API and timeline.** Tasks, plan versions, commits, branches, timeline lanes, quick-add. Check: make a branch, change a task on it, confirm main is unchanged, reload and confirm it persisted.
4. **Merge screen.** Compare, conflict choices, merge commit, commit graph. Check: same field on both sides, delete versus edit, and a clean merge; nothing applies until every conflict is resolved.
5. **Execution.** Kanban, task detail, subtasks, server-side Pomodoro, evidence, activity. Check: finish a task, open an old commit and confirm status and evidence are untouched; close the tab mid-session and confirm the timer recovers.
6. **Collaboration.** Members, invites, roles, optimistic concurrency, audit log. Check with two browser profiles: a viewer cannot edit, and two people editing one task get a clear conflict message.
7. **Integrations.** The single Integrations screen with Canvas first, then Google Docs and WakaTime. Check with real accounts: repeated syncs create no duplicates, revoking works, the reconnect state shows.
8. **Settings, privacy and AI.** The settings screen, opt-in AI with provider disclosure, estimate, priority, conflict explanation, draft branch, daily caps. Check: with AI off nothing is sent; accept, modify and reject all work; hitting the free limit shows a clear message.
9. **Agile, hardening and pilot.** Backlog to sprint, burndown, retrospective, an accessibility and end-to-end pass in Firefox, deployment on free hosts, and a pilot with real tasks. Check: the spec's final scenario list.

**Cut line if time is short:** steps 0 to 5 plus the Canvas import from step 7 make a usable product for one person; add step 6 for a team. AI, Agile and the Docs and WakaTime connectors come last, as the spec says.

## 14. Decisions

- **Decided:** GitHub Copilot builds, Claude owns the mockup, spec and journal, and the product owner is QA lead and tests every delivery; Better Auth for sign-in; sprint membership is project-level and a branch cannot change it implicitly; no under-18 policy; AI on free tiers only (no budget): Google's free Gemini tier for the pilot with explicit opt-in and AI off by default, NVIDIA's free API for development with synthetic data only.
- **Decided in step 2: dependencies merge as sets; the subtask list stays one field until a later step**.
- **Open:** hosting after the pilot.
- **Open:** Git commit evidence was dropped in the amendment; confirm it stays out.
