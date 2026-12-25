import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { sha256Hex } from "../lib/crypto";
import type { AppEnv, AuthUser } from "../types";

export const SESSION_COOKIE_NAME = "qr_session";

interface SessionUserRow extends AuthUser {
  expires_at: string;
}

export const csrfCheck = createMiddleware<AppEnv>(async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }

  const origin = c.req.header("Origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      const reqUrl = new URL(c.req.url);
      if (originUrl.origin !== reqUrl.origin) {
        return c.json({ error: "Cross-origin request forbidden" }, 403);
      }
    } catch {
      return c.json({ error: "Invalid Origin header" }, 403);
    }
  }

  return next();
});

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ error: "Authentication required" }, 401);
  }

  const tokenHash = await sha256Hex(token);
  const nowIso = new Date().toISOString();

  const row = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.created_at, s.expires_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?
     LIMIT 1`,
  )
    .bind(tokenHash, nowIso)
    .first<SessionUserRow>();

  if (!row) {
    return c.json({ error: "Session expired or invalid" }, 401);
  }

  c.set("user", {
    id: row.id,
    email: row.email,
    name: row.name,
    created_at: row.created_at,
  });
  c.set("sessionTokenHash", tokenHash);

  return next();
});
