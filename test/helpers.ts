import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import worker from "../worker/index";

export async function callWorker(
  path: string,
  init?: RequestInit & {
    envOverride?: { ALLOW_SIGNUP?: string; PUBLIC_BASE_URL?: string };
  },
): Promise<Response> {
  const { envOverride, ...reqInit } = init ?? {};
  const url = path.startsWith("http") ? path : `http://localhost${path}`;
  const request = new Request(url, reqInit);
  const ctx = createExecutionContext();
  const runtimeEnv = envOverride ? ({ ...env, ...envOverride } as Env) : (env as Env);
  const response = await worker.fetch(request, runtimeEnv, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

export function extractSessionCookie(res: Response): string {
  const raw = res.headers.get("set-cookie") ?? "";
  const match = raw.match(/qr_session=([^;]+)/);
  if (!match) {
    throw new Error(`No qr_session cookie found in Set-Cookie: ${raw}`);
  }
  return `qr_session=${match[1]}`;
}

export async function signupAndGetCookie(
  email: string,
  password = "password123",
  name = "Test User",
): Promise<{ cookie: string; userId: string }> {
  const res = await callWorker("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, name }),
  });
  if (res.status !== 201) {
    throw new Error(`Signup failed (${res.status}): ${await res.text()}`);
  }
  const cookie = extractSessionCookie(res);
  const data = (await res.json()) as { user: { id: string } };
  return { cookie, userId: data.user.id };
}
