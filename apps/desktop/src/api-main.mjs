// Phrenia desktop: the local API and the web app, served from one loopback address.
// Runs inside Electron's utility process. It also runs under plain Node (npm run smoke).
//
// It reuses the API code as it is (createApp / createAuth / createDb / loadConfig) and only adds:
//   - a static file handler for the web build, so the web app and the API share one origin
//     (cookie sessions and the API's Origin check keep working with no changes),
//   - binding to 127.0.0.1 only,
//   - a clean shutdown that closes the database.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { serve } from "@hono/node-server";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { createApp } from "../../api/src/app";
import { createAuth } from "../../api/src/auth";
import { loadConfig } from "../../api/src/config";
import { createDb, schema } from "../../api/src/db";

const parent = process.parentPort; // only set inside an Electron utility process
const send = (message) => {
  try { parent?.postMessage(message); } catch { /* the app window may already be gone */ }
};
const status = (text) => { console.log(text); send({ type: "status", text }); };

// The app window learns what happened in three independent ways (a message from the utility process,
// these marker lines on stdout, and the /__phrenia-desktop check below), so one broken channel cannot hide it.
function fail(summary, err, code) {
  console.error(summary, err ?? "");
  const payload = { code, message: summary, detail: err ? String(err?.message ?? err) : undefined };
  console.log(`PHRENIA_ERROR ${JSON.stringify(payload)}`);
  send({ type: "error", ...payload });
  setTimeout(() => process.exit(1), 300);
}

// Layout when built: <runtime>/dist/server/api.mjs, <runtime>/web, <runtime>/drizzle
const webRoot = process.env.PHRENIA_WEB_DIR ?? fileURLToPath(new URL("../../web", import.meta.url));

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm",
};

/** Serves the Vite build. Unknown paths without a file extension get index.html (client-side routes). */
function createStaticHandler(root) {
  const base = path.resolve(root);
  const indexFile = path.join(base, "index.html");
  const text = (status, body) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

  return async (req) => {
    if (req.method !== "GET" && req.method !== "HEAD") return text(405, "Method not allowed");
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url).pathname); } catch { return text(400, "Bad request"); }

    const file = path.join(base, pathname);
    if (file !== base && !file.startsWith(base + path.sep)) return text(403, "Forbidden");

    let target = file;
    try {
      if ((await stat(file)).isDirectory()) target = path.join(file, "index.html");
    } catch {
      target = path.extname(pathname) ? null : indexFile;
    }
    if (!target) return text(404, "Not found");

    let body;
    try { body = await readFile(target); } catch { return text(404, "Not found"); }
    const ext = path.extname(target).toLowerCase();
    const hashed = pathname.startsWith("/assets/");
    return new Response(req.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        "content-type": MIME[ext] ?? "application/octet-stream",
        "cache-control": hashed ? "public, max-age=31536000, immutable" : "no-cache",
        "x-content-type-options": "nosniff",
      },
    });
  };
}

// ---------------------------------------------------------------- is the local database from this version?
/**
 * PGlite leaves a postmaster.pid lock file behind when it is killed instead of shut down, and on Windows it then
 * fails to start while anything (OneDrive, antivirus) still has that file open. Remove it, retrying briefly.
 * (Newer branches of apps/api do the same in db/lock.ts; it is repeated here so this file works on every branch.)
 */
async function clearStaleLock(dir) {
  const file = path.join(dir, "postmaster.pid");
  let last;
  for (let i = 0; i < 10; i++) {
    try { await rm(file, { force: true }); return; } catch (err) { last = err; await new Promise((r) => setTimeout(r, 300)); }
  }
  throw new Error(`Cannot delete the old database lock file ${file} (${last?.code ?? "unknown error"}). Close other Phrenia or node processes, check OneDrive and antivirus, and try again.`);
}

const migrationsDir = fileURLToPath(new URL("../../drizzle", import.meta.url));

/** The migrations this build expects, in order, with the hash drizzle records for each one. */
async function expectedMigrations() {
  const journal = JSON.parse(await readFile(path.join(migrationsDir, "meta", "_journal.json"), "utf8"));
  const list = [];
  for (const entry of journal.entries) {
    const sql = await readFile(path.join(migrationsDir, `${entry.tag}.sql`), "utf8");
    list.push({ tag: entry.tag, when: Number(entry.when), hash: createHash("sha256").update(sql).digest("hex") });
  }
  return list;
}

/**
 * Drizzle only applies migrations that are newer than the newest one already recorded in the database.
 * A database made by a different set of migrations (rewritten ones, a newer build, another branch) would be
 * half-migrated without any error, and queries then fail later with "relation / column does not exist".
 * So look at the recorded migrations before running any. A database that is simply behind
 * (its migrations are a prefix of ours) is fine: the normal start-up applies the rest.
 */
async function inspectMigrations(client) {
  const present = await client.query("select to_regclass('drizzle.__drizzle_migrations') as t");
  if (!present.rows[0]?.t) return { ok: true };
  const applied = (await client.query('select hash, created_at from drizzle."__drizzle_migrations"')).rows;
  if (applied.length === 0) return { ok: true };
  const expected = await expectedMigrations();
  const known = new Set(expected.map((m) => m.hash));
  const have = new Set(applied.map((r) => r.hash));
  const newest = Math.max(...applied.map((r) => Number(r.created_at)));
  const unknown = applied.filter((r) => !known.has(r.hash)).length;
  const missing = expected.filter((m) => m.when <= newest && !have.has(m.hash)).map((m) => m.tag);
  if (unknown === 0 && missing.length === 0) return { ok: true };
  return { ok: false, unknown, missing, applied: applied.length, expected: expected.length };
}

/**
 * The local (PGlite) database. Same steps as createDb in apps/api: open the folder, run the migrations.
 * The version check sits in between, so the folder is opened only once and nothing is changed
 * in a database that belongs to a different version.
 */
async function openLocalDatabase(dir) {
  await mkdir(path.dirname(dir), { recursive: true });
  await clearStaleLock(dir);
  status("Opening the database...");
  const client = new PGlite(dir);
  try {
    await client.waitReady;
    const verdict = await inspectMigrations(client);
    if (!verdict.ok) {
      await client.close();
      return { mismatch: verdict };
    }
    status("Updating the database...");
    const db = drizzlePglite(client, { schema });
    await migratePglite(db, { migrationsFolder: migrationsDir });
    return { handle: { db, close: () => client.close() } };
  } catch (err) {
    try { await client.close(); } catch { /* the original error matters more */ }
    throw err;
  }
}

let config;
try {
  config = loadConfig();
} catch (err) {
  fail("The Phrenia settings are not valid.", err);
}

let handle;
if (config) {
  try {
    if (!config.databaseUrl && config.devDbDir) {
      const opened = await openLocalDatabase(config.devDbDir);
      handle = opened.handle;
      if (opened.mismatch) {
        const v = opened.mismatch;
        fail(
          "The local database was made by a different version of Phrenia.",
          `${v.applied} migrations recorded, this build expects ${v.expected}; not part of this build: ${v.unknown}; missing from the database: ${v.missing.join(", ") || "none"}`,
          "schema-mismatch",
        );
      }
    } else {
      status("Opening the database...");
      handle = await createDb({ databaseUrl: config.databaseUrl, devDbDir: config.devDbDir });
    }
  } catch (err) {
    fail(`The database could not start (folder: ${config.devDbDir || "memory"}).`, err);
  }
}

let server;
if (handle) {
  const api = createApp({ db: handle.db, auth: createAuth(handle.db, config), config });
  const web = createStaticHandler(webRoot);
  const handler = (req) => {
    const { pathname } = new URL(req.url);
    if (pathname === "/__phrenia-desktop") return Response.json({ app: "phrenia-desktop", launch: process.env.PHRENIA_LAUNCH_ID ?? null });
    return pathname.startsWith("/api/") || pathname === "/health" ? api.fetch(req) : web(req);
  };

  server = serve({ fetch: handler, port: config.port, hostname: "127.0.0.1" }, (info) => {
    const where = config.databaseUrl ? "Postgres" : `local database (${config.devDbDir || "memory"})`;
    console.log(`phrenia desktop api on http://127.0.0.1:${info.port} using ${where}`);
    console.log(`PHRENIA_READY ${JSON.stringify({ port: info.port })}`);
    send({ type: "ready", port: info.port });
  });
  server.on("error", (err) => {
    fail(err?.code === "EADDRINUSE" ? `Port ${config.port} is already in use.` : "The local server could not start.", err);
  });
}

// Close the database before exiting so its folder is not left locked for the next start.
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  try { server?.close(); server?.closeAllConnections?.(); } catch { /* already closed */ }
  try { await handle?.close(); } catch (err) { console.error("closing the database failed", err); }
  process.exit(code);
}
parent?.on("message", (event) => { if (event?.data?.type === "shutdown") void stop(0); });
for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(signal, () => void stop(0));
// Lets scripts (the smoke test) shut it down cleanly on every OS by closing its stdin.
if (process.env.PHRENIA_STOP_ON_STDIN_CLOSE === "1") {
  process.stdin.resume();
  process.stdin.on("end", () => void stop(0));
  process.stdin.on("close", () => void stop(0));
}
process.on("unhandledRejection", (err) => console.error("unhandled rejection", err));
