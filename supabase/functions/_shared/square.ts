/**
 * Square calls from edge functions. The access token stays in the function env.
 * Callers pass one object, not a list of text arguments.
 */
const VERSION = "2025-01-23";
const PRODUCTION = "https://connect.squareup.com";
const SANDBOX = "https://connect.squareupsandbox.com";
const DEFAULT_LOCATION = "DDWDTXBFW3T4R";

type SquareCall = { path: string; body: unknown };
type WebhookCheck = { rawBody: string; header: string | null };
type SignaturePair = { expected: string; header: string };
type SquareErrorBody = { errors?: { detail?: string }[] };

function envName(): string {
  const raw = Deno.env.get("SQUARE_ENVIRONMENT");
  if (!raw) return "production";
  return raw.toLowerCase();
}

export function squareHost(): string {
  if (envName() === "sandbox") return SANDBOX;
  return PRODUCTION;
}

export function squareLocation(): string {
  const raw = Deno.env.get("SQUARE_LOCATION_ID");
  if (!raw) return DEFAULT_LOCATION;
  const value = raw.trim();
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

function failureDetail(payload: SquareErrorBody): string {
  const detail = payload.errors?.[0]?.detail;
  if (typeof detail !== "string") return "Square could not complete that request.";
  return detail;
}

export async function squarePost(call: SquareCall): Promise<Record<string, unknown>> {
  const response = await fetch(`${squareHost()}${call.path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Content-Type": "application/json",
      "Square-Version": VERSION,
    },
    body: JSON.stringify(call.body),
  });
  const payload = await response.json().catch(() => ({})) as SquareErrorBody;
  if (response.ok) return payload as Record<string, unknown>;
  throw new Error(failureDetail(payload));
}

export function cadCents(amountCad: number): number {
  const cents = Math.round(amountCad * 100);
  if (!Number.isFinite(cents)) throw new Error("Enter at least 1 CAD.");
  if (cents < 100) throw new Error("Enter at least 1 CAD.");
  return cents;
}

function webhookKey(): string {
  const raw = Deno.env.get("SQUARE_WEBHOOK_SIGNATURE_KEY");
  if (!raw) return "";
  return raw.trim();
}

function webhookUrl(): string {
  const raw = Deno.env.get("SQUARE_WEBHOOK_URL");
  if (!raw) return "";
  return raw.trim();
}

function signaturesMatch(pair: SignaturePair): boolean {
  if (pair.expected.length !== pair.header.length) return false;
  let diff = 0;
  for (let i = 0; i < pair.expected.length; i++) {
    diff |= pair.expected.charCodeAt(i) ^ pair.header.charCodeAt(i);
  }
  return diff === 0;
}

function signedText(signed: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(signed)));
}

/** Square signs notification URL + raw body. */
export async function squareWebhookOk(check: WebhookCheck): Promise<boolean> {
  const key = webhookKey();
  const url = webhookUrl();
  if (!key) return false;
  if (!url) return false;
  if (!check.header) return false;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(url + check.rawBody));
  return signaturesMatch({ expected: signedText(signed), header: check.header });
}
