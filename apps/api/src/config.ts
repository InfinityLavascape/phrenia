import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Config {
  port: number;
  /** Address people use in the browser for redirects and trusted origins. */
  publicUrl: string;
  apiUrl: string;
  databaseUrl?: string;
  /** Folder for the in-process development database. */
  devDbDir?: string;
  authSecret: string;
  google?: { clientId: string; clientSecret: string };
  geminiApiKey?: string;
  canvas?: { instanceUrl: string; clientId: string; clientSecret: string };
  integrationEncryptionKey?: string;
  integrationEncryptionKeyId: string;
  integrationEncryptionKeyRing: Record<string, string>;
  production: boolean;
}

const DEV_SECRET = "dev-only-secret-change-me-dev-only-secret-0000";

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const production = env.NODE_ENV === "production";
  const authSecret = env.BETTER_AUTH_SECRET ?? (production ? "" : DEV_SECRET);
  if (production && authSecret.length < 32) throw new Error("BETTER_AUTH_SECRET must be set (32+ characters) in production");
  const googleId = env.GOOGLE_CLIENT_ID;
  const googleSecret = env.GOOGLE_CLIENT_SECRET;
  const port = Number(env.PORT ?? 8787);
  const canvasInstanceUrl = env.CANVAS_INSTANCE_URL;
  const canvasClientId = env.CANVAS_CLIENT_ID;
  const canvasClientSecret = env.CANVAS_CLIENT_SECRET;
  const integrationEncryptionKeyId = env.INTEGRATION_ENCRYPTION_KEY_ID ?? "local-v1";
  const parsedKeyRing: unknown = env.INTEGRATION_ENCRYPTION_KEYRING
    ? JSON.parse(env.INTEGRATION_ENCRYPTION_KEYRING)
    : {};
  if (!parsedKeyRing || typeof parsedKeyRing !== "object" || Array.isArray(parsedKeyRing)) {
    throw new Error("INTEGRATION_ENCRYPTION_KEYRING must be a JSON object of key IDs and keys");
  }
  const integrationEncryptionKeyRing = parsedKeyRing as Record<string, string>;
  if (env.INTEGRATION_ENCRYPTION_KEY) {
    integrationEncryptionKeyRing[integrationEncryptionKeyId] = env.INTEGRATION_ENCRYPTION_KEY;
  }
  for (const [keyId, key] of Object.entries(integrationEncryptionKeyRing)) {
    if (!keyId.trim() || !/^[\da-f]{64}$/i.test(key)) {
      throw new Error("Integration encryption keys must have a nonempty ID and 64 hexadecimal characters");
    }
  }
  const devDbRoot = env.LOCALAPPDATA ?? env.XDG_DATA_HOME ??
    (env.HOME ? join(env.HOME, ".local", "share") : tmpdir());
  return {
    port,
    publicUrl: env.PUBLIC_URL ?? "http://localhost:5173",
    apiUrl: env.PUBLIC_API_URL ?? `http://localhost:${port}`,
    databaseUrl: env.DATABASE_URL || undefined,
    devDbDir: env.DEV_DB_DIR ?? join(devDbRoot, "Phrenia", "dev-db"),
    authSecret,
    google: googleId && googleSecret ? { clientId: googleId, clientSecret: googleSecret } : undefined,
    geminiApiKey: env.GEMINI_API_KEY,
    canvas: canvasInstanceUrl && canvasClientId && canvasClientSecret
      ? { instanceUrl: canvasInstanceUrl, clientId: canvasClientId, clientSecret: canvasClientSecret }
      : undefined,
    integrationEncryptionKey: env.INTEGRATION_ENCRYPTION_KEY,
    integrationEncryptionKeyId,
    integrationEncryptionKeyRing,
    production,
  };
}
