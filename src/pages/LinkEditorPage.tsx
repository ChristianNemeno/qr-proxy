import { ArrowLeft, BarChart3, CheckCircle2, XCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { QrPreviewCard } from "../components/QrPreviewCard";
import { api, ApiError, type SlugCheckResult } from "../lib/api";

interface LinkEditorPageProps {
  baseUrl: string;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LinkEditorPage({ baseUrl }: LinkEditorPageProps) {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [loading, setLoading] = useState(isEditing);
  const [title, setTitle] = useState("");
  const [targetUrl, setTargetUrl] = useState("");
  const [slug, setSlug] = useState("");
  const [originalSlug, setOriginalSlug] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [expiresLocal, setExpiresLocal] = useState("");
  const [slugCheck, setSlugCheck] = useState<SlugCheckResult | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    api
      .getLink(id)
      .then((res) => {
        setTitle(res.link.title);
        setTargetUrl(res.link.target_url);
        setSlug(res.link.slug);
        setOriginalSlug(res.link.slug);
        setIsActive(res.link.is_active);
        setExpiresLocal(toDatetimeLocalValue(res.link.expires_at));
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Failed to load QR code");
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    const trimmed = slug.trim().toLowerCase();
    if (!trimmed || trimmed === originalSlug) {
      setSlugCheck(null);
      setCheckingSlug(false);
      return;
    }

    setCheckingSlug(true);
    const timer = setTimeout(() => {
      api
        .checkSlug(trimmed, id)
        .then((res) => setSlugCheck(res))
        .catch(() => setSlugCheck(null))
        .finally(() => setCheckingSlug(false));
    }, 300);

    return () => clearTimeout(timer);
  }, [slug, originalSlug, id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMessage(null);
    setSaving(true);

    const expiresAt = expiresLocal ? new Date(expiresLocal).toISOString() : null;

    try {
      if (isEditing && id) {
        const res = await api.updateLink(id, {
          title: title.trim(),
          target_url: targetUrl.trim(),
          slug: slug.trim().toLowerCase() || undefined,
          is_active: isActive,
          expires_at: expiresAt,
        });
        setSlug(res.link.slug);
        setOriginalSlug(res.link.slug);
        setSavedMessage("Changes saved. Your redirect updates immediately.");
      } else {
        const res = await api.createLink({
          title: title.trim(),
          target_url: targetUrl.trim(),
          slug: slug.trim().toLowerCase() || undefined,
          is_active: isActive,
          expires_at: expiresAt,
        });
        navigate(`/links/${res.link.id}`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save QR code");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
        Loading QR code...
      </div>
    );
  }

  const previewSlug = slug.trim().toLowerCase() || originalSlug;
  const previewUrl = previewSlug ? `${baseUrl}/r/${previewSlug}` : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
            {isEditing ? "Edit QR Code" : "Create Dynamic QR Code"}
          </h1>
        </div>

        {isEditing && id && (
          <Link
            to={`/links/${id}/analytics`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <BarChart3 className="h-4 w-4" />
            View Analytics
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7"
        >
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Title</span>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Cafe Menu, Product Flyer, Portfolio"
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">Destination URL</span>
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://example.com/menu"
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
            />
            <span className="block text-xs text-slate-400">
              You can change this anytime — printed QR codes automatically redirect here.
            </span>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">
              Custom short slug{" "}
              {!isEditing && (
                <span className="font-normal text-slate-400">
                  (leave blank to auto-generate)
                </span>
              )}
            </span>
            <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 focus-within:border-slate-400">
              <span className="shrink-0 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-500">
                {baseUrl}/r/
              </span>
              <input
                type="text"
                required={isEditing}
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="menu"
                className="min-w-0 flex-1 px-3 py-2.5 font-mono text-sm text-slate-900 focus:outline-none"
              />
            </div>

            {checkingSlug && (
              <span className="block text-xs text-slate-400">Checking availability...</span>
            )}
            {!checkingSlug && slugCheck && (
              <span
                className={`flex items-center gap-1 text-xs ${
                  slugCheck.available ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {slugCheck.available ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Available
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5" />
                    {slugCheck.reason ?? "Unavailable"}
                  </>
                )}
              </span>
            )}

            {isEditing && slug.trim().toLowerCase() !== originalSlug && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Warning: Changing the slug will break any QR codes already printed with{" "}
                <code className="font-mono">/r/{originalSlug}</code>.
              </div>
            )}
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">
                Expiration date <span className="font-normal text-slate-400">(optional)</span>
              </span>
              {expiresLocal && (
                <button
                  type="button"
                  onClick={() => setExpiresLocal("")}
                  className="text-xs text-slate-500 hover:text-slate-900"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="datetime-local"
              value={expiresLocal}
              onChange={(e) => setExpiresLocal(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <div className="text-sm font-medium text-slate-900">Active</div>
              <div className="text-xs text-slate-500">
                When paused, scans show a friendly paused notice instead of redirecting.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              onClick={() => setIsActive((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                isActive ? "bg-emerald-500" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  isActive ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          {savedMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
              {savedMessage}
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving || (slugCheck !== null && !slugCheck.available)}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Saving..." : isEditing ? "Save changes" : "Create QR Code"}
            </button>
            <Link
              to="/"
              className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </Link>
          </div>
        </form>

        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24">
            <QrPreviewCard
              url={previewUrl}
              filenameBase={`qr-${previewSlug || "code"}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
