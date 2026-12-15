/**
 * Square calls from edge functions. The access token stays in the function env.
 * Each check is its own step so the file stays easy to follow.
 */
const VERSION = "2025-01-23";
const PRODUCTION = "https://connect.squareup.com";
const SANDBOX = "https://connect.squareupsandbox.com";
const DEFAULT_LOCATION = "DDWDTXBFW3T4R";

function envName(): string {
  const raw = Deno.env.get("SQUARE_ENVIRONMENT");
  if (!raw) return "production";
  return raw.toLowerCase();
}

function sandboxSelected(): boolean {
  return envName() === "sandbox";
}

export function squareHost(): string {
  if (sandboxSelected()) return SANDBOX;
  return PRODUCTION;
}

function configuredLocation(): string {
  const raw = Deno.env.get("SQUARE_LOCATION_ID");
  if (!raw) return "";
  return raw.trim();
}

export function squareLocation(): string {
  const value = configuredLocation();
  if (!value) return DEFAULT_LOCATION;
  return value;
}

function token(): string {
  const raw = Deno.env.get("SQUARE_ACCESS_TOKEN");
  if (!raw) throw new Error("Square is not configured.");
  const value = raw.trim();
  if (!value) throw new Error("Square is not configured.");
  return value;
}

function failureDetail(payload: { errors?: { detail?: string }[] }): string {
  const detail = payload.errors?.[0]?.detail;
  if (typeof detail !== "string") return "Square could not complete that request.";
  return detail;
}

export async function squarePost(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(`${squareHost()}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      "Square-Version": VERSION,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({})) as { errors?: { detail?: string }[] };
  if (response.ok) return payload as Record<string, unknown>;
  throw new Error(failureDetail(payload));
}

function centsOf(amountCad: number): number {
  return Math.round(amountCad * 100);
}

export function cadCents(amountCad: number): number {
  const cents = centsOf(amountCad);
  if (!Number.isFinite(cents)) throw new Error("Enter at least 1 CAD.");
  if (cents < 100) throw new Error("Enter at least 1 CAD.");
  return cents;
}

function secret(name: string): string {
  const raw = Deno.env.get(name);
  if (!raw) return "";
  return raw.trim();
}

function sameLength(expected: string, header: string): boolean {
  return expected.length === header.length;
}

function signaturesMatch(expected: string, header: string): boolean {
  if (!sameLength(expected, header)) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

function signedBytes(signed: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(signed)));
}

/** Square signs notification URL + raw body. */
export async function squareWebhookOk(rawBody: string, header: string | null): Promise<boolean> {
  const key = secret("SQUARE_WEBHOOK_SIGNATURE_KEY");
  const url = secret("SQUARE_WEBHOOK_URL");
  if (!key) return false;
  if (!url) return false;
  if (!header) return false;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(url + rawBody));
  return signaturesMatch(signedBytes(signed), header);
}
