import { describe, expect, it } from "vitest";
import { callWorker, extractSessionCookie } from "./helpers";

describe("auth routes", () => {
  it("signs up, fetches /me, rejects duplicate email, logs out, and logs back in", async () => {
    const email = `auth-${crypto.randomUUID()}@example.com`;
    const signupRes = await callWorker("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "strongpassword1", name: "Alice" }),
    });
    expect(signupRes.status).toBe(201);
    const cookie = extractSessionCookie(signupRes);

    const meRes = await callWorker("/api/auth/me", {
      headers: { Cookie: cookie },
    });
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as { user: { email: string; name: string } };
    expect(meData.user.email).toBe(email);
    expect(meData.user.name).toBe("Alice");

    const dupRes = await callWorker("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "strongpassword1" }),
    });
    expect(dupRes.status).toBe(409);

    const logoutRes = await callWorker("/api/auth/logout", {
      method: "POST",
      headers: { Cookie: cookie },
    });
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await callWorker("/api/auth/me", {
      headers: { Cookie: cookie },
    });
    expect(meAfterLogout.status).toBe(401);

    const badLogin = await callWorker("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "wrong-password" }),
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await callWorker("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "strongpassword1" }),
    });
    expect(goodLogin.status).toBe(200);
  });

  it("blocks signup when ALLOW_SIGNUP is false", async () => {
    const res = await callWorker("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `blocked-${crypto.randomUUID()}@example.com`,
        password: "strongpassword1",
      }),
      envOverride: { ALLOW_SIGNUP: "false" },
    });
    expect(res.status).toBe(403);
  });

  it("rejects mismatched cross-origin mutating requests", async () => {
    const res = await callWorker("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com",
      },
      body: JSON.stringify({ email: "a@b.com", password: "password123" }),
    });
    expect(res.status).toBe(403);
  });
});
