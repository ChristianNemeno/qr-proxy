import { Hono } from "hono";
import { generateSlug } from "../lib/crypto";
import {
  createLinkSchema,
  listStatusSchema,
  slugSchema,
  updateLinkSchema,
} from "../lib/validation";
import { requireAuth } from "../middleware/auth";
import type { AppEnv, LinkRow } from "../types";

export function serializeLink(row: LinkRow) {
  const isExpired =
    row.expires_at !== null && Date.parse(row.expires_at) <= Date.now();
  const status: "active" | "paused" | "expired" = !row.is_active
    ? "paused"
    : isExpired
      ? "expired"
      : "active";

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    target_url: row.target_url,
    is_active: row.is_active === 1,
    expires_at: row.expires_at,
    status,
    scan_count: row.scan_count,
    last_scanned_at: row.last_scanned_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function isSlugUniqueError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes("UNIQUE constraint failed") && msg.includes("links.slug");
}

export const linksRoutes = new Hono<AppEnv>();

linksRoutes.use("*", requireAuth);

linksRoutes.get("/", async (c) => {
  const user = c.get("user");
  const q = (c.req.query("q") ?? "").trim().toLowerCase();
  const statusParam = listStatusSchema.safeParse(c.req.query("status") ?? "all");
  const statusFilter = statusParam.success ? statusParam.data : "all";

  const conditions: string[] = ["user_id = ?"];
  const params: (string | number)[] = [user.id];

  if (q.length > 0) {
    conditions.push(
      "(LOWER(title) LIKE ? OR LOWER(slug) LIKE ? OR LOWER(target_url) LIKE ?)",
    );
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const nowIso = new Date().toISOString();
  if (statusFilter === "paused") {
    conditions.push("is_active = 0");
  } else if (statusFilter === "expired") {
    conditions.push("is_active = 1 AND expires_at IS NOT NULL AND expires_at <= ?");
    params.push(nowIso);
  } else if (statusFilter === "active") {
    conditions.push("is_active = 1 AND (expires_at IS NULL OR expires_at > ?)");
    params.push(nowIso);
  }

  const sql = `SELECT * FROM links WHERE ${conditions.join(" AND ")} ORDER BY created_at DESC LIMIT 200`;
  const result = await c.env.DB.prepare(sql)
    .bind(...params)
    .all<LinkRow>();

  const summaryRow = await c.env.DB.prepare(
    `SELECT
       COUNT(*) AS total_links,
       SUM(CASE WHEN is_active = 1 AND (expires_at IS NULL OR expires_at > ?) THEN 1 ELSE 0 END) AS active_links,
       COALESCE(SUM(scan_count), 0) AS total_scans
     FROM links
     WHERE user_id = ?`,
  )
    .bind(nowIso, user.id)
    .first<{
      total_links: number;
      active_links: number | null;
      total_scans: number;
    }>();

  return c.json({
    links: result.results.map(serializeLink),
    summary: {
      total_links: summaryRow?.total_links ?? 0,
      active_links: summaryRow?.active_links ?? 0,
      total_scans: summaryRow?.total_scans ?? 0,
    },
  });
});

// Must remain above /:id
linksRoutes.get("/check-slug", async (c) => {
  const raw = c.req.query("slug") ?? "";
  const excludeId = c.req.query("excludeId") ?? "";

  const parsed = slugSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({
      slug: raw.trim().toLowerCase(),
      available: false,
      valid: false,
      reason: parsed.error.issues[0]?.message ?? "Invalid slug",
    });
  }

  const slug = parsed.data;
  const existing = excludeId
    ? await c.env.DB.prepare(
        `SELECT id FROM links WHERE slug = ? AND id != ? LIMIT 1`,
      )
        .bind(slug, excludeId)
        .first<{ id: string }>()
    : await c.env.DB.prepare(`SELECT id FROM links WHERE slug = ? LIMIT 1`)
        .bind(slug)
        .first<{ id: string }>();

  return c.json({
    slug,
    valid: true,
    available: !existing,
    reason: existing ? "This slug is already taken" : null,
  });
});

linksRoutes.post("/", async (c) => {
  const user = c.get("user");
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = createLinkSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid link input" },
      400,
    );
  }

  const { title, target_url, is_active } = parsed.data;
  const expiresAt =
    parsed.data.expires_at === undefined || parsed.data.expires_at === null
      ? null
      : new Date(parsed.data.expires_at).toISOString();
  const customSlug = parsed.data.slug;
  const nowIso = new Date().toISOString();
  const id = crypto.randomUUID();

  const maxAttempts = customSlug ? 1 : 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const slug = customSlug ?? generateSlug(7);
    try {
      await c.env.DB.prepare(
        `INSERT INTO links
           (id, user_id, slug, title, target_url, is_active, expires_at, scan_count, last_scanned_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`,
      )
        .bind(id, user.id, slug, title, target_url, is_active ? 1 : 0, expiresAt, nowIso, nowIso)
        .run();

      const created = await c.env.DB.prepare(
        `SELECT * FROM links WHERE id = ? AND user_id = ? LIMIT 1`,
      )
        .bind(id, user.id)
        .first<LinkRow>();

      if (!created) {
        throw new Error("Failed to reload created link");
      }

      return c.json({ link: serializeLink(created) }, 201);
    } catch (err) {
      if (isSlugUniqueError(err)) {
        if (customSlug) {
          return c.json({ error: "This slug is already taken" }, 409);
        }
        continue;
      }
      throw err;
    }
  }

  return c.json({ error: "Could not allocate a unique slug; please retry" }, 500);
});

linksRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const row = await c.env.DB.prepare(
    `SELECT * FROM links WHERE id = ? AND user_id = ? LIMIT 1`,
  )
    .bind(id, user.id)
    .first<LinkRow>();

  if (!row) {
    return c.json({ error: "Link not found" }, 404);
  }

  return c.json({ link: serializeLink(row) });
});

linksRoutes.patch("/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = updateLinkSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update input" },
      400,
    );
  }

  const existing = await c.env.DB.prepare(
    `SELECT * FROM links WHERE id = ? AND user_id = ? LIMIT 1`,
  )
    .bind(id, user.id)
    .first<LinkRow>();

  if (!existing) {
    return c.json({ error: "Link not found" }, 404);
  }

  const updates: string[] = [];
  const params: (string | number | null)[] = [];

  if (parsed.data.title !== undefined) {
    updates.push("title = ?");
    params.push(parsed.data.title);
  }
  if (parsed.data.target_url !== undefined) {
    updates.push("target_url = ?");
    params.push(parsed.data.target_url);
  }
  if (parsed.data.slug !== undefined) {
    updates.push("slug = ?");
    params.push(parsed.data.slug);
  }
  if (parsed.data.is_active !== undefined) {
    updates.push("is_active = ?");
    params.push(parsed.data.is_active ? 1 : 0);
  }
  if (parsed.data.expires_at !== undefined) {
    updates.push("expires_at = ?");
    params.push(
      parsed.data.expires_at === null
        ? null
        : new Date(parsed.data.expires_at).toISOString(),
    );
  }

  updates.push("updated_at = ?");
  params.push(new Date().toISOString());
  params.push(id, user.id);

  try {
    await c.env.DB.prepare(
      `UPDATE links SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`,
    )
      .bind(...params)
      .run();
  } catch (err) {
    if (isSlugUniqueError(err)) {
      return c.json({ error: "This slug is already taken" }, 409);
    }
    throw err;
  }

  const updated = await c.env.DB.prepare(
    `SELECT * FROM links WHERE id = ? AND user_id = ? LIMIT 1`,
  )
    .bind(id, user.id)
    .first<LinkRow>();

  if (!updated) {
    return c.json({ error: "Link not found" }, 404);
  }

  return c.json({ link: serializeLink(updated) });
});

linksRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");

  const result = await c.env.DB.prepare(
    `DELETE FROM links WHERE id = ? AND user_id = ?`,
  )
    .bind(id, user.id)
    .run();

  if ((result.meta.changes ?? 0) === 0) {
    return c.json({ error: "Link not found" }, 404);
  }

  return c.json({ ok: true });
});
