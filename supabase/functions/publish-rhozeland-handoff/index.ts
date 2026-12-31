/**
 * Publish an imported pitch as a showcase.
 * Goal, tiers and tokenize stay off unless Rhozeland sells the pitch.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { hmacHex } from "../_shared/rhozeland-sign.ts";

function fail(status: number, error: string, message: string) {
  return jsonResponse({ ok: false, error, message }, status);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return fail(405, "validation", "Send a POST request.");

  const auth = await requireUser(req);
  if ("response" in auth) return fail(401, "signed_out", "Sign in to publish this project.");

  const body = await req.json().catch(() => ({})) as { pitch_id?: string; title?: string; summary?: string; story?: string };
  const pitchId = String(body.pitch_id ?? "");
  if (!pitchId) return fail(400, "validation", "Missing pitch.");

  const admin = serviceClient();
  const { data: pitch } = await admin.from("pitches").select("id, creator_id, rhozeland_seller, imported_from, summary, goal_cad").eq("id", pitchId).maybeSingle();
  if (!pitch || pitch.creator_id !== auth.userId) return fail(403, "forbidden", "This project is not on your account.");

  const patch: Record<string, unknown> = {
    status: "live",
    published_at: new Date().toISOString(),
    title: body.title?.trim() || undefined,
    story: body.story?.trim() || undefined,
  };
  // Keep the imported description unless the creator typed a different one.
  const nextSummary = body.summary?.trim();
  if (nextSummary && nextSummary !== String(pitch.summary ?? "").trim()) patch.summary = nextSummary;
  if (!pitch.rhozeland_seller) {
    // Showcase can go public. Backing stays closed until the owner sets a real goal.
    patch.rewards = [];
    patch.tokenize_interest = false;
    patch.rhozeland_seller = false;
    if (!(Number(pitch.goal_cad) > 0)) patch.goal_cad = null;
  }

  const { error } = await admin.from("pitches").update(patch).eq("id", pitchId);
  if (error) return fail(500, "publish_failed", "The pitch did not publish.");

  await admin.from("rhozeland_handoff_imports").update({ status: "live" }).eq("pitch_id", pitchId);

  const secret = Deno.env.get("RHOZEOS_HANDOFF_SECRET")?.trim() ?? "";
  const base = Deno.env.get("RHOZELAND_COM_BASE")?.trim() || "https://www.rhozeland.com";
  if (secret) {
    const payload = JSON.stringify({ pitch_id: pitchId, pitch_url: `https://rhozeland.app/pitch/${pitchId}` });
    await fetch(`${base}/functions/v1/handoff-complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Rhozeos-Signature": await hmacHex(secret, payload) },
      body: payload,
    }).catch(() => undefined);
  }

  return jsonResponse({ ok: true, pitch_id: pitchId, pitch_path: `/pitch/${pitchId}` });
});
