/**
 * Square calls from edge functions. The access token stays in the function env.
 */
const VERSION = "2025-01-23";

export function squareHost(): string {
  const env = (Deno.env.get("SQUARE_ENVIRONMENT") ?? "production").toLowerCase();
  return env === "sandbox" ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
}

export function squareLocation(): string {
  return Deno.env.get("SQUARE_LOCATION_ID")?.trim() || "DDWDTXBFW3T4R";
}

function token(): string {
  const value = Deno.env.get("SQUARE_ACCESS_TOKEN")?.trim() ?? "";
  if (!value) throw new Error("Square is not configured.");
  return value;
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
  if (!response.ok) {
    const detail = payload.errors?.[0]?.detail;
    throw new Error(typeof detail === "string" ? detail : "Square could not complete that request.");
  }
  return payload as Record<string, unknown>;
}

export function cadCents(amountCad: number): number {
  const cents = Math.round(amountCad * 100);
  if (!Number.isFinite(cents)) throw new Error("Enter at least 1 CAD.");
  if (cents < 100) throw new Error("Enter at least 1 CAD.");
  return cents;
}

function webhookReady(key: string, url: string, header: string | null): boolean {
  if (!key) return false;
  if (!url) return false;
  if (!header) return false;
  return true;
}

/** Square signs notification URL + raw body. */
export async function squareWebhookOk(rawBody: string, header: string | null): Promise<boolean> {
  const key = Deno.env.get("SQUARE_WEBHOOK_SIGNATURE_KEY")?.trim() ?? "";
  const url = Deno.env.get("SQUARE_WEBHOOK_URL")?.trim() ?? "";
  if (!webhookReady(key, url, header)) return false;
  if (!header) return false;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(url + rawBody));
  const expected = btoa(String.fromCharCode(...new Uint8Array(signed)));
  if (expected.length !== header.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}
