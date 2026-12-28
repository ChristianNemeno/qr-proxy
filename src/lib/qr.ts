import QRCode from "qrcode";

export type QrErrorCorrectionLevel = "L" | "M" | "Q" | "H";

export interface QrRenderOptions {
  size: number;
  margin: number;
  dark: string;
  light: string;
  errorCorrectionLevel: QrErrorCorrectionLevel;
}

export async function generateQrSvg(
  value: string,
  options: QrRenderOptions,
): Promise<string> {
  return QRCode.toString(value, {
    type: "svg",
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: {
      dark: options.dark,
      light: options.light,
    },
  });
}

export async function generateQrPngDataUrl(
  value: string,
  options: QrRenderOptions,
): Promise<string> {
  return QRCode.toDataURL(value, {
    type: "image/png",
    width: options.size,
    margin: options.margin,
    errorCorrectionLevel: options.errorCorrectionLevel,
    color: {
      dark: options.dark,
      light: options.light,
    },
  });
}

function triggerDownload(href: string, filename: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadQrSvg(
  value: string,
  filename: string,
  options: QrRenderOptions,
): Promise<void> {
  const svg = await generateQrSvg(value, options);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename.endsWith(".svg") ? filename : `${filename}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadQrPng(
  value: string,
  filename: string,
  options: QrRenderOptions,
): Promise<void> {
  const dataUrl = await generateQrPngDataUrl(value, options);
  triggerDownload(dataUrl, filename.endsWith(".png") ? filename : `${filename}.png`);
}
