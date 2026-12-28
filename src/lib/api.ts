export interface User {
  id: string;
  email: string;
  name: string | null;
  created_at: string;
}

export interface AppConfig {
  baseUrl: string;
  allowSignup: boolean;
}

export type LinkStatus = "active" | "paused" | "expired";

export interface QrLink {
  id: string;
  slug: string;
  title: string;
  target_url: string;
  is_active: boolean;
  expires_at: string | null;
  status: LinkStatus;
  scan_count: number;
  last_scanned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LinkSummary {
  total_links: number;
  active_links: number;
  total_scans: number;
}

export interface SlugCheckResult {
  slug: string;
  valid: boolean;
  available: boolean;
  reason: string | null;
}

export interface CountBucket {
  label: string;
  count: number;
}

export interface RecentScan {
  id: number;
  scanned_at: string;
  referrer: string | null;
  country: string | null;
  device_type: string;
  browser: string;
  os: string;
}

export interface AnalyticsResponse {
  link: QrLink;
  range: "7d" | "30d" | "90d";
  totals: {
    all_time: number;
    all_time_human: number;
    range_scans: number;
    range_human_scans: number;
    last_scanned_at: string | null;
  };
  daily: Array<{ date: string; count: number }>;
  referrers: CountBucket[];
  countries: CountBucket[];
  devices: CountBucket[];
  browsers: CountBucket[];
  os: CountBucket[];
  recent: RecentScan[];
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    ...init,
  });

  let data: unknown = null;
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  }

  if (!res.ok) {
    const msg =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return data as T;
}

export const api = {
  getConfig: () => request<AppConfig>("/api/config"),
  me: () => request<{ user: User }>("/api/auth/me"),
  signup: (payload: { email: string; password: string; name?: string }) =>
    request<{ user: User }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    request<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  listLinks: (q?: string, status?: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (status && status !== "all") params.set("status", status);
    const qs = params.toString();
    return request<{ links: QrLink[]; summary: LinkSummary }>(
      `/api/links${qs ? `?${qs}` : ""}`,
    );
  },
  getLink: (id: string) => request<{ link: QrLink }>(`/api/links/${id}`),
  checkSlug: (slug: string, excludeId?: string) => {
    const params = new URLSearchParams({ slug });
    if (excludeId) params.set("excludeId", excludeId);
    return request<SlugCheckResult>(`/api/links/check-slug?${params.toString()}`);
  },
  createLink: (payload: {
    title: string;
    target_url: string;
    slug?: string;
    is_active?: boolean;
    expires_at?: string | null;
  }) =>
    request<{ link: QrLink }>("/api/links", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateLink: (
    id: string,
    payload: {
      title?: string;
      target_url?: string;
      slug?: string;
      is_active?: boolean;
      expires_at?: string | null;
    },
  ) =>
    request<{ link: QrLink }>(`/api/links/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteLink: (id: string) =>
    request<{ ok: boolean }>(`/api/links/${id}`, { method: "DELETE" }),
  getAnalytics: (id: string, range: "7d" | "30d" | "90d") =>
    request<AnalyticsResponse>(`/api/links/${id}/analytics?range=${range}`),
};
