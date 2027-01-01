/**
 * Scan-to-back QR files for Manage.
 * PNG and SVG encode the same URL as the on-page QR.
 */
import QRCode from "qrcode";

export const BACK_QR_PNG_SIZE = 1024;
export const BACK_QR_QUIET_ZONE = 4;

const QR_OPTIONS = {
  errorCorrectionLevel: "M" as const,
  margin: BACK_QR_QUIET_ZONE,
  width: BACK_QR_PNG_SIZE,
  color: { dark: "#231F20", light: "#FFFFFF" },
};

export function backQrFilename(slugOrId: string, ext: "png" | "svg"): string {
  const clean = (slugOrId || "pitch").trim().toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
  return `${clean || "pitch"}-back-qr.${ext}`;
}

export async function backQrPngDataUrl(payload: string): Promise<string> {
  if (!payload) throw new Error("QR payload is empty");
  return QRCode.toDataURL(payload, QR_OPTIONS);
}

export async function backQrSvgMarkup(payload: string): Promise<string> {
  if (!payload) throw new Error("QR payload is empty");
  return QRCode.toString(payload, { ...QR_OPTIONS, type: "svg" });
}

export async function backQrPreviewDataUrl(payload: string): Promise<string> {
  if (!payload) return "";
  return QRCode.toDataURL(payload, { ...QR_OPTIONS, width: 180 });
}

export function downloadHref(filename: string, href: string): void {
  const link = document.createElement("a");
  link.download = filename;
  link.href = href;
  link.click();
}

export function downloadTextFile(filename: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const href = URL.createObjectURL(blob);
  downloadHref(filename, href);
  URL.revokeObjectURL(href);
}
