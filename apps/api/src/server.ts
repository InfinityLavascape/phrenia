import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { loadConfig } from "./config";
import { createDb } from "./db";

try { process.loadEnvFile(".env"); } catch { /* no .env file, which is fine */ }

const config = loadConfig();
const { db } = await createDb({ databaseUrl: config.databaseUrl, devDbDir: config.devDbDir });
const app = createApp({ db, auth: createAuth(db, config), config });

serve({ fetch: app.fetch, port: config.port }, (info) => {
  const where = config.databaseUrl ? "Postgres" : `in-process Postgres (${config.devDbDir || "memory"})`;
  console.log(`phrenia api on http://localhost:${info.port} using ${where}${config.google ? ", Google sign-in on" : ""}`);
});
