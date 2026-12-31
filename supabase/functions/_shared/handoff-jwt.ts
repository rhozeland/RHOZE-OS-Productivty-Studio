/** Check the rhozeland.com HS256 handoff token. The secret never leaves the server. */

function b64urlToBytes(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const raw = atob(padded);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export type HandoffClaims = {
  email?: string;
  exp?: number;
  sub?: string;
  jti?: string;
};

export async function readHandoffToken(token: string, secret: string): Promise<HandoffClaims> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("expired");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const ok = await crypto.subtle.verify(
    "HMAC",
    key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new Error("expired");
  const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1]))) as HandoffClaims;
  if (claims.exp && claims.exp * 1000 < Date.now()) throw new Error("expired");
  return claims;
}

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!domain) return "the same email";
  return `${name.slice(0, 1)}***@${domain}`;
}
