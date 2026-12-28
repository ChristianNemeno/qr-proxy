import { Hono } from "hono";
import { analyticsRangeSchema } from "../lib/validation";
import { requireAuth } from "../middleware/auth";
import { serializeLink } from "./links";
import type { AppEnv, LinkRow } from "../types";

interface CountBucket {
  label: string;
  count: number;
}

interface DailyRow {
  day: string;
  count: number;
}

interface RecentScanRow {
  id: number;
  scanned_at: string;
  referrer: string | null;
  country: string | null;
  device_type: string;
  browser: string;
  os: string;
}

export const analyticsRoutes = new Hono<AppEnv>();

analyticsRoutes.use("*", requireAuth);

analyticsRoutes.get("/:id/analytics", async (c) => {
  const user = c.get("user");
  const id = c.req.param("id");
  const rangeParsed = analyticsRangeSchema.safeParse(c.req.query("range") ?? "30d");
  const range = rangeParsed.success ? rangeParsed.data : "30d";
  const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;

  const link = await c.env.DB.prepare(
    `SELECT * FROM links WHERE id = ? AND user_id = ? LIMIT 1`,
  )
    .bind(id, user.id)
    .first<LinkRow>();

  if (!link) {
    return c.json({ error: "Link not found" }, 404);
  }

  const now = new Date();
  const startDay = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)),
  );
  const sinceIso = startDay.toISOString();

  const [
    totalsRes,
    dailyRes,
    referrersRes,
    countriesRes,
    devicesRes,
    browsersRes,
    osRes,
    recentRes,
  ] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT
         COUNT(*) AS range_scans,
         SUM(CASE WHEN device_type != 'bot' THEN 1 ELSE 0 END) AS human_scans
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT substr(scanned_at, 1, 10) AS day, COUNT(*) AS count
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?
       GROUP BY day
       ORDER BY day ASC`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT COALESCE(NULLIF(referrer, ''), 'Direct') AS label, COUNT(*) AS count
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?
       GROUP BY label
       ORDER BY count DESC
       LIMIT 10`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT COALESCE(NULLIF(country, ''), 'Unknown') AS label, COUNT(*) AS count
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?
       GROUP BY label
       ORDER BY count DESC
       LIMIT 10`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT device_type AS label, COUNT(*) AS count
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?
       GROUP BY label
       ORDER BY count DESC`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT browser AS label, COUNT(*) AS count
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?
       GROUP BY label
       ORDER BY count DESC
       LIMIT 10`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT os AS label, COUNT(*) AS count
       FROM scans
       WHERE link_id = ? AND scanned_at >= ?
       GROUP BY label
       ORDER BY count DESC
       LIMIT 10`,
    ).bind(id, sinceIso),
    c.env.DB.prepare(
      `SELECT id, scanned_at, referrer, country, device_type, browser, os
       FROM scans
       WHERE link_id = ?
       ORDER BY scanned_at DESC
       LIMIT 50`,
    ).bind(id),
  ]);

  const totalsRow = (totalsRes.results[0] ?? {
    range_scans: 0,
    human_scans: 0,
  }) as { range_scans: number; human_scans: number | null };

  const allTimeHumanRow = await c.env.DB.prepare(
    `SELECT COUNT(*) AS count FROM scans WHERE link_id = ? AND device_type != 'bot'`,
  )
    .bind(id)
    .first<{ count: number }>();

  const dailyMap = new Map<string, number>();
  for (const row of dailyRes.results as unknown as DailyRow[]) {
    dailyMap.set(row.day, row.count);
  }

  const dailySeries: Array<{ date: string; count: number }> = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(startDay.getTime() + i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    dailySeries.push({ date: key, count: dailyMap.get(key) ?? 0 });
  }

  return c.json({
    link: serializeLink(link),
    range,
    totals: {
      all_time: link.scan_count,
      all_time_human: allTimeHumanRow?.count ?? 0,
      range_scans: totalsRow.range_scans ?? 0,
      range_human_scans: totalsRow.human_scans ?? 0,
      last_scanned_at: link.last_scanned_at,
    },
    daily: dailySeries,
    referrers: referrersRes.results as unknown as CountBucket[],
    countries: countriesRes.results as unknown as CountBucket[],
    devices: devicesRes.results as unknown as CountBucket[],
    browsers: browsersRes.results as unknown as CountBucket[],
    os: osRes.results as unknown as CountBucket[],
    recent: recentRes.results as unknown as RecentScanRow[],
  });
});
