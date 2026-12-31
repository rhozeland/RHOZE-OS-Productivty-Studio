/** Small parsers for rhozeland.com handoff payloads. */

export type Rec = Record<string, unknown>;

export function rec(value: unknown): Rec {
  if (value == null) return {};
  if (typeof value !== "object") return {};
  if (Array.isArray(value)) return {};
  return value as Rec;
}

export function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!/^https:\/\//i.test(raw)) return null;
  return raw;
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function firstText(values: unknown[]): string {
  for (const value of values) {
    const next = text(value);
    if (next) return next;
  }
  return "";
}

export function firstHttps(values: unknown[]): string | null {
  for (const value of values) {
    const url = httpsUrl(value);
    if (url) return url;
  }
  return null;
}

export function dayStamp(value: unknown): string | null {
  const day = text(value).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  return null;
}

export function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url);
}
