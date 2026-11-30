export interface Config {
  port: number;
  /** Address people use in the browser. Sign-in cookies and OAuth callbacks are built from it. */
  publicUrl: string;
  databaseUrl?: string;
  /** Folder for the in-process development database. Empty means in memory. */
  devDbDir?: string;
  authSecret: string;
  google?: { clientId: string; clientSecret: string };
  production: boolean;
}

const DEV_SECRET = "dev-only-secret-change-me-dev-only-secret-0000";

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const production = env.NODE_ENV === "production";
  const authSecret = env.BETTER_AUTH_SECRET ?? (production ? "" : DEV_SECRET);
  if (production && authSecret.length < 32) throw new Error("BETTER_AUTH_SECRET must be set (32+ characters) in production");
  const googleId = env.GOOGLE_CLIENT_ID;
  const googleSecret = env.GOOGLE_CLIENT_SECRET;
  return {
    port: Number(env.PORT ?? 8787),
    publicUrl: env.PUBLIC_URL ?? "http://localhost:5173",
    databaseUrl: env.DATABASE_URL || undefined,
    devDbDir: env.DEV_DB_DIR ?? ".pglite",
    authSecret,
    google: googleId && googleSecret ? { clientId: googleId, clientSecret: googleSecret } : undefined,
    production,
  };
}
