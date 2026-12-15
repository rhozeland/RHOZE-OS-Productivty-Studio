/**
 * Shared HMAC for calls between RhozeOS and rhozeland.com.
 * The secret is RHOZEOS_HANDOFF_SECRET. It never goes to the browser.
 */
export function handoffSecret(): string {
  return Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
}

export async function hmacHex(secret: string, raw: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function base64Url(raw: string): string {
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** Compact token rhozeland.com reads at /auth/handoff?token= */
export async function signContinueToken(input: { email: string; userId: string }): Promise<string> {
  const issued = new Date();
  const expires = new Date(issued.getTime() + 10 * 60 * 1000);
  const payload = JSON.stringify({
    v: 1,
    email: input.email,
    rhozeos_user_id: input.userId,
    email_verified: true,
    issued_at: issued.toISOString(),
    expires_at: expires.toISOString(),
    nonce: crypto.randomUUID(),
  });
  const body = base64Url(payload);
  const signature = await hmacHex(handoffSecret(), body);
  return `${body}.${signature}`;
}

const RHOZELAND_FN = "https://hdlpvcsxyxirywjkhsui.supabase.co/functions/v1";

export async function fetchPointsBalance(email: string): Promise<{ available: boolean; points: number }> {
  const secret = handoffSecret();
  if (!secret) return { available: false, points: 0 };
  const query = `email=${encodeURIComponent(email)}`;
  const signature = await hmacHex(secret, query);
  try {
    const response = await fetch(`${RHOZELAND_FN}/points-balance?${query}`, {
      headers: { "X-Rhozeos-Signature": signature },
    });
    if (!response.ok) return { available: false, points: 0 };
    const json = await response.json();
    const points = Number(json?.points);
    if (json?.ok !== true || !Number.isInteger(points) || points < 0) return { available: false, points: 0 };
    return { available: true, points };
  } catch {
    return { available: false, points: 0 };
  }
}

export async function redeemPoints(input: { email: string; points: number; pledgeId: string }): Promise<boolean> {
  const secret = handoffSecret();
  if (!secret || input.points <= 0) return false;
  const raw = JSON.stringify({
    email: input.email,
    points: input.points,
    pledge_id: input.pledgeId,
    idempotency_key: input.pledgeId,
  });
  const signature = await hmacHex(secret, raw);
  try {
    const response = await fetch(`${RHOZELAND_FN}/points-redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Rhozeos-Signature": signature },
      body: raw,
    });
    if (!response.ok) return false;
    const json = await response.json();
    return json?.ok === true;
  } catch {
    return false;
  }
}

/** 1 point is 1 cent. A pledge can use points for at most half its CAD amount. */
export function maxPointsForPledge(balance: number, amountCad: number): number {
  if (!Number.isFinite(balance) || balance <= 0) return 0;
  if (!Number.isFinite(amountCad) || amountCad <= 0) return 0;
  const halfCents = Math.floor(amountCad * 50);
  return Math.max(0, Math.min(Math.floor(balance), halfCents));
}
