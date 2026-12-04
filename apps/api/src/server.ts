import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { loadConfig } from "./config";
import { createDb } from "./db";

try { process.loadEnvFile(".env"); } catch { /* no .env file, which is fine */ }

const config = loadConfig();
const { db, close } = await createDb({ databaseUrl: config.databaseUrl, devDbDir: config.devDbDir }).catch((err: unknown) => {
  console.error("The database could not start.", err);
  if (!config.databaseUrl) {
    console.error(`Development database folder: ${config.devDbDir || "(memory)"}. If this keeps happening, stop other node processes, or set DEV_DB_DIR in apps/api/.env to a folder outside OneDrive.`);
  }
  process.exit(1);
});
const app = createApp({ db, auth: createAuth(db, config), config });

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
  const where = config.databaseUrl ? "Postgres" : `in-process Postgres (${config.devDbDir || "memory"})`;
  console.log(`phrenia api on http://localhost:${info.port} using ${where}${config.google ? ", Google sign-in on" : ""}`);
});

// Close the database before exiting so the development folder is not left locked for the next start.
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  server.close();
  void close().catch(() => {}).finally(() => process.exit(0));
};
for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"] as const) process.on(signal, stop);