# Phrenia

Branchable planning for students and small teams: plan on one timeline, branch to try other plans, merge the one you choose, and keep what really happened (status, Pomodoro, evidence) separate from the plan.

Current build: **step 7 in progress** (integrations; Canvas OAuth and connection setup are implemented, while sync/import and Google Docs/WakaTime remain). See `docs/STEP-7-CONTINUE.md` for the current handoff, `docs/ARCHITECTURE.md` for how the pieces fit, and `docs/WORKFLOW.md` for roles and QA.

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

If the API cannot open its PGlite database under a synced folder such as OneDrive, keep the existing `apps/api/.pglite` data intact and use a local, non-synced path in the same PowerShell window:

```powershell
$env:DEV_DB_DIR = Join-Path $env:LOCALAPPDATA 'Phrenia\dev-db'
New-Item -ItemType Directory -Force (Split-Path $env:DEV_DB_DIR) | Out-Null
corepack pnpm dev
```

This starts a separate development database; it does not migrate or replace data in `apps/api/.pglite`.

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

In development the database is a folder (`apps/api/.pglite` by default) that keeps your accounts between runs. Copy `.env.example` to `apps/api/.env` to change settings. Google sign-in is optional: see `docs/GOOGLE-SIGNIN.md`.

## Updating from a new zip

Extract every new zip into a **new, empty folder**. Extracting over an older version keeps files that were deleted in the newer one, which can break `pnpm typecheck`. To keep your development accounts, copy the old `apps/api/.pglite` folder into the new one.

## Working with GitHub Copilot

`.github/copilot-instructions.md` tells Copilot its role and rules. `docs/WORKFLOW.md` explains who does what, `docs/MOCKUP-MAP.md` maps the mockup boards (static copies in `docs/mockup/`) to build steps, and `docs/STEP-7-CONTINUE.md` is the current step handoff. Export the development spec into `docs/spec/development-spec.md` (see `docs/spec/README.md`).
