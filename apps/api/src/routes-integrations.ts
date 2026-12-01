import { randomBytes } from "node:crypto";
import { and, eq, lt, sql } from "drizzle-orm";
import { Hono } from "hono";
import { CanvasSettingsInput } from "@phrenia/shared";
import { loadProject } from "./access";
import { can } from "./authz";
import type { Config } from "./config";
import type { Db } from "./db";
import { integrationConnections, integrationOAuthStates, integrationSyncRuns } from "./db/schema";
import { problem, type AppEnv } from "./http";
import { decryptSecret, encryptSecret, type EncryptedSecret } from "./integrations/crypto";
import { CanvasApiError, CanvasClient } from "./integrations/canvas";
import { syncCanvas } from "./integrations/canvas-sync";
import { uuidv7 } from "./ids";

type OAuthToken = { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };

function decodeToken(ciphertext: string, config: Config): string {
  const parsed = JSON.parse(ciphertext) as EncryptedSecret;
  const key = config.integrationEncryptionKeyRing[parsed.keyId];
  if (!key) throw new Error(`Integration encryption key ${parsed.keyId} is not configured`);
  return decryptSecret(parsed, key);
}

function encodeToken(token: string, config: Config): string {
  if (!config.integrationEncryptionKey) throw new Error("Integration encryption is not configured");
  return JSON.stringify(encryptSecret(token, config.integrationEncryptionKey, config.integrationEncryptionKeyId));
}

function callbackUrl(config: Config): string {
  return new URL("/api/v1/integrations/canvas/callback", config.apiUrl).toString();
}

function integrationsUrl(config: Config, error?: string): string {
  const url = new URL("/", config.publicUrl);
  url.hash = "/integrations";
  if (error) url.searchParams.set("integrationError", error);
  return url.toString();
}

function validCanvasInstance(instanceUrl: string): URL {
  const url = new URL(instanceUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Canvas instance URL must be an HTTPS origin without credentials or a custom port");
  }
  return url;
}

async function exchangeCanvasToken(
  config: Config,
  fields: Record<string, string>,
): Promise<{ response: Response; token: OAuthToken | null }> {
  const endpoint = new URL("/login/oauth2/token", validCanvasInstance(config.canvas!.instanceUrl));
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(fields),
  });
  if (!response.ok) return { response, token: null };
  const token = await response.json() as OAuthToken;
  if (!token.access_token) throw new Error("Canvas OAuth returned no access token");
  return { response, token };
}

async function currentAccessToken(db: Db, config: Config, connection: typeof integrationConnections.$inferSelect) {
  if (!config.integrationEncryptionKey || !config.canvas) throw new Error("Canvas integration is not configured");
  const accessToken = connection.accessToken ? decodeToken(connection.accessToken, config) : null;
  if (!connection.tokenExpiresAt || connection.tokenExpiresAt.getTime() > Date.now() + 60_000) {
    if (!accessToken) throw new Error("Canvas access token is missing");
    return accessToken;
  }
  if (!connection.refreshToken) {
    await db.update(integrationConnections).set({
      status: "needs_reauthorization", lastError: "Canvas authorization expired",
      version: connection.version + 1, updatedAt: new Date(),
    }).where(eq(integrationConnections.id, connection.id));
    throw new CanvasApiError("Canvas authorization expired", 401);
  }

  const refreshToken = decodeToken(connection.refreshToken, config);
  const { response, token } = await exchangeCanvasToken(config, {
    grant_type: "refresh_token",
    client_id: config.canvas.clientId,
    client_secret: config.canvas.clientSecret,
    refresh_token: refreshToken,
  });
  if (!token) {
    if (response.status === 400 || response.status === 401) {
      await db.update(integrationConnections).set({
        status: "needs_reauthorization", lastError: "Canvas authorization expired",
        version: connection.version + 1, updatedAt: new Date(),
      }).where(eq(integrationConnections.id, connection.id));
    }
    throw new CanvasApiError(`Canvas token refresh failed (${response.status})`, response.status);
  }
  const expiry = typeof token.expires_in === "number" ? new Date(Date.now() + token.expires_in * 1000) : null;
  await db.update(integrationConnections).set({
    accessToken: encodeToken(token.access_token, config),
    refreshToken: encodeToken(token.refresh_token ?? refreshToken, config),
    tokenExpiresAt: expiry, scopes: token.scope?.split(" ") ?? connection.scopes,
    status: "connected", lastError: null, version: connection.version + 1, updatedAt: new Date(),
  }).where(eq(integrationConnections.id, connection.id));
  return token.access_token;
}

export function registerIntegrationRoutes(app: Hono<AppEnv>, db: Db, config: Config) {
  const findProject = (userId: string, projectId: string) => loadProject(db, userId, projectId);

  app.get("/api/v1/projects/:id/integrations", async (c) => {
    const found = await findProject(c.get("user").id, c.req.param("id"));
    if (!found || !can(found.role, "integration:read")) return problem(c, 404, "Project not found");
    const rows = await db.select().from(integrationConnections).where(and(
      eq(integrationConnections.projectId, found.project.id),
      eq(integrationConnections.ownerId, c.get("user").id),
    ));
    const byProvider = new Map(rows.map((row) => [row.provider, row]));
    return c.json(["canvas", "google-docs", "wakatime"].map((provider) => {
      const row = byProvider.get(provider as "canvas" | "google-docs" | "wakatime");
      return {
        provider,
        status: row?.status ?? "disconnected",
        configured: provider === "canvas" ? !!(config.canvas && config.integrationEncryptionKey) : false,
        lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
        lastError: row?.lastError ?? null,
        version: row?.version ?? null,
        settings: row?.settings ?? {},
      };
    }));
  });

  app.post("/api/v1/projects/:id/integrations/canvas/connect", async (c) => {
    const found = await findProject(c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "integration:manage")) return problem(c, 403, "Your role cannot manage integrations");
    if (!config.canvas || !config.integrationEncryptionKey) {
      return problem(c, 503, "Canvas is not configured", "Set Canvas OAuth credentials and an integration encryption key on the server");
    }
    let instance: URL;
    try { instance = validCanvasInstance(config.canvas.instanceUrl); }
    catch (error) {
      return problem(c, 503, "Canvas configuration is invalid", error instanceof Error ? error.message : "Check the configured instance URL");
    }

    const state = randomBytes(32).toString("base64url");
    await db.delete(integrationOAuthStates).where(lt(integrationOAuthStates.expiresAt, new Date()));
    await db.insert(integrationOAuthStates).values({
      state, projectId: found.project.id, userId: c.get("user").id, provider: "canvas",
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });
    const authorization = new URL("/login/oauth2/auth", instance);
    authorization.search = new URLSearchParams({
      client_id: config.canvas.clientId,
      response_type: "code",
      redirect_uri: callbackUrl(config),
      state,
      scope: [
        "url:GET|/api/v1/courses",
        "url:GET|/api/v1/courses/:course_id/assignments",
        "url:GET|/api/v1/courses/:course_id/quizzes",
      ].join(" "),
    }).toString();
    return c.json({ authorizationUrl: authorization.toString() });
  });

  app.get("/api/v1/integrations/canvas/callback", async (c) => {
    const state = c.req.query("state");
    const code = c.req.query("code");
    if (!state) return c.redirect(integrationsUrl(config, "canvas_oauth"));
    const [savedState] = await db.select().from(integrationOAuthStates).where(eq(integrationOAuthStates.state, state)).limit(1);
    await db.delete(integrationOAuthStates).where(eq(integrationOAuthStates.state, state));
    if (!savedState || savedState.userId !== c.get("user").id || savedState.expiresAt.getTime() < Date.now()) {
      return c.redirect(integrationsUrl(config, "canvas_state"));
    }
    if (!code) return c.redirect(integrationsUrl(config, "canvas_oauth"));
    const found = await findProject(savedState.userId, savedState.projectId);
    if (!found || !can(found.role, "integration:manage")) return c.redirect(integrationsUrl(config, "canvas_access"));
    if (!config.canvas || !config.integrationEncryptionKey) {
      return c.redirect(integrationsUrl(config, "canvas_not_configured"));
    }
    const { token } = await exchangeCanvasToken(config, {
      grant_type: "authorization_code",
      client_id: config.canvas.clientId,
      client_secret: config.canvas.clientSecret,
      redirect_uri: callbackUrl(config),
      code,
    });
    if (!token) return c.redirect(integrationsUrl(config, "canvas_oauth"));

    const now = new Date();
    await db.insert(integrationConnections).values({
      id: uuidv7(),
      projectId: savedState.projectId,
      ownerId: savedState.userId,
      provider: "canvas",
      status: "connected",
      scopes: token.scope?.split(" ") ?? [],
      accessToken: encodeToken(token.access_token, config),
      refreshToken: token.refresh_token ? encodeToken(token.refresh_token, config) : null,
      tokenExpiresAt: typeof token.expires_in === "number" ? new Date(now.getTime() + token.expires_in * 1000) : null,
      settings: { selectedCourseIds: [], deadlineRule: "ask" },
      lastError: null,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: [integrationConnections.projectId, integrationConnections.ownerId, integrationConnections.provider],
      set: {
        status: "connected", scopes: token.scope?.split(" ") ?? [],
        accessToken: encodeToken(token.access_token, config),
        refreshToken: token.refresh_token ? encodeToken(token.refresh_token, config) : null,
        tokenExpiresAt: typeof token.expires_in === "number" ? new Date(now.getTime() + token.expires_in * 1000) : null,
        lastError: null, version: sql`${integrationConnections.version} + 1`, updatedAt: now,
      },
    });
    return c.redirect(integrationsUrl(config));
  });

  app.get("/api/v1/projects/:id/integrations/canvas/courses", async (c) => {
    const found = await findProject(c.get("user").id, c.req.param("id"));
    if (!found || !can(found.role, "integration:read")) return problem(c, 404, "Project not found");
    const [connection] = await db.select().from(integrationConnections).where(and(
      eq(integrationConnections.projectId, found.project.id), eq(integrationConnections.ownerId, c.get("user").id),
      eq(integrationConnections.provider, "canvas"), eq(integrationConnections.status, "connected"),
    )).limit(1);
    if (!connection) return problem(c, 409, "Connect Canvas before loading courses");
    if (!config.canvas || !config.integrationEncryptionKey) {
      return problem(c, 503, "Canvas is not configured", "Set Canvas OAuth credentials and an integration encryption key on the server");
    }
    try {
      const token = await currentAccessToken(db, config, connection);
      const courses = await new CanvasClient(config.canvas.instanceUrl, token).listCourses();
      return c.json(courses.map((course) => ({
        id: course.id,
        name: course.name,
        workflowState: typeof course.workflow_state === "string" ? course.workflow_state : null,
      })));
    } catch (error) {
      if (error instanceof CanvasApiError && error.status === 401) {
        await db.update(integrationConnections).set({
          status: "needs_reauthorization", lastError: "Canvas authorization expired",
          version: connection.version + 1, updatedAt: new Date(),
        }).where(eq(integrationConnections.id, connection.id));
        return problem(c, 409, "Canvas needs reauthorization", "Reconnect this account to load courses");
      }
      if (error instanceof CanvasApiError) return problem(c, 502, "Canvas request failed", error.message);
      if (error instanceof TypeError) return problem(c, 502, "Canvas is unreachable", "Check the Canvas instance and try again");
      throw error;
    }
  });

  app.post("/api/v1/projects/:id/integrations/canvas/sync", async (c) => {
    const found = await findProject(c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "integration:manage")) return problem(c, 403, "Your role cannot sync integrations");
    const [connection] = await db.select().from(integrationConnections).where(and(
      eq(integrationConnections.projectId, found.project.id),
      eq(integrationConnections.ownerId, c.get("user").id),
      eq(integrationConnections.provider, "canvas"),
      eq(integrationConnections.status, "connected"),
    )).limit(1);
    if (!connection) return problem(c, 409, "Connect Canvas before syncing");
    const idempotencyKey = c.req.header("idempotency-key")?.trim();
    if (!idempotencyKey) return problem(c, 428, "Idempotency-Key required", "Send a unique key for this sync");
    if (idempotencyKey.length > 200) return problem(c, 400, "Invalid Idempotency-Key", "Use 200 characters or fewer");
    const settings = CanvasSettingsInput.safeParse(connection.settings);
    if (!settings.success) return problem(c, 409, "Canvas settings are invalid", "Reconnect Canvas to reset the course selection");
    if (!config.canvas || !config.integrationEncryptionKey) {
      return problem(c, 503, "Canvas is not configured", "Set Canvas OAuth credentials and an integration encryption key on the server");
    }

    const runId = uuidv7();
    const startedAt = new Date();
    const [startedRun] = await db.insert(integrationSyncRuns).values({
      id: runId, connectionId: connection.id, idempotencyKey, status: "running", startedAt,
    }).onConflictDoNothing().returning({ id: integrationSyncRuns.id });
    if (!startedRun) {
      const [existing] = await db.select().from(integrationSyncRuns).where(and(
        eq(integrationSyncRuns.connectionId, connection.id),
        eq(integrationSyncRuns.idempotencyKey, idempotencyKey),
      )).limit(1);
      if (!existing) throw new Error("Canvas sync idempotency record could not be loaded");
      if (existing.status === "running") return problem(c, 409, "Canvas sync is already running");
      if (existing.status === "failed") return problem(c, 502, "Canvas sync failed", existing.error ?? "Retry with a new Idempotency-Key");
      return c.json({
        id: existing.id, objectsSeen: existing.objectsSeen, objectsCreated: existing.objectsCreated,
        objectsUpdated: existing.objectsUpdated, missing: existing.objectsMissing,
        startedAt: existing.startedAt.toISOString(), completedAt: existing.completedAt?.toISOString() ?? null,
      });
    }
    try {
      const token = await currentAccessToken(db, config, connection);
      const result = await syncCanvas(db, {
        connectionId: connection.id,
        projectId: found.project.id,
        userId: c.get("user").id,
        settings: settings.data,
        client: new CanvasClient(config.canvas.instanceUrl, token),
      });
      const completedAt = new Date();
      await db.transaction(async (tx) => {
        await tx.update(integrationSyncRuns).set({
          status: "completed", objectsSeen: result.objectsSeen,
          objectsCreated: result.objectsCreated, objectsUpdated: result.objectsUpdated,
          objectsMissing: result.missing,
          completedAt,
        }).where(eq(integrationSyncRuns.id, runId));
        await tx.update(integrationConnections).set({
          lastSyncAt: completedAt, lastError: null,
        }).where(eq(integrationConnections.id, connection.id));
      });
      return c.json({ id: runId, ...result, startedAt: startedAt.toISOString(), completedAt: completedAt.toISOString() });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Canvas sync failed";
      await db.transaction(async (tx) => {
        await tx.update(integrationSyncRuns).set({
          status: "failed", error: detail, completedAt: new Date(),
        }).where(eq(integrationSyncRuns.id, runId));
        await tx.update(integrationConnections).set({
          ...(error instanceof CanvasApiError && error.status === 401
            ? { status: "needs_reauthorization" as const, version: connection.version + 1 }
            : {}),
          lastError: detail,
          updatedAt: new Date(),
        }).where(eq(integrationConnections.id, connection.id));
      });
      if (error instanceof CanvasApiError && error.status === 401) {
        return problem(c, 409, "Canvas needs reauthorization", "Reconnect this account before syncing again");
      }
      if (error instanceof CanvasApiError) return problem(c, 502, "Canvas request failed", error.message);
      if (error instanceof TypeError) return problem(c, 502, "Canvas is unreachable", "Check the Canvas instance and try again");
      throw error;
    }
  });

  app.put("/api/v1/projects/:id/integrations/canvas/settings", async (c) => {
    const found = await findProject(c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "integration:manage")) return problem(c, 403, "Your role cannot manage integrations");
    const parsed = CanvasSettingsInput.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return problem(c, 400, "Invalid Canvas settings", parsed.error.issues[0]?.message);
    const [connection] = await db.select().from(integrationConnections).where(and(
      eq(integrationConnections.projectId, found.project.id), eq(integrationConnections.ownerId, c.get("user").id),
      eq(integrationConnections.provider, "canvas"), eq(integrationConnections.status, "connected"),
    )).limit(1);
    if (!connection) return problem(c, 409, "Connect Canvas before choosing courses");
    const ifMatch = c.req.header("if-match")?.replace(/"/g, "");
    if (!ifMatch) return problem(c, 428, "If-Match header required", "Send the integration settings version");
    if (Number(ifMatch) !== connection.version) {
      return problem(c, 412, "Integration settings changed", "Reload and try again", {
        current: { settings: connection.settings, version: connection.version },
      });
    }
    const [updated] = await db.update(integrationConnections).set({
      settings: parsed.data, version: connection.version + 1, updatedAt: new Date(),
    }).where(and(
      eq(integrationConnections.id, connection.id),
      eq(integrationConnections.version, connection.version),
    )).returning({ version: integrationConnections.version });
    if (!updated) return problem(c, 412, "Integration settings changed", "Reload and try again");
    return c.json({ settings: parsed.data, version: updated.version }, 200, { etag: `"${updated.version}"` });
  });

  app.delete("/api/v1/projects/:id/integrations/canvas", async (c) => {
    const found = await findProject(c.get("user").id, c.req.param("id"));
    if (!found) return problem(c, 404, "Project not found");
    if (!can(found.role, "integration:manage")) return problem(c, 403, "Your role cannot manage integrations");
    const [connection] = await db.select().from(integrationConnections).where(and(
      eq(integrationConnections.projectId, found.project.id), eq(integrationConnections.ownerId, c.get("user").id),
      eq(integrationConnections.provider, "canvas"),
    )).limit(1);
    if (!connection) return c.body(null, 204);
    const ifMatch = c.req.header("if-match")?.replace(/"/g, "");
    if (!ifMatch) return problem(c, 428, "If-Match header required", "Send the integration version");
    if (Number(ifMatch) !== connection.version) {
      return problem(c, 412, "Integration changed", "Reload and try again", { currentVersion: connection.version });
    }
    if (!config.canvas || !config.integrationEncryptionKey) {
      return problem(c, 503, "Canvas is not configured", "The connection cannot be revoked until Canvas credentials are restored");
    }

    let token: string;
    try {
      token = await currentAccessToken(db, config, connection);
    } catch (error) {
      if (!(error instanceof CanvasApiError) || error.status !== 401) throw error;
      const [current] = await db.select().from(integrationConnections).where(eq(integrationConnections.id, connection.id)).limit(1);
      if (!current) return c.body(null, 204);
      const [cleared] = await db.update(integrationConnections).set({
        status: "disconnected", accessToken: null, refreshToken: null, tokenExpiresAt: null,
        lastError: null, version: current.version + 1, updatedAt: new Date(),
      }).where(and(
        eq(integrationConnections.id, current.id),
        eq(integrationConnections.version, current.version),
      )).returning({ id: integrationConnections.id });
      if (!cleared) return problem(c, 412, "Integration changed", "Reload and try again");
      return c.body(null, 204);
    }
    const [current] = await db.select().from(integrationConnections).where(eq(integrationConnections.id, connection.id)).limit(1);
    if (!current) return c.body(null, 204);
    try {
      const response = await fetch(new URL("/login/oauth2/token", config.canvas.instanceUrl), {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      });
      if (!response.ok && response.status !== 401) {
        return problem(c, 502, "Canvas token revocation failed", `Canvas returned ${response.status}; the connection is still stored`);
      }
    } catch (error) {
      if (error instanceof TypeError) return problem(c, 502, "Canvas is unreachable", "The connection remains stored; try revoking it again");
      throw error;
    }
    const [updated] = await db.update(integrationConnections).set({
      status: "disconnected", accessToken: null, refreshToken: null, tokenExpiresAt: null,
      lastError: null, version: current.version + 1, updatedAt: new Date(),
    }).where(and(
      eq(integrationConnections.id, current.id),
      eq(integrationConnections.version, current.version),
    )).returning({ id: integrationConnections.id });
    if (!updated) return problem(c, 412, "Integration changed", "Reload and try again");
    return c.body(null, 204);
  });
}
