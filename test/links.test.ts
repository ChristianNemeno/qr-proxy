import { describe, expect, it } from "vitest";
import { callWorker, signupAndGetCookie } from "./helpers";

describe("links CRUD and multi-user isolation", () => {
  it("supports custom/auto slugs, validates URLs & reserved slugs, and isolates users", async () => {
    const userA = await signupAndGetCookie(`alice-${crypto.randomUUID()}@example.com`);
    const userB = await signupAndGetCookie(`bob-${crypto.randomUUID()}@example.com`);

    const badUrl = await callWorker("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ title: "XSS", target_url: "javascript:alert(1)" }),
    });
    expect(badUrl.status).toBe(400);

    const reserved = await callWorker("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({
        title: "API",
        target_url: "https://example.com",
        slug: "api",
      }),
    });
    expect(reserved.status).toBe(400);

    const customSlug = `menu-${crypto.randomUUID().slice(0, 6)}`;
    const createCustom = await callWorker("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({
        title: "Cafe Menu",
        target_url: "https://example.com/menu-v1",
        slug: customSlug,
      }),
    });
    expect(createCustom.status).toBe(201);
    const { link } = (await createCustom.json()) as {
      link: { id: string; slug: string; target_url: string };
    };
    expect(link.slug).toBe(customSlug);

    const dupSlug = await callWorker("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userB.cookie },
      body: JSON.stringify({
        title: "Hijack",
        target_url: "https://evil.example.com",
        slug: customSlug,
      }),
    });
    expect(dupSlug.status).toBe(409);

    const checkTaken = await callWorker(`/api/links/check-slug?slug=${customSlug}`, {
      headers: { Cookie: userA.cookie },
    });
    expect(((await checkTaken.json()) as { available: boolean }).available).toBe(false);

    const checkSelf = await callWorker(
      `/api/links/check-slug?slug=${customSlug}&excludeId=${link.id}`,
      { headers: { Cookie: userA.cookie } },
    );
    expect(((await checkSelf.json()) as { available: boolean }).available).toBe(true);

    const createAuto = await callWorker("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ title: "Auto", target_url: "https://example.com/auto" }),
    });
    expect(createAuto.status).toBe(201);
    expect(((await createAuto.json()) as { link: { slug: string } }).link.slug.length).toBe(7);

    const readB = await callWorker(`/api/links/${link.id}`, {
      headers: { Cookie: userB.cookie },
    });
    expect(readB.status).toBe(404);

    const patchB = await callWorker(`/api/links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: userB.cookie },
      body: JSON.stringify({ target_url: "https://evil.example.com" }),
    });
    expect(patchB.status).toBe(404);

    const deleteB = await callWorker(`/api/links/${link.id}`, {
      method: "DELETE",
      headers: { Cookie: userB.cookie },
    });
    expect(deleteB.status).toBe(404);

    const patchA = await callWorker(`/api/links/${link.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: userA.cookie },
      body: JSON.stringify({ target_url: "https://example.com/menu-v2" }),
    });
    expect(patchA.status).toBe(200);
    const updated = (await patchA.json()) as {
      link: { slug: string; target_url: string };
    };
    expect(updated.link.slug).toBe(customSlug);
    expect(updated.link.target_url).toBe("https://example.com/menu-v2");

    const deleteA = await callWorker(`/api/links/${link.id}`, {
      method: "DELETE",
      headers: { Cookie: userA.cookie },
    });
    expect(deleteA.status).toBe(200);
  });
});
