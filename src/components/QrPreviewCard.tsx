import { Check, Copy, Download } from "lucide-react";
import { useEffect, useState } from "react";
import {
  downloadQrPng,
  downloadQrSvg,
  generateQrPngDataUrl,
  type QrErrorCorrectionLevel,
  type QrRenderOptions,
} from "../lib/qr";

interface QrPreviewCardProps {
  url: string;
  filenameBase: string;
}

export function QrPreviewCard({ url, filenameBase }: QrPreviewCardProps) {
  const [size, setSize] = useState<number>(1024);
  const [ecl, setEcl] = useState<QrErrorCorrectionLevel>("M");
  const [dark, setDark] = useState<string>("#0f172a");
  const [light, setLight] = useState<string>("#ffffff");
  const [margin, setMargin] = useState<number>(2);
  const [previewSrc, setPreviewSrc] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const options: QrRenderOptions = {
    size,
    margin,
    dark,
    light,
    errorCorrectionLevel: ecl,
  };

  useEffect(() => {
    let cancelled = false;
    if (!url) {
      setPreviewSrc("");
      return;
    }
    generateQrPngDataUrl(url, { ...options, size: 512 })
      .then((dataUrl) => {
        if (!cancelled) setPreviewSrc(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setPreviewSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [url, margin, dark, light, ecl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may fail in non-secure contexts
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <h2 className="text-sm font-semibold text-slate-900">QR Preview & Export</h2>
      <p className="mt-1 text-xs text-slate-500">
        Always encodes your permanent short redirect link.
      </p>

      <div className="mt-5 flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6">
        {previewSrc ? (
          <img
            src={previewSrc}
            alt={`QR code for ${url}`}
            className="h-52 w-52 rounded-lg shadow-xs"
          />
        ) : (
          <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-400">
            Save or enter a slug to preview
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
        <code className="min-w-0 flex-1 truncate text-xs text-slate-700">{url}</code>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-white hover:text-slate-900"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-slate-700">PNG Size</span>
          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            <option value={512}>512 × 512 px</option>
            <option value={1024}>1024 × 1024 px</option>
            <option value={2048}>2048 × 2048 px</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-700">Error Correction</span>
          <select
            value={ecl}
            onChange={(e) => setEcl(e.target.value as QrErrorCorrectionLevel)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            <option value="L">L (7%)</option>
            <option value="M">M (15%)</option>
            <option value="Q">Q (25%)</option>
            <option value="H">H (30%)</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-700">Foreground</span>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
            <input
              type="color"
              value={dark}
              onChange={(e) => setDark(e.target.value)}
              className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <span className="font-mono text-[11px] text-slate-600">{dark}</span>
          </div>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-700">Background</span>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
            <input
              type="color"
              value={light}
              onChange={(e) => setLight(e.target.value)}
              className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <span className="font-mono text-[11px] text-slate-600">{light}</span>
          </div>
        </label>
      </div>

      <label className="mt-3 flex items-center gap-2 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={margin > 0}
          onChange={(e) => setMargin(e.target.checked ? 2 : 0)}
          className="rounded border-slate-300"
        />
        Include quiet-zone border (recommended for print)
      </label>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!url}
          onClick={() => downloadQrPng(url, filenameBase, options)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          PNG
        </button>
        <button
          type="button"
          disabled={!url}
          onClick={() => downloadQrSvg(url, filenameBase, options)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          SVG
        </button>
      </div>
    </div>
  );
}
