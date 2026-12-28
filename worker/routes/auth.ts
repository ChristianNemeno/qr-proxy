import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import {
  generateSessionToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "../lib/crypto";
import { loginSchema, signupSchema } from "../lib/validation";
import { requireAuth, SESSION_COOKIE_NAME } from "../middleware/auth";
import type { AppEnv } from "../types";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

interface UserAuthRow {
  id: string;
  email: string;
  name: string | null;
  password_hash: string;
  created_at: string;
}

function isSecureRequest(requestUrl: string): boolean {
  try {
    return new URL(requestUrl).protocol === "https:";
  } catch {
    return true;
  }
}

async function createSession(
  db: D1Database,
  userId: string,
): Promise<{ token: string; expiresAt: string }> {
  const token = generateSessionToken();
  const tokenHash = await sha256Hex(token);
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  await db
    .prepare(
      `INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(tokenHash, userId, expiresAt, createdAt)
    .run();

  return { token, expiresAt };
}

export const authRoutes = new Hono<AppEnv>();

authRoutes.post("/signup", async (c) => {
  if (c.env.ALLOW_SIGNUP !== "true") {
    return c.json({ error: "Public signup is currently disabled" }, 403);
  }

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid signup input" },
      400,
    );
  }

  const { email, password, name } = parsed.data;
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const createdAt = new Date().toISOString();

  try {
    await c.env.DB.prepare(
      `INSERT INTO users (id, email, name, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(userId, email, name, passwordHash, createdAt)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("UNIQUE constraint failed") && msg.includes("users.email")) {
      return c.json({ error: "An account with this email already exists" }, 409);
    }
    throw err;
  }

  const { token } = await createSession(c.env.DB, userId);
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(c.req.url),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  return c.json(
    {
      user: {
        id: userId,
        email,
        name,
        created_at: createdAt,
      },
    },
    201,
  );
});

authRoutes.post("/login", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid login input" },
      400,
    );
  }

  const { email, password } = parsed.data;
  const user = await c.env.DB.prepare(
    `SELECT id, email, name, password_hash, created_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
  )
    .bind(email)
    .first<UserAuthRow>();

  if (!user) {
    return c.json({ error: "Invalid email or password" }, 401);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    return c.json({ error: "Invalid email or password" }, 401);
  }

  const { token } = await createSession(c.env.DB, user.id);
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(c.req.url),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  return c.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      created_at: user.created_at,
    },
  });
});

authRoutes.post("/logout", async (c) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await c.env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`)
      .bind(tokenHash)
      .run();
  }

  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(c.req.url),
  });

  return c.json({ ok: true });
});

authRoutes.get("/me", requireAuth, (c) => {
  return c.json({ user: c.get("user") });
});
