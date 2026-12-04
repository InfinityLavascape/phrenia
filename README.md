# Phrenia

Branchable planning for students and small teams: plan on one timeline, branch to try other plans, merge the one you choose, and keep what really happened (status, Pomodoro, evidence) separate from the plan.

Current build: **steps 7–9 in progress**. Canvas OAuth/import, evidence list and Backlog review foundations, AI privacy/suggestion foundations, and Agile backlog/sprint foundations are implemented; Google Docs/WakaTime providers, an approved Canvas sync trigger, complete mockup coverage, and browser QA for steps 7–9 remain. See `docs/STEP-7-CONTINUE.md`, `docs/QA-STEP-8.md`, `docs/QA-STEP-9.md`, and `docs/ARCHITECTURE.md` for current status.

## Requirements (Windows)

- Node.js 22 LTS
- pnpm 12 (`corepack enable` then `corepack prepare pnpm@12.23.0 --activate`, or `npm install -g pnpm@12.23.0`)
- Firefox for manual checks

## Commands (PowerShell, from this folder)

```powershell
corepack pnpm install     # first time only
corepack pnpm typecheck   # TypeScript checks for every package
corepack pnpm test        # all automated tests
corepack pnpm build       # builds the web app into apps/web/dist
corepack pnpm --filter @phrenia/web test:e2e # Firefox Timeline branch/edit/accessibility scenario
corepack pnpm scenario exam-week          # runs a merge scenario (see docs/ENGINE.md)
corepack pnpm dev         # API on http://localhost:8787, web app on http://localhost:5173
corepack pnpm --filter @phrenia/api db:generate   # after changing apps/api/src/db/schema.ts
```

If `corepack pnpm install` stops with `ERR_PNPM_IGNORED_BUILDS`, run `corepack pnpm approve-builds esbuild` once.

On Windows, the development database is stored by default at `$env:LOCALAPPDATA\Phrenia\dev-db`, outside synced folders such as OneDrive. To choose another location, set `DEV_DB_DIR` in the same PowerShell window before starting the app:

```powershell
$env:DEV_DB_DIR = 'C:\phrenia-dev-db'
corepack pnpm dev
```

This setting overrides the default location. Existing data in an older `.pglite` folder is left untouched; stop the API before copying that folder to the new database location if you need to keep those local accounts.

## Layout

```
apps/web/                   React + Vite shell (nav tabs from the mockup, design tokens)
apps/api/                   Hono server, Better Auth, project APIs, integrations and Drizzle migrations; PGlite in development, real Postgres when DATABASE_URL is set
packages/shared/            Zod schemas and constants (roles, statuses, plan fields, AI permissions)
packages/planning-engine/   Pure TypeScript: diff, three-way merge, conflicts, commit history, scheduling warnings, scenario files
packages/ai-core/           AI provider interface, permission gate, OpenAI-compatible and Ollama providers,
                            local model management
```

## Rules baked in

- AI is off by default and sends only what the user allows.
- The planning engine has no database, no network and no clock.
- Text is at least 12px, targets at least 24px, focus is always visible.

## Development data

In development the database is a folder that keeps your accounts between runs (on Windows, `%LOCALAPPDATA%\Phrenia\dev-db` by default). Copy `.env.example` to `apps/api/.env` to change settings. Google sign-in is optional: see `docs/GOOGLE-SIGNIN.md`.

## Updating from a new zip

Extract every new zip into a **new, empty folder**. Extracting over an older version keeps files that were deleted in the newer one, which can break `pnpm typecheck`. To keep your development accounts, copy the old `apps/api/.pglite` folder into the new one.

## Working with GitHub Copilot

`.github/copilot-instructions.md` tells Copilot its role and rules. `docs/WORKFLOW.md` explains who does what, `docs/MOCKUP-MAP.md` maps the mockup boards (static copies in `docs/mockup/`) to build steps, and `docs/STEP-7-CONTINUE.md` is the current step handoff. Export the development spec into `docs/spec/development-spec.md` (see `docs/spec/README.md`).
