// Starts the staged API runtime under plain Node with a throwaway database and walks the main flows:
// health, web files, sign-up, session, the Origin check, a clean shutdown, and data surviving a restart.
// Run `npm run stage` first. Exit code 0 = everything passed.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runtime = path.join(desktopDir, "stage", "api-runtime");
const entry = path.join(runtime, "dist", "server", "api.mjs");
if (!existsSync(entry)) { console.error("Nothing staged yet. Run: npm run stage"); process.exit(2); }

const results = [];
const check = (name, ok, detail = "") => { results.push(ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  (" + detail + ")" : ""}`); };

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on("error", reject);
});

const tmp = await mkdtemp(path.join(os.tmpdir(), "phrenia-smoke-"));
const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const secret = randomBytes(32).toString("hex");
const env = {
  ...process.env,
  NODE_ENV: "production", PORT: String(port), PUBLIC_URL: origin, PUBLIC_API_URL: origin,
  DEV_DB_DIR: path.join(tmp, "db"), DATABASE_URL: "", BETTER_AUTH_SECRET: secret,
  INTEGRATION_ENCRYPTION_KEY: randomBytes(32).toString("hex"), PHRENIA_STOP_ON_STDIN_CLOSE: "1", PHRENIA_LAUNCH_ID: "smoke-launch",
};

function start() {
  const child = spawn(process.execPath, [entry], { cwd: runtime, env, stdio: ["pipe", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  child.getLog = () => log;
  child.exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  return child;
}
async function waitHealthy(child, ms = 60000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (child.exitCode !== null) return false;
    try { if ((await fetch(`${origin}/health`)).ok) return true; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}
async function stopClean(child) {
  child.stdin.end();
  const code = await Promise.race([child.exited, new Promise((r) => setTimeout(() => r("timeout"), 15000))]);
  if (code === "timeout") child.kill();
  return code;
}

const creds = { name: "Smoke Test", email: "smoke@example.com", password: "smoke-test-1234" };
const json = { "content-type": "application/json", origin };
let child = start();
try {
  const up = await waitHealthy(child);
  check("server starts and /health answers", up, up ? "" : child.getLog().slice(-600));
  if (!up) throw new Error("server did not start");

  const mark = await fetch(`${origin}/__phrenia-desktop`).then((r) => r.json()).catch(() => ({}));
  check("the app can recognise this server (launch id check)", mark.app === "phrenia-desktop" && mark.launch === "smoke-launch", JSON.stringify(mark));
  check("the server prints its ready marker", /PHRENIA_READY \{"port":\d+\}/.test(child.getLog()));

  const home = await fetch(`${origin}/`);
  check("web app is served at /", home.ok && (home.headers.get("content-type") ?? "").includes("text/html"), String(home.status));
  const route = await fetch(`${origin}/some/client/route`);
  check("unknown client routes fall back to index.html", route.ok && (route.headers.get("content-type") ?? "").includes("text/html"), String(route.status));
  const missing = await fetch(`${origin}/assets/does-not-exist.js`);
  check("missing asset is a 404, not index.html", missing.status === 404, String(missing.status));
  const trav = await fetch(`${origin}/..%2f..%2fpackage.json`);
  check("path traversal is refused", trav.status === 403 || trav.status === 404 || (trav.headers.get("content-type") ?? "").includes("text/html"), String(trav.status));

  const anon = await fetch(`${origin}/api/v1/me`);
  check("API asks for sign-in without a session", anon.status === 401, String(anon.status));

  const signup = await fetch(`${origin}/api/auth/sign-up/email`, { method: "POST", headers: json, body: JSON.stringify(creds) });
  check("sign-up works", signup.ok, `${signup.status} ${signup.ok ? "" : (await signup.text()).slice(0, 200)}`);
  const cookie = (signup.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  check("sign-up sets a session cookie", cookie.length > 0);

  const me = await fetch(`${origin}/api/v1/me`, { headers: { cookie } });
  const meBody = me.ok ? await me.json() : {};
  check("session cookie is accepted by the API", me.ok && meBody.user?.email === creds.email, String(me.status));

  const noOrigin = await fetch(`${origin}/api/v1/projects`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ name: "x" }) });
  check("writes without an Origin header are blocked", noOrigin.status === 403, String(noOrigin.status));

  const projects = await fetch(`${origin}/api/v1/projects`, { headers: { cookie } });
  check("project list answers", projects.ok, String(projects.status));

  const code = await stopClean(child);
  check("clean shutdown (exit code 0)", code === 0, String(code));

  // second start on the same database folder
  child = start();
  const up2 = await waitHealthy(child);
  check("restart on the same database works", up2, up2 ? "" : child.getLog().slice(-600));
  if (up2) {
    const login = await fetch(`${origin}/api/auth/sign-in/email`, { method: "POST", headers: json, body: JSON.stringify({ email: creds.email, password: creds.password }) });
    check("account is still there after a restart", login.ok, String(login.status));
  }
  check("final shutdown (exit code 0)", (await stopClean(child)) === 0);

  // A database made by a different set of migrations must be refused, not half-migrated.
  const { PGlite } = await import(pathToFileURL(path.join(runtime, "node_modules", "@electric-sql", "pglite", "dist", "index.js")).href);
  const tamper = new PGlite(path.join(tmp, "db"));
  await tamper.waitReady;
  await tamper.query(`update drizzle."__drizzle_migrations" set hash = 'from-another-version' where id = (select min(id) from drizzle."__drizzle_migrations")`);
  await tamper.close();
  child = start();
  const refused = await Promise.race([child.exited, new Promise((r) => setTimeout(() => r("timeout"), 40000))]);
  check("a database from a different version is refused instead of half-migrated", refused === 1 && /different version of Phrenia/.test(child.getLog()), `exit ${refused}`);
} catch (err) {
  if (!String(err.message).includes("did not start")) check("unexpected error", false, String(err?.stack ?? err).slice(0, 400));
  child.kill();
} finally {
  await new Promise((r) => setTimeout(r, 500));
  await rm(tmp, { recursive: true, force: true }).catch(() => {});
}
const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
