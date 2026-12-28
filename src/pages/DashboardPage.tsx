import {
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LinkStatusBadge } from "../components/LinkStatusBadge";
import { api, ApiError, type LinkSummary, type QrLink } from "../lib/api";
import { generateQrPngDataUrl } from "../lib/qr";

interface DashboardPageProps {
  baseUrl: string;
}

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "expired", label: "Expired" },
] as const;

function QrThumb({ url }: { url: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let cancelled = false;
    generateQrPngDataUrl(url, {
      size: 128,
      margin: 1,
      dark: "#0f172a",
      light: "#ffffff",
      errorCorrectionLevel: "M",
    })
      .then((d) => {
        if (!cancelled) setSrc(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [url]);

  return src ? (
    <img
      src={src}
      alt="QR"
      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white p-0.5"
    />
  ) : (
    <div className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-slate-100" />
  );
}

export function DashboardPage({ baseUrl }: DashboardPageProps) {
  const [links, setLinks] = useState<QrLink[]>([]);
  const [summary, setSummary] = useState<LinkSummary>({
    total_links: 0,
    active_links: 0,
    total_scans: 0,
  });
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listLinks(query.trim(), status);
      setLinks(res.links);
      setSummary(res.summary);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load links");
    } finally {
      setLoading(false);
    }
  }, [query, status]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 150);
    return () => clearTimeout(timer);
  }, [load]);

  const handleToggleActive = async (link: QrLink) => {
    try {
      const res = await api.updateLink(link.id, { is_active: !link.is_active });
      setLinks((prev) => prev.map((l) => (l.id === link.id ? res.link : l)));
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update link");
    }
  };

  const handleDelete = async (link: QrLink) => {
    if (!window.confirm(`Delete "${link.title}" (/r/${link.slug}) and all its scan history?`)) {
      return;
    }
    try {
      await api.deleteLink(link.id);
      void load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete link");
    }
  };

  const handleCopy = async (id: string, shortUrl: string) => {
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Your QR Codes</h1>
          <p className="mt-1 text-sm text-slate-500">
            Update destinations anytime without reprinting your QR codes.
          </p>
        </div>
        <Link
          to="/links/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          New QR Code
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total QR Codes
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {summary.total_links}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Active Links
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-emerald-700">
            {summary.active_links}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total Scans
          </div>
          <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            {summary.total_scans.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, slug, or URL..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1 text-xs font-medium">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatus(tab.id)}
              className={`rounded-lg px-3 py-1.5 transition ${
                status === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading QR codes...
        </div>
      ) : links.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            {query || status !== "all" ? "No matching QR codes" : "No QR codes yet"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {query || status !== "all"
              ? "Try clearing your search or switching filters."
              : "Create your first dynamic QR code to start redirecting and tracking scans."}
          </p>
          {!query && status === "all" && (
            <Link
              to="/links/new"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              Create QR Code
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {links.map((link) => {
            const shortUrl = `${baseUrl}/r/${link.slug}`;
            return (
              <div
                key={link.id}
                className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-300 sm:flex-row sm:items-center sm:p-5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-4">
                  <QrThumb url={shortUrl} />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/links/${link.id}`}
                        className="truncate text-base font-semibold text-slate-900 hover:underline"
                      >
                        {link.title}
                      </Link>
                      <LinkStatusBadge status={link.status} />
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                        /r/{link.slug}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(link.id, shortUrl)}
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                      >
                        {copiedId === link.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy link
                          </>
                        )}
                      </button>
                      <a
                        href={`/r/${link.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"
                      >
                        Test
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="mt-1.5 truncate text-xs text-slate-500">
                      → {link.target_url}
                    </div>

                    {link.expires_at && (
                      <div className="mt-1 text-[11px] text-slate-400">
                        Expires {new Date(link.expires_at).toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <div className="text-lg font-bold leading-none text-slate-900">
                      {link.scan_count.toLocaleString()}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">scans</div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={link.is_active}
                    title={link.is_active ? "Pause QR code" : "Resume QR code"}
                    onClick={() => handleToggleActive(link)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                      link.is_active ? "bg-emerald-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                        link.is_active ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>

                  <div className="flex items-center gap-1">
                    <Link
                      to={`/links/${link.id}`}
                      title="Edit & download QR"
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Pencil className="h-4 w-4" />
                    </Link>
                    <Link
                      to={`/links/${link.id}/analytics`}
                      title="Analytics"
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                    >
                      <BarChart3 className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(link)}
                      title="Delete"
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
