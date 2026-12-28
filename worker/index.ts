import { Hono } from "hono";
import { csrfCheck } from "./middleware/auth";
import { analyticsRoutes } from "./routes/analytics";
import { authRoutes } from "./routes/auth";
import { linksRoutes } from "./routes/links";
import { redirectRoutes } from "./routes/redirect";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>();

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      message: "unhandled worker error",
      path: new URL(c.req.url).pathname,
      method: c.req.method,
      error: err instanceof Error ? err.message : String(err),
    }),
  );
  return c.json({ error: "Internal server error" }, 500);
});

app.use("/api/*", csrfCheck);

app.get("/api/health", (c) => {
  return c.json({ ok: true });
});

app.get("/api/config", (c) => {
  const origin = new URL(c.req.url).origin;
  const isLocal =
    origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1");
  return c.json({
    baseUrl: isLocal ? origin : c.env.PUBLIC_BASE_URL || origin,
    allowSignup: c.env.ALLOW_SIGNUP === "true",
  });
});

app.route("/api/auth", authRoutes);
app.route("/api/links", linksRoutes);
app.route("/api/links", analyticsRoutes);
app.route("/r", redirectRoutes);

app.notFound((c) => {
  const pathname = new URL(c.req.url).pathname;
  if (pathname.startsWith("/api/")) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return Promise.resolve(app.fetch(request, env, ctx));
  },
} satisfies ExportedHandler<Env>;
