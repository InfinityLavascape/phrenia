# Step 3: planning API and timeline. State and how to continue

**Owner of this step: GitHub Copilot.** Read `docs/WORKFLOW.md` first. Update the status table below at the end of every session so the next person (or tool) knows where to start.

## Goal

Build the planning API (tasks, versioned plan fields, commits, branches) and the Timeline screen (branch lanes, quick-add, new branch, edit a task on a branch, history), exactly as the boards `Main.dc.html`, `TimelineEdit.dc.html` and `TimelineStates.dc.html` show.

**The check QA will run (acceptance):** make a branch, change a task on it, confirm main is unchanged, reload and confirm it persisted.

Out of scope for this step: merging (step 4), Kanban and task status (5), members (6), drag and drop, AI, the task lists and log under the lanes on the Timeline board, `@assignee` (needs members).

## Status

| Item | State |
|---|---|
| Shared schemas (`packages/shared/src/index.ts`, section "Step 3"): `PlanFieldsInput`, `ChangeOp`, `CommitInput`, `CreateBranch`, `UpdateBranch`, `BranchDto`, `TaskDto`, `PlanTaskDto`, `PlanDto`, `CommitDto` | written, compiles, covered by shared and API tests |
| Database tables `tasks`, `task_plan_versions`, `commits`, `branches` (`apps/api/src/db/schema.ts`) and migration `apps/api/drizzle/0001_*.sql` | written, generated, database test covers all four tables |
| `authz.ts`: actions `plan:read`, `plan:edit`, `branch:create`, `branch:update` | written and unit-tested |
| `http.ts` (`problem()` helper), `access.ts` (`loadProject`), `canonical.ts` (`canonicalJson`, `hashFields`) | written and covered |
| `planning.ts`: `ensureMainBranch`, `loadGraph`, `planOf`, `toBranchDto`, `getPlanDto`, `commitChanges`, `historyOf`, `toCommitDto`, `PlanError` | wired and covered by API tests |
| `app.ts` refactor and routes | complete: transactional project/main creation and planning routes |
| API tests | complete for core branch isolation, stale writes, clearing, validation and roles |
| Web: quick-add parser, timeline layout code, components, queries | complete for Step 3 scope |
| Firefox browser check, `docs/QA-STEP-3.md`, README and ARCHITECTURE updates, pull request report | complete; stale-save and deadline-overlap regressions are automated |

At handover: `pnpm typecheck`, `pnpm test`, `pnpm build`, and the Firefox Playwright Timeline scenario pass. The browser smoke pass confirmed project creation, quick-add, branch edit isolation, reload persistence and history.

## Design decisions already made (do not re-decide; ask if you disagree)

**Data model (like git trees).**
- `tasks` hold identity only (title, description, source). Title and description edits are not versioned.
- `task_plan_versions` are immutable rows of plan fields (`fields` jsonb), with a `content_hash` (sha256 of canonical JSON). The pair (task, hash) is unique, so identical field sets share one row.
- A `commit` is immutable and stores `plan`: a map of task id to plan-version id. A task is in a branch's plan if and only if its id is in the head commit's map. There is no `inPlan` field.
- `commits.changes` stores a summary (from the engine's `diffPlans`) for the history list.
- A `branch` points to a `base_commit_id` and a `head_commit_id`. The head moves only by compare-and-swap inside the transaction.
- Plan fields are sparse: only fields that are set are stored. `null` in a request clears a field. Empty arrays are treated as not set.
- Every project has a `main` branch whose first commit is empty, with the message "start". Create it when the project is created (in the same transaction). For projects created before step 3, `ensureMainBranch` creates it on first read.

**Commits.**
- One request can carry up to 50 changes and always makes exactly one commit. All or nothing.
- `baseCommitId` is required and must equal the branch's current head, otherwise 412 `problem+json` with `currentHeadCommitId`. Nothing is written, including tasks created in the same request.
- No net change gives 400 "Nothing changed". A window that ends before it starts gives 400.
- If `message` is omitted, the server writes one (for example `added "lit worksheet"`, `changed "geo exam thesis" (windowEnd)`, `3 changes`).

**API behaviour.**
- All routes check membership first. People outside the project get 404. A branch or task that does not belong to the project gets 404 as well.
- Roles: owner and editor can edit plans and create or rename branches; viewers can only read (403 on writes).
- Writes need a trusted `Origin` header (already enforced for all `/api/v1/*`).
- Errors are `application/problem+json` (`title`, `status`, `detail`, plus extra keys).
- Commit counts in `BranchDto` exclude the empty "start" commit. `headShort` is the last four characters of the id.
- History is newest first. History and plan reads load the project's commits into memory, which is fine for this size; add pagination later.

**Dates.** Plan dates are date-only strings (`YYYY-MM-DD`) or ISO date-times. The browser's local date is "today". Date-only values cover their whole day (the engine treats them as UTC days).

## Task list (do in this order)

### T1. Wire the server
- In `apps/api/src/app.ts` remove the local `problem` and `loadProject`; import them from `http.ts` and `access.ts`.
- Project creation (`POST /api/v1/projects`) becomes one transaction: workspace if needed, project, and `ensureMainBranch(tx, project.id, user.id)`.
- Create `apps/api/src/routes-planning.ts` exporting a function that registers the routes below on the app, and call it from `createApp`.

### T2. Routes (all under `/api/v1/projects/:id`)

| Method and path | Needs | Body or query | Success | Errors |
|---|---|---|---|---|
| `GET /branches` | plan:read | none | `BranchDto[]`, main first, then oldest first | 404 |
| `POST /branches` | branch:create | `CreateBranch` | 201 `BranchDto`; starts at `fromCommitId` or main's latest; base = head = that commit | 400, 403, 404 unknown commit, 409 name taken |
| `PATCH /branches/:bid` | branch:update | `UpdateBranch` | `BranchDto` | 400 for main's name, 409 name taken |
| `GET /branches/:bid/plan` | plan:read | none | `PlanDto` (tasks in the plan with their fields) | 404 |
| `POST /branches/:bid/commits` | plan:edit | `CommitInput` | 201 `{ commit: CommitDto, plan: PlanDto }` | 400, 403, 404, 412 `currentHeadCommitId` |
| `GET /branches/:bid/commits?limit=30` | plan:read | limit 1 to 100 | `CommitDto[]` newest first | 404 |
| `GET /tasks` | plan:read | none | `TaskDto[]` (all tasks, including ones in no plan) | 404 |

Convert `PlanError` to `problem()` with its status and extra keys. Name rules: 1 to 60 characters, unique per project, case-insensitive.

### T3. API tests (`apps/api/src/*.test.ts`, real in-process Postgres)
1. Creating a project makes `main` with an empty start commit.
2. A project that has no main branch gets one on first `GET /branches`.
3. Create a branch from main's latest; duplicate name gives 409; invalid name gives 400.
4. `add_task` on main gives a plan with that task and its fields; history shows the message and the author.
5. **Core acceptance:** edit a task on a branch; the branch plan changes, main's plan does not.
6. A branch created from an old commit has the old plan.
7. A stale `baseCommitId` gives 412 with `currentHeadCommitId` and writes nothing (check that no task row was created either).
8. Two simultaneous commits with the same base: exactly one 201 and one 412.
9. Identical `set_fields` gives 400 "Nothing changed".
10. Window end before start, an unknown field and an invalid date each give 400.
11. `null` clears a field.
12. `remove_from_plan` leaves the task in `GET /tasks`.
13. `add_to_plan` puts an existing task in another branch's plan; adding a task already in the plan gives 400.
14. Identical field sets share one `task_plan_versions` row.
15. Roles: viewer can read but gets 403 on commit and branch creation; editor can write; an outsider gets 404 everywhere.
16. A branch id from another project gives 404.
17. `commitCount` excludes the start commit.
18. Renaming a branch works; renaming main gives 400.
19. History order and `limit`.
20. Unit tests for `canonicalJson` (key order does not matter, `undefined` is dropped) and `hashFields`.
21. Update `db.test.ts` to expect the four new tables.

### T4. Web (follow the three Timeline boards exactly)

**T4a. Pure code with tests (do first, no UI needed)**
- `apps/web/src/timeline/quickAdd.ts`: `parseQuickAdd(input, today: Date)` returns `{ title, fields, errors[] }`.
  - `#12/14` is a deadline; `#12/10-12/14` and `#12/10-14` are a window (windowStart and windowEnd, no deadline).
  - `#today`, `#tmrw`; `#mon` to `#sun` is the next such day on or after today (deadline); `#mon-fri` is a window from the next Monday to the Friday after it.
  - Year: the year of `today`; if that date is more than 60 days in the past, the next year.
  - `~3h`, `~90m`, `~1.5h` set `plannedMinutes`; `!p1` to `!p3` set priority.
  - Shorthand can be anywhere in the line and is not case-sensitive. The title is what is left (1 to 120 characters).
  - Unreadable shorthand (`#foo`, `~x`, `!p9`) and any `@name` are errors listed in `errors`; the UI shows them and does not create the task. For `@name` say "people can be assigned once members exist".
  - Tests: every form above, year rollover, window end before start, an empty title, shorthand in the middle of the title.
- `apps/web/src/timeline/layout.ts`:
  - Axis: starts 3 days before today and spans 2, 4 or 8 weeks (default 4).
  - Window to bar: left = start day index over N, width = number of days (end day included) over N, clipped to the axis. Deadline to diamond at the end of the deadline day. Today line at the start of today.
  - Rows: pack bars greedily by start day so they do not overlap; lane height grows with rows.
  - Task kinds: has a window (bar), deadline only (diamond with label), nothing (goes to the "no dates yet" strip).
  - `classifyForLane(branchFields, mainFields)`: `same`, `changed` or `new`, comparing canonical JSON.
  - Tests for each.
- Planned-time input parsing (`6h`, `90m`, `1.5h`) to minutes and back to text, with tests.

**T4b. Data hooks** (`queries.ts` or a new file): branches, plan per branch (one query per visible lane), commits per branch, create branch, commit changes, rename branch. After a commit, refresh that branch's plan, the branch list and its history. A 412 must not hide the user's edit.

**T4c. Timeline page** (route `#/timeline`; replace the current placeholder text). Components, named after the boards:
- Quick-add: label "add a task to {working branch}", the placeholder and hint text exactly as on `TimelineEdit.dc.html`. Enter commits one `add_task` to the working branch.
- Toolbar: "timeline" label, date range text, range toggle (2, 4, 8 weeks, `aria-pressed`), "+ branch".
- Axis labels and one lane per active branch: main first, then newest; show at most 4 lanes and a "show more branches" button for the rest.
- Lane label is a button (`aria-pressed` = working branch). The working branch also says "editing here". Meta text: `head XXXX · N commits`.
- Bars are `<button>`s. Grey, coloured and dashed styles per the legend line under the lanes. Selected bar has the dark border.
- "No dates yet" strip (`TimelineStates.dc.html`, state 2): buttons that select the task.
- New-branch form: name and "start from" (each branch's latest, as in the board). Creating selects it as the working branch.
- Task editor: window starts, window ends, deadline (date inputs), planned time, priority buttons (p1, p2, p3, none), "what changed?", and "save to {branch}", "remove from plan", "close". Save sends `set_fields` with only the fields that changed (`null` for cleared ones). The editor is the keyboard alternative to dragging: there is no dragging in this step.
- History box for the working branch.
- States from `TimelineStates.dc.html`: empty, no dates, refused save (412: show the message and the "show the latest" and "keep my edit open" buttons), viewer (controls disabled with the message), loading, cannot reach the server.
- Keep step 1 and 2 behaviour intact. Never use colour alone for meaning; every bar has its title as text.

### T5. Browser check
Run in Firefox if you can, otherwise Chromium (Playwright). Script this scenario and keep the script in the repo (`e2e/`):
1. Sign up, create a project, open the timeline: empty state is shown.
2. Quick-add `lit worksheet #12/10-12/14 ~3h !p1`: a bar appears on main.
3. Create the branch `exam-week` from main: a second lane appears, all its bars grey.
4. Make `exam-week` the working branch, change the task's window, save: that bar turns coloured on `exam-week`; **main's lane is unchanged**.
5. Reload: both lanes are as they were. History shows the commits.
6. Open a second browser window as the same user, save from an old copy: the refused-save message appears and nothing is lost.
7. Keyboard only: reach the quick-add, a lane label, a bar, the editor and save, all with Tab and Enter.
8. Run an accessibility scan (axe, WCAG 2 A and AA) on the timeline in each state: no violations.
9. No console errors.

### T6. Docs
- `docs/QA-STEP-3.md` with these checks, each with the exact action and expected result: setup, tests and build; empty state; each quick-add form; bars and diamonds; no-dates strip; create a branch (grey copy); edit on the branch (main unchanged); reload keeps everything; history; two windows (refused save); keyboard-only use; narrow window (under 800px: nothing off screen, lanes scroll inside their box); compare with the three boards; no console errors; where QA may skip things because only automated tests cover them (viewer role).
- Update `README.md` (current step) and `docs/ARCHITECTURE.md` (a "Step 3 decisions" section).

### T7. Report and handover
Fill in the pull request template. Send the pull request to the QA lead. Ask Claude for a spec and mockup cross-check by sending the diff (`git diff main...step-3/...`) and the report. Update the status table above. Write "Continue at: T?" at the end of the report.

## Known risks to look at while building

- `ensureMainBranch` can be called twice at once: the unique key on (project, name) plus `onConflictDoNothing` should make it safe; add a test.
- `commitChanges` creates tasks inside the transaction; verify the rollback on a stale head leaves no task row.
- `getPlanDto` and `historyOf` load all of a project's commits. Fine now; note it in the report if anything feels slow.
- Do not let the web code compute plan changes itself. The server decides what a commit contains.
