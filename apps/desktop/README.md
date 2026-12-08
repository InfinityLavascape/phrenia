# Phrenia desktop (Electron)

Phrenia as a Windows app. One install, one window, and everything stays on your PC:
the app starts the Phrenia API and its database inside itself and opens a window on it.

```
Electron window  ->  http://127.0.0.1:47821  ->  API + web files (one process)  ->  local database
```

* The API code is used as it is. `src/api-main.mjs` only adds a static file handler for the web
  build (so the web app and the API share one address and the existing cookie and Origin checks keep
  working) and a clean shutdown. Nothing in `apps/api` or `apps/web` was changed.
* The database is the embedded PGlite one that `pnpm dev` already uses. If you put `DATABASE_URL`
  in the `.env` described below, the app uses that Postgres instead.
* The server listens on 127.0.0.1 only. The port is fixed (47821) because the sign-in cookie belongs to
  that address and so the Rainmeter skin can find it. Override with `PHRENIA_PORT`.

## First-time setup

1. Unzip into the repo root (it adds `apps/desktop`).
2. Two small edits to existing files:

   `pnpm-workspace.yaml` - let pnpm run Electron's install step (it downloads the Electron binary):
   ```yaml
   allowBuilds:
     esbuild: true
     electron: true
   ```
   root `package.json` - add to `scripts`:
   ```json
   "desktop:stage": "corepack pnpm --filter @phrenia/desktop stage",
   "desktop:smoke": "corepack pnpm --filter @phrenia/desktop smoke",
   "desktop": "corepack pnpm --filter @phrenia/desktop dev",
   "desktop:dist": "corepack pnpm --filter @phrenia/desktop dist"
   ```
   Also add `apps/desktop/stage` and `apps/desktop/release` to the root `.gitignore`
   (or keep the `.gitignore` in `apps/desktop`, which already lists them).
3. `corepack pnpm install`

## Use

| Command | What it does |
| --- | --- |
| `corepack pnpm desktop:stage` | Builds the web app, bundles the API, copies migrations, installs the runtime packages with npm into `apps/desktop/stage/api-runtime`. |
| `corepack pnpm desktop:smoke` | Starts the staged API with a throwaway database (no Electron) and checks health, web files, sign-up, session, the Origin check, clean shutdown, restart, and that a database from a different version is refused. Run this first if something looks wrong. |
| `corepack pnpm desktop` | Stage, then open the app. |
| `corepack pnpm desktop:dist` | Stage, then build the Windows installer into `apps/desktop/release/`. |

Flags for `stage` (pass after `--`): `--skip-web` reuses `apps/web/dist`, `--no-install` skips npm.

## Where your data is

`%APPDATA%\Phrenia\` (File > Open data folder):

* `data\db\` - the database
* `secrets.json` - session secret and the key that protects saved integration tokens. Back it up with
  the database. If it is lost, everyone is signed out and saved integration tokens stop working.
* `logs\api.log` - server output (File > Open logs folder)
* `window-state.json` - window size and position
* `.env` (optional) - same keys as `apps/api/.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `GEMINI_API_KEY`, `CANVAS_*`, `DATABASE_URL`, `PHRENIA_PORT`. The address, port, secrets and
  database folder are set by the app and ignored if you put them here (except `DATABASE_URL`,
  `PHRENIA_PORT`, `DEV_DB_DIR`, `BETTER_AUTH_SECRET`).

Add an app icon by putting a 256x256 `icon.ico` at `apps/desktop/build/icon.ico` before `desktop:dist`.

## "The local server did not start"

The app starts the server as an Electron utility process. If that does not report in within 30 seconds it
stops it and starts the same server file as plain Node instead (60 seconds). It decides the server is up from
whichever signal arrives first: a message from the process, a `PHRENIA_READY` line on its output, or the server
answering `http://127.0.0.1:47821/__phrenia-desktop` with this launch's id. If both attempts fail, the error
window shows the last lines of the server log. The full log is `%APPDATA%\Phrenia\logs\api.log` (File > Open
logs folder). Each line says which way the server was started and how it ended.

Test overrides: `PHRENIA_FIRST_ATTEMPT_MS`, `PHRENIA_START_TIMEOUT_MS`, `PHRENIA_RUNTIME_DIR`, `PHRENIA_PORT`.

## "Your saved data was made by a different version of the app"

Drizzle only applies migrations that are newer than the newest one already recorded in the database.
If the database was made by a different set of migrations (they were regenerated or squashed, you
switched branches, or you installed an older build), it ends up half-migrated without any error, and
later queries fail with `DrizzleQueryError: Failed query ... column/relation ... does not exist`.

On start the app compares the migrations recorded in the database with the ones it was built with. A
database that is simply behind is upgraded as usual. Anything else is never opened silently: the app asks,
and "Back up and start fresh" moves the old folder to `data\db-backup-<time>` (nothing is deleted) and
starts with an empty database. To get the old data back, close the app and rename the backup folder
back to `db`, using the build that made it.

This guard only protects the desktop app. For `pnpm dev`, the same error means the dev database
(`apps\api\.pglite`, or `%LOCALAPPDATA%\Phrenia\dev-db`) is from a different set of migrations. Stop the
dev servers, rename that folder (keep it as a backup), and start `pnpm dev` again.

## Known limits (v0.1)

* Google and Canvas sign-in/connect open in your normal browser, and the redirect then lands in a
  browser that has no Phrenia session, so they do not complete yet. Email and password sign-in works.
  Making OAuth work in the app (and registering the local redirect addresses) is backend work.
* Closing the window quits the app, and the server with it. Anything that reads Phrenia from outside
  (the Rainmeter skin) only works while the app runs. A tray / background mode is a follow-up.
* The runtime packages are installed with plain npm at build time, using the versions found in your
  `node_modules`; their own sub-dependencies are resolved fresh, not from `pnpm-lock.yaml`.
* The installer is not code-signed, so Windows SmartScreen will warn.
