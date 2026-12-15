/**
 * Square calls from edge functions. The access token stays in the function env.
 * Callers pass one object, not a list of text arguments.
 */
const VERSION = "2025-01-23";
const PRODUCTION = "https://connect.squareup.com";
const SANDBOX = "https://connect.squareupsandbox.com";
const DEFAULT_LOCATION = "DDWDTXBFW3T4R";

type SquareCall = { path: string; body: unknown };
type WebhookCheck = { rawBody: string; header: string | null; key: string; url: string };
type SignaturePair = { expected: string; header: string };
type SubscriptionBody = { subscription?: { notification_url?: string } };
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

function webhookUrl(): string {
  const raw = Deno.env.get("SQUARE_WEBHOOK_URL");
  if (!raw) return "";
  return raw.trim();
}

/** Production subscription whose signature key was rotated into app_secrets. */
const PRODUCTION_SUBSCRIPTION = "wbhk_22d0af05dc02406185450f754f589f23";
/** Where the deployed RhozeOS function listens, used only if Square cannot be read. */
const DEPLOYED_WEBHOOK = "https://puielauovddatgqvgxdy.supabase.co/functions/v1/square-webhook";

let cachedNotificationUrl = "";

/**
 * Square signs the notification URL plus the raw body.
 * The first successful read of the subscription is kept in memory.
 * If that read fails, the env URL is used, then the deployed function address.
 */
export async function squareNotificationUrl(): Promise<string> {
  if (cachedNotificationUrl) return cachedNotificationUrl;
  const live = await readSubscriptionNotificationUrl();
  const fallback = webhookUrl() || (envName() === "sandbox" ? "" : DEPLOYED_WEBHOOK);
  cachedNotificationUrl = live || fallback;
  return cachedNotificationUrl;
}

async function readSubscriptionNotificationUrl(): Promise<string> {
  if (envName() !== "production") return "";
  try {
    const response = await fetch(`${squareHost()}/v2/webhooks/subscriptions/${PRODUCTION_SUBSCRIPTION}`, {
      headers: {
        Authorization: `Bearer ${token()}`,
        "Square-Version": VERSION,
      },
    });
    if (!response.ok) return "";
    const body = await response.json() as SubscriptionBody;
    const url = body.subscription?.notification_url;
    if (typeof url !== "string") return "";
    return url.trim();
  } catch {
    return "";
  }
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

/** Square signs the subscription notification URL, then the raw body, with the signature key. */
export async function squareWebhookOk(check: WebhookCheck): Promise<boolean> {
  const key = check.key.trim();
  const url = check.url.trim();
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
