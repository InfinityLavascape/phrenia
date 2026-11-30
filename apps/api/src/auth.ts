import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Config } from "./config";
import { account, session, user, verification } from "./db/schema";
import type { Db } from "./db";

/** Phrenia accounts use email and password. Google sign-in turns on when its keys are set. */
export function createAuth(db: Db, cfg: Config) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema: { user, session, account, verification } }),
    secret: cfg.authSecret,
    baseURL: cfg.publicUrl,
    trustedOrigins: trustedOrigins(cfg),
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
    socialProviders: cfg.google ? { google: cfg.google } : {},
  });
}
export type Auth = ReturnType<typeof createAuth>;

export const trustedOrigins = (cfg: Config) => [cfg.publicUrl, `http://localhost:${cfg.port}`];
