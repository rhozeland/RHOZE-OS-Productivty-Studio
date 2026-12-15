import { describe, expect, it } from "vitest";
import { squareWebhookOk } from "../../supabase/functions/_shared/square";

const KEY = "signature-key";
const URL = "https://puielauovddatgqvgxdy.supabase.co/functions/v1/square-webhook";
const BODY = "{\"type\":\"payment.updated\"}";

async function sign(key: string, url: string, body: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(url + body));
  return btoa(String.fromCharCode(...new Uint8Array(signed)));
}

describe("Square webhook signature", () => {
  it("accepts a signature of the notification URL plus the raw body", async () => {
    const header = await sign(KEY, URL, BODY);
    await expect(squareWebhookOk({ rawBody: BODY, header, key: KEY, url: URL })).resolves.toBe(true);
  });

  it("rejects a signature made with a different URL", async () => {
    const header = await sign(KEY, "https://example.com/other", BODY);
    await expect(squareWebhookOk({ rawBody: BODY, header, key: KEY, url: URL })).resolves.toBe(false);
  });

  it("rejects a missing key or header", async () => {
    const header = await sign(KEY, URL, BODY);
    await expect(squareWebhookOk({ rawBody: BODY, header, key: "  ", url: URL })).resolves.toBe(false);
    await expect(squareWebhookOk({ rawBody: BODY, header: null, key: KEY, url: URL })).resolves.toBe(false);
  });
});
