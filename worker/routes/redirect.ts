import { Hono } from "hono";
import { renderStatusPage } from "../lib/html";
import { extractReferrerHost, parseUserAgent } from "../lib/ua";
import { isValidHttpUrl } from "../lib/validation";
import type { AppEnv, LinkRow } from "../types";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
};

type RedirectLinkRow = Pick<
  LinkRow,
  "id" | "slug" | "target_url" | "is_active" | "expires_at"
>;

export const redirectRoutes = new Hono<AppEnv>();

redirectRoutes.get("/:slug", async (c) => {
  const slug = c.req.param("slug").trim().toLowerCase();

  const link = await c.env.DB.prepare(
    `SELECT id, slug, target_url, is_active, expires_at
     FROM links
     WHERE slug = ?
     LIMIT 1`,
  )
    .bind(slug)
    .first<RedirectLinkRow>();

  if (!link) {
    return c.html(
      renderStatusPage({
        title: "QR Link Not Found",
        badge: "404 · Not Found",
        heading: "QR link not found",
        message: "This QR code does not match an active link or may have been deleted.",
      }),
      404,
      NO_STORE_HEADERS,
    );
  }

  if (!link.is_active) {
    return c.html(
      renderStatusPage({
        title: "QR Link Paused",
        badge: "Paused",
        heading: "This QR code is currently paused",
        message: "The owner has temporarily disabled this destination. Please try again later.",
      }),
      410,
      NO_STORE_HEADERS,
    );
  }

  if (link.expires_at && Date.parse(link.expires_at) <= Date.now()) {
    return c.html(
      renderStatusPage({
        title: "QR Link Expired",
        badge: "Expired",
        heading: "This QR code has expired",
        message: "This link is no longer active because its expiration date has passed.",
      }),
      410,
      NO_STORE_HEADERS,
    );
  }

  if (!isValidHttpUrl(link.target_url)) {
    console.error(
      JSON.stringify({
        message: "blocked unsafe redirect target",
        slug: link.slug,
        linkId: link.id,
      }),
    );
    return c.html(
      renderStatusPage({
        title: "Invalid Destination",
        badge: "Unavailable",
        heading: "Invalid redirect target",
        message: "This QR code destination is not a valid web URL.",
      }),
      400,
      NO_STORE_HEADERS,
    );
  }

  if (c.req.method === "GET") {
    const scannedAt = new Date().toISOString();
    const userAgentRaw = c.req.header("User-Agent") ?? "";
    const ua = parseUserAgent(userAgentRaw);
    const referrer = extractReferrerHost(c.req.header("Referer"));
    const cfCountry = c.req.raw.cf?.country;
    const country =
      typeof cfCountry === "string" && cfCountry.length > 0 ? cfCountry : null;
    const truncatedUa = userAgentRaw ? userAgentRaw.slice(0, 256) : null;

    const recordScan = c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO scans
           (link_id, scanned_at, referrer, country, device_type, browser, os, user_agent)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        link.id,
        scannedAt,
        referrer,
        country,
        ua.deviceType,
        ua.browser,
        ua.os,
        truncatedUa,
      ),
      c.env.DB.prepare(
        `UPDATE links
         SET scan_count = scan_count + 1, last_scanned_at = ?
         WHERE id = ?`,
      ).bind(scannedAt, link.id),
    ]).catch((err) => {
      console.error(
        JSON.stringify({
          message: "failed to record scan",
          linkId: link.id,
          slug: link.slug,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    });

    let hasExecCtx = false;
    try {
      // Access without destructuring to preserve receiver
      c.executionCtx.waitUntil(recordScan);
      hasExecCtx = true;
    } catch {
      hasExecCtx = false;
    }

    if (!hasExecCtx) {
      await recordScan;
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: link.target_url,
      ...NO_STORE_HEADERS,
    },
  });
});
