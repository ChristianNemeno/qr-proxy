import { describe, expect, it } from "vitest";
import { callWorker, signupAndGetCookie } from "./helpers";

describe("redirect and analytics flow", () => {
  it("redirects with 302 no-store, logs scans, respects target updates, pause, and expiry", async () => {
    const user = await signupAndGetCookie(`redir-${crypto.randomUUID()}@example.com`);
    const slug = `qr-${crypto.randomUUID().slice(0, 6)}`;

    const createRes = await callWorker("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: user.cookie },
      body: JSON.stringify({
        title: "Redirect Test",
        target_url: "https://example.com/one",
        slug,
      }),
    });
    expect(createRes.status).toBe(201);
    const { link } = (await createRes.json()) as { link: { id: string } };

    const scan1 = await callWorker(`/r/${slug}`, {
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        Referer: "https://instagram.com/p/abc",
      },
    });
    expect(scan1.status).toBe(302);
    expect(scan1.headers.get("Location")).toBe("https://example.com/one");
    expect(scan1.headers.get("Cache-Control")).toContain("no-store");

    const scanBot = await callWorker(`/r/${slug}`, {
      redirect: "manual",
      headers: { "User-Agent": "WhatsApp/2.23.0 bot" },
    });
    expect(scanBot.status).toBe(302);

    await callWorker(`/api/links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: user.cookie },
      body: JSON.stringify({ target_url: "https://example.com/two" }),
    });

    const scan2 = await callWorker(`/r/${slug}`, { redirect: "manual" });
    expect(scan2.status).toBe(302);
    expect(scan2.headers.get("Location")).toBe("https://example.com/two");

    await callWorker(`/api/links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: user.cookie },
      body: JSON.stringify({ is_active: false }),
    });
    const pausedRes = await callWorker(`/r/${slug}`, { redirect: "manual" });
    expect(pausedRes.status).toBe(410);
    expect(await pausedRes.text()).toContain("paused");

    await callWorker(`/api/links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: user.cookie },
      body: JSON.stringify({
        is_active: true,
        expires_at: "2020-01-01T00:00:00.000Z",
      }),
    });
    const expiredRes = await callWorker(`/r/${slug}`, { redirect: "manual" });
    expect(expiredRes.status).toBe(410);
    expect(await expiredRes.text()).toContain("expired");

    const missingRes = await callWorker(`/r/missing-${crypto.randomUUID().slice(0, 6)}`, {
      redirect: "manual",
    });
    expect(missingRes.status).toBe(404);

    const analyticsRes = await callWorker(`/api/links/${link.id}/analytics?range=7d`, {
      headers: { Cookie: user.cookie },
    });
    expect(analyticsRes.status).toBe(200);
    const analytics = (await analyticsRes.json()) as {
      totals: { all_time: number; range_scans: number; range_human_scans: number };
      referrers: Array<{ label: string; count: number }>;
      devices: Array<{ label: string; count: number }>;
      daily: Array<{ date: string; count: number }>;
    };
    expect(analytics.totals.all_time).toBe(3);
    expect(analytics.totals.range_scans).toBe(3);
    expect(analytics.totals.range_human_scans).toBe(2);
    expect(analytics.daily.length).toBe(7);
    expect(analytics.referrers.some((r) => r.label === "instagram.com")).toBe(true);
    expect(analytics.devices.some((d) => d.label === "mobile")).toBe(true);
    expect(analytics.devices.some((d) => d.label === "bot")).toBe(true);
  });
});
