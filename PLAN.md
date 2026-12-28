# Dynamic QR Code Generator & Redirect Proxy (`qr-proxy`)

A multi-user **dynamic QR code** web app built on **Cloudflare Workers + D1 (SQLite)**, **Hono**, and a **React + Vite + Tailwind CSS v4** dashboard.

Instead of encoding the final URL directly into the QR image, every QR encodes a short redirect URL on your own domain:

```text
https://qr.nenome.online/r/<slug>
```

When someone scans it, the Worker looks up `<slug>` in D1, returns an HTTP `302 Found` redirect (`Cache-Control: no-store`) to the current target URL, and records the scan asynchronously via `ctx.waitUntil(...)`. You can update destinations, pause/resume codes, set expirations, and view analytics **without ever reprinting the QR**.

---

## Locked Decisions

| Decision | Choice | Notes |
| --- | --- | --- |
| Stack | Cloudflare Workers + D1 + Hono + React/Vite | Single deployable Worker serving API, redirects, and SPA static assets |
| Domain | **Option A: `qr.nenome.online`** | Dedicated subdomain — leaves existing Vercel CNAME on `www.nenome.online` untouched |
| Auth model | Multi-user email + password (D1 + Web Crypto PBKDF2) | Strict per-user link isolation; opaque hashed session tokens in `HttpOnly` cookies |
| Short URL format | `/r/<slug>` *(default; easy to change to `/<slug>` before coding)* | Avoids SPA route collisions and stays clean |
| Public signup | `ALLOW_SIGNUP="true"` *(default; toggleable via config var)* | Can be flipped to `"false"` anytime without code changes |
| QR generation | Client-side PNG (512 / 1024 / 2048 px) & SVG (`qrcode`) | Instant preview, customizable colors/margin/error-correction, zero Worker CPU load |
| Analytics privacy | Coarse UA + `request.cf.country` + referrer + timestamp | Raw visitor IPs are **not** stored |

### Existing Cloudflare Account Notes

- Zone: `nenome.online` (`b51b693e1926b192d446a684d499ace4`, active)
- `www.nenome.online` currently has a proxied `CNAME` to `061eb7d0038e92ab.vercel-dns-017.com` — **untouched** by Option A.
- `qr.nenome.online` is currently free and will be attached as a Worker Custom Domain on deploy.
- Existing Worker `tapcet` will **not** be touched.
- A new isolated D1 database (`qr-proxy-db`) will be created for this app.

---

## Architecture Overview

```mermaid
flowchart LR
    Scanner["QR Scanner (Phone / Browser)"] -->|"GET /r/:slug"| Worker["Cloudflare Worker (Hono)\nqr.nenome.online"]
    User["Logged-in User (Dashboard)"] -->|"HTTPS / & /api/*"| Worker
    Worker -->|"Static SPA"| Assets["Workers Static Assets\n(React + Vite)"]
    Worker -->|"Lookup / Auth / CRUD / Analytics"| D1[("Cloudflare D1 (SQLite)\nqr-proxy-db")]
    Worker -.->|"ctx.waitUntil batch insert + count++"| D1
    Worker -->|"302 Location + no-store"| Scanner
    User -->|"Client-side canvas / SVG"| Export["PNG / SVG Download"]
```

### Key Technical Choices

1. **`302 Found` + `Cache-Control: no-store`** (never `301`): browsers permanently cache `301`s, which would break destination edits and hide repeat scans from analytics.
2. **Async scan logging via `ctx.waitUntil(...)`**: redirects return immediately without waiting for analytics writes. `ctx.waitUntil` is called directly (never destructured).
3. **Web Crypto auth (zero native deps)**:
   - Passwords hashed with `PBKDF2` + SHA-256 + 16-byte random salt (`crypto.getRandomValues`), verified with `crypto.subtle.timingSafeEqual()`.
   - Opaque 32-byte session tokens stored only as SHA-256 hashes in D1.
   - `HttpOnly; SameSite=Lax; Secure` cookie (`qr_session`) + `Origin` check on mutating `/api/*` requests for CSRF protection.
4. **Workers best practices**:
   - `compatibility_flags: ["nodejs_compat"]` and current `compatibility_date`
   - `observability.enabled: true` with both `logs` and `traces` enabled
   - Binding types generated via `wrangler types` (no hand-written `Env`)
   - `zod >= 4.5.0` for request validation
   - Explicit error handling with structured JSON logging
   - Tests run inside the real Workers runtime via `@cloudflare/vitest-plugin`

> **Note on auth without email**: v1 has no email provider configured, so there is no email verification or self-service password reset yet. Those can be added later (e.g., via Cloudflare Email Service or Resend).

---

## Project Structure

```text
qr-proxy/
├── PLAN.md
├── package.json
├── wrangler.jsonc
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── index.html
├── migrations/
│   └── 0001_init.sql
├── worker/
│   ├── index.ts                 # Hono entry, routes, structured logging, error handler
│   ├── middleware/
│   │   └── auth.ts              # Session cookie verification + CSRF Origin check
│   ├── lib/
│   │   ├── crypto.ts            # PBKDF2 hashing, timingSafeEqual, opaque tokens, slug gen
│   │   ├── validation.ts        # Zod schemas (URL, slug, auth, expiry, analytics range)
│   │   ├── ua.ts                # Lightweight User-Agent -> device/browser/os parser
│   │   └── html.ts              # Styled HTML pages for 404 / paused / expired redirects
│   └── routes/
│       ├── auth.ts              # /api/auth/*
│       ├── links.ts             # /api/links/*
│       ├── analytics.ts         # /api/links/:id/analytics
│       └── redirect.ts          # /r/:slug
├── src/
│   ├── main.tsx
│   ├── index.css                # Tailwind v4
│   ├── App.tsx                  # Client-side router + auth gate
│   ├── lib/
│   │   ├── api.ts               # Typed fetch wrapper
│   │   └── qr.ts                # Client-side SVG & PNG export (`qrcode`)
│   ├── components/
│   │   ├── Layout.tsx
│   │   ├── LinkStatusBadge.tsx
│   │   ├── QrPreviewCard.tsx
│   │   └── BarChart.tsx
│   └── pages/
│       ├── AuthPage.tsx
│       ├── DashboardPage.tsx
│       ├── LinkEditorPage.tsx
│       └── AnalyticsPage.tsx
└── test/
    ├── auth.test.ts
    ├── links.test.ts
    └── redirect.test.ts
```

---

## Configuration (`wrangler.jsonc`)

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "qr-proxy",
  "main": "worker/index.ts",
  "compatibility_date": "2026-12-21", // adjusted to latest supported date by installed workerd
  "compatibility_flags": ["nodejs_compat"],
  "routes": [
    {
      "pattern": "qr.nenome.online",
      "custom_domain": true
    }
  ],
  "assets": {
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*", "/r/*"]
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "qr-proxy-db",
      "database_id": "<PROVISIONED_ON_DEPLOY>",
      "migrations_dir": "migrations"
    }
  ],
  "vars": {
    "PUBLIC_BASE_URL": "https://qr.nenome.online",
    "ALLOW_SIGNUP": "true"
  },
  "observability": {
    "enabled": true,
    "logs": { "enabled": true, "head_sampling_rate": 1 },
    "traces": { "enabled": true, "head_sampling_rate": 0.05 }
  }
}
```

---

## Database Schema (`migrations/0001_init.sql`)

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  target_url TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,
  scan_count INTEGER NOT NULL DEFAULT 0,
  last_scanned_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id TEXT NOT NULL REFERENCES links(id) ON DELETE CASCADE,
  scanned_at TEXT NOT NULL,
  referrer TEXT,
  country TEXT,
  device_type TEXT NOT NULL DEFAULT 'unknown',
  browser TEXT NOT NULL DEFAULT 'unknown',
  os TEXT NOT NULL DEFAULT 'unknown',
  user_agent TEXT
);

CREATE INDEX idx_sessions_user_id ON sessions(user_id);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX idx_links_user_id_created_at ON links(user_id, created_at DESC);
CREATE INDEX idx_scans_link_id_scanned_at ON scans(link_id, scanned_at DESC);
```

---

## API & Route Design

### Public Routes
| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/r/:slug` | Looks up link. Missing → `404` HTML; paused → `410` HTML; expired → `410` HTML; active → `302` to `target_url` (`Cache-Control: no-store`) + async scan log |
| `GET` | `/api/config` | Returns `{ baseUrl, allowSignup }` |
| `GET` | `/api/health` | Returns `{ ok: true }` |

### Auth Routes (`/api/auth/*`)
| Method | Path | Behavior |
| --- | --- | --- |
| `POST` | `/api/auth/signup` | Respects `ALLOW_SIGNUP`; creates user + session; sets cookie (`409` on duplicate email) |
| `POST` | `/api/auth/login` | Constant-time password check; creates session; sets cookie |
| `POST` | `/api/auth/logout` | Deletes session hash from D1; clears cookie |
| `GET` | `/api/auth/me` | Returns current `{ user }` or `401` |

### Link & Analytics Routes (require auth, scoped to `user_id`)
| Method | Path | Behavior |
| --- | --- | --- |
| `GET` | `/api/links?q=&status=` | List user's links (`all` \| `active` \| `paused` \| `expired`) |
| `GET` | `/api/links/check-slug?slug=` | Validates format/reserved list + checks global availability |
| `POST` | `/api/links` | Create link with custom or random slug (`201`, `409` if slug taken) |
| `GET` | `/api/links/:id` | Get single link (`404` if missing or owned by another user) |
| `PATCH` | `/api/links/:id` | Update `title`, `target_url`, `slug`, `is_active`, `expires_at` (`null` clears expiry) |
| `DELETE` | `/api/links/:id` | Delete link (cascades to `scans`) |
| `GET` | `/api/links/:id/analytics?range=7d\|30d\|90d` | Total & human scans, daily buckets, top referrers, countries, devices, browsers, OS, 50 recent scans |

### Validation & Security Rules
- `target_url`: strictly `http:` or `https:`, max length 2048 (blocks `javascript:`, `data:`, `file:`). Checked both on write and right before redirect.
- `slug`: lowercase `^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$` (3–50 chars). Reserved words blocked: `api`, `app`, `admin`, `login`, `signup`, `logout`, `dashboard`, `settings`, `assets`, `static`, `r`, `qr`, `health`, `favicon.ico`, `robots.txt`.
- Auto-generated slug: 7-char unambiguous alphanumeric string generated via `crypto.getRandomValues` (excludes `0/O/1/l/I`).
- CSRF protection: `SameSite=Lax` cookie + `Origin` header check on mutating `/api/*` requests.

---

## Dashboard Pages

1. **`/login` & `/signup`** — Sign in / create account tabs (signup hidden/disabled when `allowSignup` is `false`).
2. **`/` (Dashboard)** — Summary KPI cards (Total Links, Active Links, Total Scans), search + status filters, responsive table/cards with mini QR preview, copyable short URL, target URL, status pill, expiration badge, scan count, instant active/paused toggle, and Edit / Analytics / Delete actions.
3. **`/links/new` & `/links/:id` (Editor + QR Studio)** — Title, Target URL, Custom Slug (debounced availability indicator), optional expiration (`datetime-local` → UTC ISO), Active toggle, warning if changing an existing slug. Sticky right-hand QR preview with size (`512` / `1024` / `2048` px), error-correction (`L`/`M`/`Q`/`H`), foreground/background colors, margin toggle, Copy URL, **Download PNG**, and **Download SVG**.
4. **`/links/:id/analytics`** — Range switcher (`7d` / `30d` / `90d`), summary stats (total, human, range, last scanned), daily SVG bar chart, breakdowns (referrers, countries, devices, browsers, OS), and recent scan log table.

---

## Collaborative Build Roadmap

When we build this together, we can go phase by phase and test as we go:

- [x] **Phase 1 — Scaffold & Config**: `package.json`, `wrangler.jsonc`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `migrations/0001_init.sql`, `npm run types`, local D1 migration.
- [x] **Phase 2 — Core Worker Libraries**: `crypto.ts`, `validation.ts`, `ua.ts`, `html.ts`, `middleware/auth.ts`.
- [x] **Phase 3 — Worker Routes**: `auth.ts`, `links.ts`, `analytics.ts`, `redirect.ts`, `worker/index.ts`.
- [x] **Phase 4 — Automated Tests**: `auth.test.ts`, `links.test.ts`, `redirect.test.ts` running under `@cloudflare/vitest-plugin`.
- [x] **Phase 5 — React Dashboard UI**: `api.ts`, `qr.ts`, shared components, `AuthPage`, `DashboardPage`, `LinkEditorPage`, `AnalyticsPage`.
- [ ] **Phase 6 — Local Smoke Test**: verify multi-user isolation, PNG/SVG export, live target URL edit, pause/expiry pages, analytics charts, and PBKDF2 latency.
- [x] **Phase 7 — Production Deploy (`qr.nenome.online`)**: create D1 database, apply remote migrations, update `database_id`, deploy Worker + custom domain, verify live redirect & Workers Logs/Traces.

---

## Verification Commands

```bash
# Generate Worker binding types from wrangler.jsonc
npm run types

# Type-check Worker and SPA code
npm run typecheck

# Apply D1 migrations locally
npm run db:migrate:local

# Run tests inside the Workers runtime (@cloudflare/vitest-plugin)
npm test

# Build production bundle
npm run build
```

### Production Deploy Commands (Phase 7)

```bash
npx wrangler d1 create qr-proxy-db
# Update database_id in wrangler.jsonc, then:
npx wrangler d1 migrations apply qr-proxy-db --remote
npm run deploy
```

---

## Optional Tweaks Before We Start Coding

- **Short URL path**: keep `/r/<slug>` (default) or switch to root `/<slug>` (e.g., `https://qr.nenome.online/menu`)?
- **Public signup**: keep `ALLOW_SIGNUP="true"` on launch, or flip to `"false"` after creating your account?
- **Extra v1 nice-to-haves**: logo-in-center QR styling, custom scan limits (max N scans), or password-protected QR links?
