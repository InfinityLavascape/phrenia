# Architecture

## Packages and who may import what

- `shared`: no dependencies on other packages.
- `planning-engine`: pure, depends on nothing. Used by the server and, later, by the browser.
- `ai-core`: depends on `shared`. Used by the server and by the browser.
- `apps/api` and `apps/web` depend on the packages, never on each other.

## Where AI runs

Prompt building, the permission gate and output validation live in `ai-core`, so the same code runs in two places.

1. **Prepare (server).** The browser asks the API for a suggestion. The API checks the user's AI permissions, builds the smallest allowed input (`minimizeInput`) and says which provider to use.
2. **Run.**
   - Cloud provider (free tier, opt-in): the server calls it.
   - Local model (Ollama): the browser calls `http://localhost:11434` itself, because a hosted server cannot reach a user's machine.
3. **Record (server).** The browser sends the validated result back. The server stores the suggestion and later the user's decision. The AI never writes a plan.

## Local models

Ollama is the installer and the model manager; Phrenia does not build its own. The planned setup panel (step 8) does four things through Ollama's own API:

1. Detect Ollama (`detectOllama`).
2. Show the one-time Windows command that lets the site reach Ollama: `setx OLLAMA_ORIGINS "<site address>"`, then restart Ollama.
3. Offer a level (Light, Standard, Strong) mapped to a model tag (`LOCAL_MODEL_PRESETS`; Gemma 4 first, Qwen 3.5 as the alternative), or any tag the user types.
4. Download with progress (`pullModel`), list and remove (`detectOllama`, `deleteModel`).

All preset tags must be confirmed with `ollama pull` in step 0. LM Studio and similar tools work through the OpenAI-compatible provider.

## Step 1 decisions

- **Accounts:** Better Auth handles email and password accounts, sessions (cookies) and Google sign-in (on when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set). Its tables are in `apps/api/src/db/schema.ts`.
- **Workspaces, members, projects:** our own tables, not Better Auth's organization plugin, because project access and the owner/editor/viewer rules are specific to Phrenia. The first project creates the person's own workspace with them as owner.
- **Authorization:** one function, `can(role, action)` in `authz.ts`. Routes never compare roles themselves. People who do not belong to a project get 404, not 403, so ids reveal nothing.
- **Concurrency:** every project has a `version`. Updates must send `If-Match`; a stale write gets 412 with the current copy, and a missing header gets 428.
- **Same-site check:** every write to `/api/v1/*` must carry a trusted `Origin` header, because sign-in is a cookie.
- **Database:** `DATABASE_URL` set means real Postgres; otherwise an in-process Postgres (PGlite) in a folder or in memory. Migrations (`apps/api/drizzle`) run at every start and are safe to run twice.
- **Ids:** UUIDv7, time-ordered.
- **Archive, never delete:** there is no delete route for projects.

## Step 7 decisions

- Provider connections are scoped to a project and the user who authorized them. A project member can read connection status; only owners and editors can connect, change settings, or disconnect.
- Canvas OAuth uses a single administrator-approved Canvas instance configured on the API. OAuth state is random, one-use and expires after ten minutes.
- Provider access and refresh tokens are encrypted with AES-256-GCM before database storage. Ciphertext records carry a key ID; `INTEGRATION_ENCRYPTION_KEYRING` can retain old keys during rotation.
- Canvas requests use the server-side bearer token and only follow pagination links on the configured HTTPS Canvas origin. The requested scopes are read-only for courses, assignments and quizzes.
- Disconnect calls Canvas token revocation before clearing the local encrypted tokens; if Canvas is unreachable, the connection remains stored and the user sees an error.
- Canvas has OAuth, connection settings and an idempotent sync/import API. The Backlog screen resolves pending Canvas changes; the Integrations screen includes evidence filters and undo, while a sync trigger remains absent because the mockup has no control. Google Docs monitoring and WakaTime summaries are not implemented.
- AI preferences, input minimization, Ollama-in-browser/Gemini provider flow, suggestion decisions and daily limits are implemented as foundations. Provider/browser QA and parts of the Planner mockup remain incomplete.
- Agile backlog, story links, sprint scope/history, retrospectives and burndown APIs/screens are implemented as foundations. Browser/accessibility QA and some mockup interactions remain incomplete.

## Not built yet

Google Docs Picker and metadata monitoring, WakaTime OAuth and summaries, provider-backed evidence, and Canvas sync/review controls. The Step 8/9 Planner and Agile foundations also need mockup cross-checking and browser QA. Steps 4 to 6 have implementations, but their manual QA remains with the QA lead.

## Step 3 decisions

- Tasks store identity only. Branch plans reference immutable task-plan-version rows.
- A commit stores the complete task-to-plan-version map for the branch and an immutable change summary.
- A branch points to an immutable base commit and a compare-and-swap head commit.
- Project creation creates `main` and its empty `start` commit transactionally. Older projects receive `main` on first planning read.
- Branch and task ids from projects the user cannot access return 404.
- Branch commits require one of owner/editor; viewers may read and outsiders receive 404.
- A stale branch head returns 412 with `currentHeadCommitId`; stale saves keep the browser editor open.
- Timeline rendering is branch-by-branch. The server, not the browser, decides the net commit and plan fields.

## Step 4 decisions

- Merge preview uses the planning engine's merge-base and three-way merge result.
- Merge writes one immutable commit with `[target head, source head]` parents.
- The target branch head moves by compare-and-swap inside the merge transaction.
- The source branch is marked `merged`; task execution, status, Pomodoro and evidence remain project-level and unchanged.
- The merge button stays disabled until every field and edit-versus-delete conflict has a resolution.
