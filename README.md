# Phrenia

Branchable planning for students and small teams: plan on one timeline, branch to try other plans, merge the one you choose, and keep what really happened (status, Pomodoro, evidence) separate from the plan.

Current build: **step 4** (merge API and compare screen), on top of steps 1 and 2 (accounts, projects, planning engine). Work is split between GitHub Copilot (builder), Claude (design and review) and the product owner (QA): read `docs/WORKFLOW.md`, then `docs/STEP-3-CONTINUE.md`. See `docs/ARCHITECTURE.md` for how the pieces fit, `docs/ENGINE.md` for the merge rules and test scenarios, and `docs/QA-STEP-2.md` for the checklist.

## Requirements (Windows)

- Node.js 22 LTS
- pnpm 12 (`corepack enable` then `corepack prepare pnpm@12.23.0 --activate`, or `npm install -g pnpm@12.23.0`)
- Firefox for manual checks

## Commands (PowerShell, from this folder)

```powershell
pnpm install     # first time only
pnpm typecheck   # TypeScript checks for every package
pnpm test        # all automated tests (the first database test takes about 5 seconds)
pnpm build       # builds the web app into apps/web/dist
pnpm --filter @phrenia/web test:e2e # Firefox Timeline branch/edit/accessibility scenario
pnpm scenario exam-week          # runs a merge on a scenario file and prints what happens (see docs/ENGINE.md)
pnpm dev         # API on http://localhost:8787, web app on http://localhost:5173
pnpm --filter @phrenia/api db:generate   # after changing apps/api/src/db/schema.ts, makes a new migration
```

If `pnpm install` stops with `ERR_PNPM_IGNORED_BUILDS`, run `pnpm approve-builds esbuild` once.

## Layout

```
apps/web/                   React + Vite shell (nav tabs from the mockup, design tokens)
apps/api/                   Hono server, Better Auth (accounts), Drizzle migrations, projects API; in-process Postgres (PGlite) in development, real Postgres when DATABASE_URL is set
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

In development the database is a folder (`apps/api/.pglite`) that keeps your accounts between runs. Delete that folder to start fresh. Copy `.env.example` to `apps/api/.env` to change settings. Google sign-in is optional: see `docs/GOOGLE-SIGNIN.md`.

## Updating from a new zip

Extract every new zip into a **new, empty folder**. Extracting over an older version keeps files that were deleted in the newer one, which can break `pnpm typecheck`. To keep your development accounts, copy the old `apps/api/.pglite` folder into the new one.

## Working with GitHub Copilot

`.github/copilot-instructions.md` tells Copilot its role and rules. `docs/WORKFLOW.md` explains who does what, `docs/MOCKUP-MAP.md` maps the mockup boards (static copies in `docs/mockup/`) to build steps, and `docs/STEP-3-CONTINUE.md` is the exact state of the current step. Export the development spec into `docs/spec/development-spec.md` (see `docs/spec/README.md`).
