import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BarChart } from "../components/BarChart";
import { LinkStatusBadge } from "../components/LinkStatusBadge";
import { api, ApiError, type AnalyticsResponse, type CountBucket } from "../lib/api";

interface AnalyticsPageProps {
  baseUrl: string;
}

function BreakdownCard({ title, items }: { title: string; items: CountBucket[] }) {
  const total = items.reduce((sum, i) => sum + i.count, 0);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-4 text-xs text-slate-400">No scans in this period yet.</p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {items.map((item) => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium text-slate-700">{item.label}</span>
                  <span className="ml-2 shrink-0 text-slate-500">
                    {item.count} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    style={{ width: `${Math.max(2, pct)}%` }}
                    className="h-full rounded-full bg-slate-900"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AnalyticsPage({ baseUrl }: AnalyticsPageProps) {
  const { id } = useParams();
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    api
      .getAnalytics(id, range)
      .then((res) => setData(res))
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Failed to load analytics");
      })
      .finally(() => setLoading(false));
  }, [id, range]);

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Loading analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error ?? "Analytics unavailable"}
        </div>
      </div>
    );
  }

  const shortUrl = `${baseUrl}/r/${data.link.slug}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {data.link.title}
            </h1>
            <LinkStatusBadge status={data.link.status} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <a
              href={shortUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-slate-700 hover:underline"
            >
              {shortUrl}
              <ExternalLink className="h-3 w-3" />
            </a>
            <span>→</span>
            <span className="truncate">{data.link.target_url}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-slate-200/70 p-1 text-xs font-medium">
            {(["7d", "30d", "90d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 transition ${
                  range === r
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Link
            to={`/links/${data.link.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" />
            Edit
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            All-Time Scans
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {data.totals.all_time.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Human Scans ({range})
          </div>
          <div className="mt-2 text-3xl font-bold text-emerald-700">
            {data.totals.range_human_scans.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total Scans ({range})
          </div>
          <div className="mt-2 text-3xl font-bold text-slate-900">
            {data.totals.range_scans.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Last Scanned
          </div>
          <div className="mt-2 text-sm font-semibold text-slate-900">
            {data.totals.last_scanned_at
              ? new Date(data.totals.last_scanned_at).toLocaleString()
              : "Never"}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Scans Over Time (UTC)</h2>
          <span className="text-xs text-slate-400">Last {range}</span>
        </div>
        <BarChart data={data.daily} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <BreakdownCard title="Top Referrers" items={data.referrers} />
        <BreakdownCard title="Countries" items={data.countries} />
        <BreakdownCard title="Devices" items={data.devices} />
        <BreakdownCard title="Browsers" items={data.browsers} />
        <BreakdownCard title="Operating Systems" items={data.os} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Recent Scans</h2>
        </div>
        {data.recent.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No scans recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Referrer</th>
                  <th className="px-4 py-3 font-medium">Country</th>
                  <th className="px-4 py-3 font-medium">Device</th>
                  <th className="px-4 py-3 font-medium">Browser / OS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {data.recent.map((scan) => (
                  <tr key={scan.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-6 py-3">
                      {new Date(scan.scanned_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">{scan.referrer || "Direct"}</td>
                    <td className="px-4 py-3">{scan.country || "Unknown"}</td>
                    <td className="px-4 py-3 capitalize">{scan.device_type}</td>
                    <td className="px-4 py-3">
                      {scan.browser} · {scan.os}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
