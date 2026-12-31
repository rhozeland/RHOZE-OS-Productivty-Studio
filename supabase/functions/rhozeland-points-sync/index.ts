/**
 * Pull the current rhozeland.com points for a linked account.
 * Points have no cash value.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { hmacHex } from "../_shared/rhozeland-sign.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const auth = await requireUser(req);
  if ("response" in auth) return jsonResponse({ error: "Sign in to sync points." }, 401);

  const admin = serviceClient();
  const { data: link } = await admin.from("rhozeland_account_links").select("email").eq("user_id", auth.userId).maybeSingle();
  if (!link?.email) return jsonResponse({ ok: true, points: 0, recent: [] });

  const secret = Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
  const base = Deno.env.get("RHOZELAND_COM_BASE")?.trim() || "https://www.rhozeland.com";
  if (!secret) return jsonResponse({ ok: false, error: "not_setup" }, 503);

  const payload = JSON.stringify({ email: link.email });
  const res = await fetch(`${base}/functions/v1/points-snapshot`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Rhozeos-Signature": await hmacHex(secret, payload) },
    body: payload,
  }).catch(() => null);
  if (!res || !res.ok) return jsonResponse({ ok: true, points: 0, recent: [], stale: true });
  const body = await res.json().catch(() => ({})) as { balance?: number; recent?: { kind?: string; points?: number; reference?: string; created_at?: string }[] };
  return jsonResponse({ ok: true, points: body.balance ?? 0, recent: body.recent ?? [] });
});
