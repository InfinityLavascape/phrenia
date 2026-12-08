// Phrenia desktop shell (Electron main process).
//
// What it does:
//   1. starts the API + web server (dist/server/api.mjs) as a separate process, on 127.0.0.1 only,
//   2. keeps the data in the user's app-data folder (database, secrets, logs, window size),
//   3. opens a window on that local address,
//   4. on quit, asks the server to close the database cleanly before the app exits.
import { app, BrowserWindow, dialog, Menu, screen, shell, utilityProcess } from "electron";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const here = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PORT = 47821; // fixed on purpose: the sign-in cookie belongs to this address, and the Rainmeter skin can find it
const FIRST_ATTEMPT_MS = Number(process.env.PHRENIA_FIRST_ATTEMPT_MS) || 30_000; // as an Electron utility process
const START_TIMEOUT_MS = Number(process.env.PHRENIA_START_TIMEOUT_MS) || 60_000; // second try, as plain Node
const STOP_TIMEOUT_MS = 8_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Settings that must not leak in from the shell this app was started from.
const STRIPPED_ENV = [
  "DATABASE_URL", "BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GEMINI_API_KEY",
  "CANVAS_INSTANCE_URL", "CANVAS_CLIENT_ID", "CANVAS_CLIENT_SECRET", "INTEGRATION_ENCRYPTION_KEY",
  "INTEGRATION_ENCRYPTION_KEY_ID", "INTEGRATION_ENCRYPTION_KEYRING", "PUBLIC_URL", "PUBLIC_API_URL",
  "DEV_DB_DIR", "PORT", "NODE_ENV", "PHRENIA_WEB_DIR", "PHRENIA_LAUNCH_ID", "NODE_OPTIONS", "ELECTRON_RUN_AS_NODE",
];

app.setAppUserModelId("app.phrenia.desktop");

let mainWindow = null;
let splash = null;
let apiProcess = null;
let apiExited = null;
let logFile = null;
let quitting = false;
let startupDone = false; // true once the main window exists; before that, closing the splash must not quit the app
let stopPromise = null;
let userDataDir = "";

// ---------------------------------------------------------------- logging
function initLog(dir) {
  mkdirSync(dir, { recursive: true });
  logFile = path.join(dir, "api.log");
  try {
    if (statSync(logFile).size > 2_000_000) renameSync(logFile, path.join(dir, "api.old.log"));
  } catch { /* no log yet */ }
}
const log = (text) => { try { if (logFile) appendFileSync(logFile, text); } catch { /* logging must never crash the app */ } };
const logLine = (message) => log(`[${new Date().toISOString()}] ${message}\n`);
function logTail(lines = 25) {
  try { return readFileSync(logFile, "utf8").split(/\r?\n/).filter(Boolean).slice(-lines).join("\n"); } catch { return "(no log yet)"; }
}

// ---------------------------------------------------------------- settings and secrets
/** Session-signing secret and the key that protects stored integration tokens. Made once, then kept. */
function loadSecrets(dir) {
  const file = path.join(dir, "secrets.json");
  if (existsSync(file)) {
    let parsed;
    try { parsed = JSON.parse(readFileSync(file, "utf8")); } catch {
      throw new Error(`${file} is damaged. Restore it from a backup, or delete it to start with new secrets (everyone is signed out and saved integration tokens stop working).`);
    }
    if (typeof parsed.authSecret === "string" && parsed.authSecret.length >= 32 && /^[\da-f]{64}$/i.test(parsed.integrationKey ?? "")) return parsed;
    throw new Error(`${file} is missing a secret. Restore it from a backup, or delete it to start with new secrets.`);
  }
  const secrets = { authSecret: randomBytes(32).toString("hex"), integrationKey: randomBytes(32).toString("hex") };
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  return secrets;
}

/** Optional <app data>/.env with the same keys as apps/api/.env (GOOGLE_*, GEMINI_API_KEY, CANVAS_*, DATABASE_URL ...). */
function loadUserEnv(dir) {
  const file = path.join(dir, ".env");
  if (!existsSync(file)) return {};
  try { return parseEnv(readFileSync(file, "utf8")); } catch (err) {
    throw new Error(`Could not read ${file}: ${err?.message ?? err}`);
  }
}

function buildEnv({ userEnv, secrets, port, dbDir }) {
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env };
  for (const key of STRIPPED_ENV) delete env[key];
  Object.assign(env, userEnv);
  Object.assign(env, {
    NODE_ENV: "production",
    PORT: String(port),
    PUBLIC_URL: origin,
    PUBLIC_API_URL: origin,
    DEV_DB_DIR: userEnv.DEV_DB_DIR ?? dbDir,
    BETTER_AUTH_SECRET: userEnv.BETTER_AUTH_SECRET ?? secrets.authSecret,
    INTEGRATION_ENCRYPTION_KEY: userEnv.INTEGRATION_ENCRYPTION_KEY ?? secrets.integrationKey,
  });
  if (!userEnv.DATABASE_URL) env.DATABASE_URL = ""; // empty = use the bundled local database
  return { env, origin };
}

// ---------------------------------------------------------------- the API process
const runtimeDir = () => process.env.PHRENIA_RUNTIME_DIR || (app.isPackaged ? path.join(process.resourcesPath, "api-runtime") : path.resolve(here, "..", "stage", "api-runtime"));

/** Calls back for every complete line of a stream (a chunk can end in the middle of a line). */
function onLines(stream, callback) {
  if (!stream) return;
  let rest = "";
  stream.on("data", (chunk) => {
    rest += chunk.toString();
    const lines = rest.split(/\r?\n/);
    rest = lines.pop() ?? "";
    for (const line of lines) callback(line);
  });
}

// Two ways to run the same server file. Both return the same small interface.
function runAsUtilityProcess(entry, env) {
  const child = utilityProcess.fork(entry, [], { env, cwd: runtimeDir(), stdio: "pipe", serviceName: "Phrenia API" });
  return {
    kind: "utility process", stdout: child.stdout, stderr: child.stderr,
    onMessage: (callback) => child.on("message", callback),
    onExit: (callback) => child.once("exit", callback),
    offExit: (callback) => child.off("exit", callback),
    requestStop: () => child.postMessage({ type: "shutdown" }),
    kill: () => child.kill(),
  };
}
function runAsPlainNode(entry, env) {
  // The Electron program itself can run as plain Node when ELECTRON_RUN_AS_NODE is set.
  const child = spawn(process.execPath, [entry], {
    cwd: runtimeDir(), env: { ...env, ELECTRON_RUN_AS_NODE: "1", PHRENIA_STOP_ON_STDIN_CLOSE: "1" },
    stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
  });
  child.on("error", (err) => logLine(`could not start plain node: ${err?.message ?? err}`));
  return {
    kind: "plain node", stdout: child.stdout, stderr: child.stderr,
    onMessage: () => {},
    onExit: (callback) => { child.once("exit", callback); child.once("error", () => callback(-1)); },
    offExit: (callback) => child.off("exit", callback),
    requestStop: () => { try { child.stdin.end(); } catch { /* already closed */ } },
    kill: () => child.kill(),
  };
}

function startApi(strategy, env) {
  const entry = path.join(runtimeDir(), "dist", "server", "api.mjs");
  if (!existsSync(entry)) throw new Error(`The API runtime is missing:\n${entry}\n\nRun "corepack pnpm --filter @phrenia/desktop stage" first.`);
  const proc = strategy(entry, env);
  const toLog = (line) => log(`${line}\n`);
  onLines(proc.stdout, toLog);
  onLines(proc.stderr, toLog);
  proc.exited = new Promise((resolve) => proc.onExit((code) => { logLine(`api (${proc.kind}) exited with code ${code}`); resolve(code); }));
  logLine(`api started as ${proc.kind}`);
  return proc;
}

const errorFrom = (payload) => {
  const err = new Error((payload?.message ?? "The local server reported an error.") + (payload?.detail ? `\n${payload.detail}` : ""));
  err.code = payload?.code;
  err.detail = payload?.detail;
  return err;
};

/**
 * Resolves when the server is up. It listens in three independent ways, so one broken channel cannot hide it:
 * a message from the process, a PHRENIA_READY line on stdout, and the server answering /__phrenia-desktop
 * with this launch's id. Errors arrive the same ways (PHRENIA_ERROR), or as the process exiting.
 */
function waitReady(proc, origin, launchId, timeoutMs) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => finish(new Error(`The local server did not start within ${Math.round(timeoutMs / 1000)} seconds (run as ${proc.kind}).\n\nLast lines of the server log:\n${logTail()}`)), timeoutMs);
    const poll = setInterval(async () => {
      try {
        const res = await fetch(`${origin}/__phrenia-desktop`);
        if (res.ok && (await res.json()).launch === launchId) finish(null, "the /__phrenia-desktop check");
      } catch { /* not up yet */ }
    }, 500);
    const onLine = (line) => {
      if (line.startsWith("PHRENIA_READY ")) finish(null, "the stdout marker");
      else if (line.startsWith("PHRENIA_ERROR ")) {
        let payload = {};
        try { payload = JSON.parse(line.slice("PHRENIA_ERROR ".length)); } catch { /* keep the default text */ }
        finish(errorFrom(payload));
      }
    };
    const onMessage = (message) => {
      if (message?.type === "ready") finish(null, "a process message");
      else if (message?.type === "error") finish(errorFrom(message));
    };
    // Give a PHRENIA_ERROR line a moment to arrive before reporting a plain exit.
    const onExit = (code) => setTimeout(() => finish(new Error(`The local server stopped while starting (exit code ${code}, run as ${proc.kind}).\n\nLast lines of the server log:\n${logTail()}`)), 250);
    function finish(err, via) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearInterval(poll);
      proc.offExit(onExit);
      if (err) reject(err); else { logLine(`api is ready (seen through ${via})`); resolve(); }
    }
    onLines(proc.stdout, onLine);
    onLines(proc.stderr, onLine);
    proc.onMessage(onMessage);
    proc.onExit(onExit);
  });
}

async function stopApi() {
  const proc = apiProcess;
  if (!proc) return;
  apiProcess = null;
  try { proc.requestStop(); } catch { /* already gone */ }
  const result = await Promise.race([proc.exited, sleep(STOP_TIMEOUT_MS).then(() => "timeout")]);
  if (result === "timeout") { logLine("api did not stop in time, killing it"); proc.kill(); }
}

/** The database on disk is from a different version of Phrenia. Never use it silently: ask, and keep a backup. */
async function offerFreshDatabase(err, dbDir) {
  closeSplash();
  const backup = `${dbDir}-backup-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const { response } = await dialog.showMessageBox({
    type: "warning", title: "Phrenia", buttons: ["Back up and start fresh", "Quit"], defaultId: 0, cancelId: 1, noLink: true,
    message: "Your saved Phrenia data was made by a different version of the app.",
    detail: `Opening it anyway would give database errors.\n\nYou can start with an empty database. The old one is kept here, untouched:\n${backup}\n\n(${err.detail ?? err.message})`,
  });
  if (response !== 0) return false;
  await apiExited; // make sure the server process is gone before moving its folder
  renameSync(dbDir, backup);
  logLine(`moved the database ${dbDir} to ${backup}`);
  showSplash();
  return true;
}

// ---------------------------------------------------------------- windows
const stateFile = () => path.join(userDataDir, "window-state.json");

function loadWindowState() {
  try { return JSON.parse(readFileSync(stateFile(), "utf8")); } catch { return {}; }
}
function saveWindowState(win) {
  try {
    const bounds = win.getNormalBounds();
    writeFileSync(stateFile(), JSON.stringify({ ...bounds, maximized: win.isMaximized() }));
  } catch { /* not important */ }
}
const onSomeScreen = (b) => screen.getAllDisplays().some((d) => {
  const w = d.workArea;
  return b.x < w.x + w.width && b.x + b.width > w.x && b.y < w.y + w.height && b.y + b.height > w.y;
});

function showSplash() {
  splash = new BrowserWindow({ width: 340, height: 140, frame: false, resizable: false, show: true, alwaysOnTop: true, backgroundColor: "#ffffff", webPreferences: { sandbox: true } });
  const html = `<body style="margin:0;display:flex;align-items:center;justify-content:center;height:100vh;font:15px system-ui;color:#1b1b24">Starting Phrenia...</body>`;
  void splash.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}
const closeSplash = () => { if (splash && !splash.isDestroyed()) splash.close(); splash = null; };

function createMainWindow(origin) {
  const saved = loadWindowState();
  const size = { width: Math.max(900, saved.width ?? 1280), height: Math.max(600, saved.height ?? 800) };
  const position = Number.isFinite(saved.x) && Number.isFinite(saved.y) && onSomeScreen({ ...size, x: saved.x, y: saved.y }) ? { x: saved.x, y: saved.y } : {};
  const win = new BrowserWindow({
    ...size, ...position, minWidth: 900, minHeight: 600, show: false, title: "Phrenia", backgroundColor: "#ffffff", autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  if (saved.maximized) win.maximize();
  win.once("ready-to-show", () => { closeSplash(); win.show(); });
  win.on("close", () => saveWindowState(win));
  win.on("closed", () => { mainWindow = null; });

  // The app only ever shows its own address. Anything else opens in the normal browser.
  const external = (url) => { if (/^https?:\/\//i.test(url)) void shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== origin) { event.preventDefault(); external(url); }
  });
  win.webContents.on("did-fail-load", (_event, code, description, url, isMainFrame) => {
    if (isMainFrame && code !== -3) { logLine(`window failed to load ${url}: ${description} (${code})`); closeSplash(); dialog.showErrorBox("Phrenia", `The window could not load ${url}\n${description}`); }
  });
  void win.loadURL(origin);
  return win;
}

function buildMenu() {
  const devTools = !app.isPackaged || process.env.PHRENIA_DEVTOOLS === "1";
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "File", submenu: [
      { label: "Open data folder", click: () => void shell.openPath(userDataDir) },
      { label: "Open logs folder", click: () => void shell.openPath(path.join(userDataDir, "logs")) },
      { type: "separator" }, { role: "quit" },
    ] },
    { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
    { label: "View", submenu: [
      { role: "reload" }, { role: "forceReload" }, { type: "separator" },
      { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" },
      ...(devTools ? [{ type: "separator" }, { role: "toggleDevTools" }] : []),
    ] },
    { label: "Window", submenu: [{ role: "minimize" }, { role: "close" }] },
  ]));
}

// ---------------------------------------------------------------- lifecycle
function fatal(err) {
  logLine(`fatal: ${err?.stack ?? err}`);
  closeSplash();
  dialog.showErrorBox("Phrenia could not start", `${err?.message ?? err}${logFile ? `\n\nLog file:\n${logFile}` : ""}`);
  quitting = true;
  void stopApi().finally(() => app.exit(1));
}

/** Starts the server: first as a utility process, and if that does not come up, as plain Node. */
async function launchApi(env, origin) {
  const launchId = randomBytes(8).toString("hex");
  env.PHRENIA_LAUNCH_ID = launchId;
  const attempts = [
    { strategy: runAsUtilityProcess, timeoutMs: FIRST_ATTEMPT_MS },
    { strategy: runAsPlainNode, timeoutMs: START_TIMEOUT_MS },
  ];
  let lastError;
  for (const [index, attempt] of attempts.entries()) {
    const proc = startApi(attempt.strategy, env);
    apiProcess = proc;
    apiExited = proc.exited;
    try {
      await waitReady(proc, origin, launchId, attempt.timeoutMs);
      void proc.exited.then((code) => {
        if (quitting || apiProcess !== proc) return;
        dialog.showErrorBox("Phrenia", `The local server stopped unexpectedly (exit code ${code}). Phrenia will close.\n\nLast lines of the log:\n${logTail(12)}\n\nLog file:\n${logFile}`);
        app.exit(1);
      });
      return;
    } catch (err) {
      if (err?.code === "schema-mismatch") throw err; // not a start-up problem: the saved data needs a decision
      lastError = err;
      logLine(`start attempt ${index + 1} (${proc.kind}) failed: ${String(err?.message).split("\n")[0]}`);
      if (apiProcess === proc) apiProcess = null;
      proc.kill();
      await Promise.race([proc.exited, sleep(3000)]);
    }
  }
  throw lastError;
}

async function start() {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  // Not while starting: the splash is closed on purpose while a question is on screen (see offerFreshDatabase).
  app.on("window-all-closed", () => { if (startupDone) app.quit(); });
  app.on("before-quit", (event) => {
    quitting = true;
    if (stopPromise === "done") return;
    event.preventDefault();
    stopPromise ??= stopApi().finally(() => { stopPromise = "done"; app.quit(); });
  });

  await app.whenReady();
  try {
    userDataDir = app.getPath("userData");
    initLog(path.join(userDataDir, "logs"));
    showSplash();

    const secrets = loadSecrets(userDataDir);
    const userEnv = loadUserEnv(userDataDir);
    const port = Number(process.env.PHRENIA_PORT || userEnv.PHRENIA_PORT || DEFAULT_PORT);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error(`PHRENIA_PORT must be a whole number between 1024 and 65535 (got ${port}).`);

    const { env, origin } = buildEnv({ userEnv, secrets, port, dbDir: path.join(userDataDir, "data", "db") });
    logLine(`starting: ${origin}, database ${env.DATABASE_URL ? "Postgres (DATABASE_URL)" : env.DEV_DB_DIR}, runtime ${runtimeDir()}, electron ${process.versions.electron}, node ${process.versions.node}`);
    try {
      await launchApi(env, origin);
    } catch (err) {
      if (err?.code !== "schema-mismatch") throw err;
      if (!(await offerFreshDatabase(err, env.DEV_DB_DIR))) { quitting = true; closeSplash(); app.exit(0); return; }
      apiProcess = null;
      await launchApi(env, origin);
    }

    buildMenu();
    mainWindow = createMainWindow(origin);
    startupDone = true;
  } catch (err) {
    fatal(err);
  }
}

if (app.requestSingleInstanceLock()) void start(); else app.quit();
