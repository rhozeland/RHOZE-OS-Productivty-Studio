/**
 * Starts a Square checkout for a fan pledge. The card is charged by Square, not by this page.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { cadCents, squareLocation, squarePost } from "../_shared/square.ts";
import { fetchPointsBalance, maxPointsForPledge, redeemPoints } from "../_shared/rhozeland-sign.ts";
import { BACKING_CLOSED, pitchCanTakePayment } from "../_shared/seller-gate.ts";

const AGREEMENT = "v3";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  try {
    const body = await req.json();
    const pitchId = String(body?.pitchId ?? "");
    const amountCad = Number(body?.amountCad);
    const tier = typeof body?.rewardTier === "string" ? body.rewardTier.trim() : "";
    if (!/^[0-9a-f-]{36}$/i.test(pitchId)) return jsonResponse({ error: "Choose a pitch." }, 400);

    const db = serviceClient();
    const pitch = await loadPitch(db, pitchId);
    if (!pitch) return jsonResponse({ error: "This pitch could not be found." }, 404);
    if (pitch.status !== "live") return jsonResponse({ error: "This pitch is not open for backing." }, 400);
    // Only a pitch Rhozeland sells can open Square checkout.
    if (!pitchCanTakePayment(pitch)) return jsonResponse({ error: BACKING_CLOSED }, 403);

    const { data: agreement, error: agreementError } = await db.from("agreement_versions").select("version, body_md, body_sha256").eq("version", AGREEMENT).maybeSingle();
    if (agreementError || !agreement) return jsonResponse({ error: "The fan agreement is not published yet." }, 400);

    const pledgeId = crypto.randomUUID();
    const { error: insertError } = await db.from("pledges").insert({
      id: pledgeId,
      pitch_id: pitch.id,
      backer_id: auth.userId,
      amount_cad: amountCad,
      reward_tier: tier || null,
      status: "pending",
      agreement_version: AGREEMENT,
      agreement_accepted_at: new Date().toISOString(),
    });
    if (insertError) return jsonResponse({ error: "The pledge could not be saved." }, 500);

    const forwarded = req.headers.get("x-forwarded-for") ?? "";
    const ip = forwarded.split(",")[0]?.trim() ?? "";
    const ipHash = ip ? await sha256Hex(ip) : null;
    const account = await db.auth.admin.getUserById(auth.userId);
    const signerEmail = account.data.user?.email?.trim().toLowerCase() ?? "";
    // ip_hash is optional until docs/apply_acceptance_hash.sql has been run.
    let { error: acceptError } = await db.from("agreement_acceptances").insert({
      pledge_id: pledgeId,
      user_id: auth.userId,
      agreement_version: AGREEMENT,
      body_sha256: agreement.body_sha256,
      ip_hash: ipHash,
      signer_email: signerEmail || null,
    });
    if (acceptError) {
      const retry = await db.from("agreement_acceptances").insert({
        pledge_id: pledgeId,
        user_id: auth.userId,
        agreement_version: AGREEMENT,
        body_sha256: agreement.body_sha256,
      });
      acceptError = retry.error;
    }
    if (acceptError) {
      await db.from("pledges").update({ status: "cancelled" }).eq("id", pledgeId);
      return jsonResponse({ error: "The agreement could not be saved." }, 500);
    }

    // Points are a Rhozeland credit. 1 point is 1 cent, and at most half the pledge.
    let chargeCad = amountCad;
    let pointsApplied = 0;
    const asked = Math.floor(Number(body?.points) || 0);
    if (asked > 0) {
      const email = signerEmail;
      const balance = email ? await fetchPointsBalance(email) : { available: false, points: 0 };
      const allowed = balance.available ? Math.min(asked, maxPointsForPledge(balance.points, amountCad)) : 0;
      if (allowed > 0 && await redeemPoints({ email, points: allowed, pledgeId })) {
        pointsApplied = allowed;
        chargeCad = Math.round((amountCad - allowed / 100) * 100) / 100;
        await db.from("pledges").update({ points_applied: pointsApplied, charged_cad: chargeCad }).eq("id", pledgeId);
      }
    }
    const cents = cadCents(chargeCad);

    const origin = publicOrigin(req);
    const slug = pitch.slug || pitch.id;
    const name = `Back ${pitch.title}: ${tier || "Pledge"}`.slice(0, 512);
    let created: Record<string, unknown>;
    try {
      created = await squarePost({ path: "/v2/online-checkout/payment-links", body: {
      idempotency_key: pledgeId,
      order: {
        location_id: squareLocation(),
        reference_id: pledgeId,
        line_items: [{
          name,
          quantity: "1",
          base_price_money: { amount: cents, currency: "CAD" },
        }],
      },
      checkout_options: {
        redirect_url: `${origin}/pitch/${slug}?pledged=1`,
      },
    } });
    } catch (err) {
      if (pointsApplied === 0) await db.from("pledges").update({ status: "cancelled" }).eq("id", pledgeId);
      throw err;
    }
    const link = created.payment_link as { id?: string; url?: string; order_id?: string } | undefined;
    const relatedOrder = (created.related_resources as { orders?: { id?: string }[] } | undefined)?.orders?.[0]?.id;
    const orderId = link?.order_id || relatedOrder;
    if (!link?.url || !orderId) {
      if (pointsApplied === 0) await db.from("pledges").update({ status: "cancelled" }).eq("id", pledgeId);
      return jsonResponse({ error: "Square did not open a checkout." }, 502);
    }
    await db.from("pledges").update({
      square_order_id: orderId,
      square_checkout_id: link.id ?? null,
    }).eq("id", pledgeId);

    return jsonResponse({ url: link.url, pledgeId });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Checkout did not start." }, 400);
  }
});

/** Loads the pitch, including the seller flag when that column exists. */
async function loadPitch(db: ReturnType<typeof serviceClient>, pitchId: string) {
  const withSeller = await db.from("pitches").select("id, slug, title, status, rhozeland_seller").eq("id", pitchId).maybeSingle();
  if (!withSeller.error) return withSeller.data;
  if (!/rhozeland_seller/i.test(withSeller.error.message)) return null;
  const fallback = await db.from("pitches").select("id, slug, title, status").eq("id", pitchId).maybeSingle();
  return fallback.data;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function originAllowed(origin: string): boolean {
  if (/^https:\/\/[a-z0-9.-]+$/i.test(origin)) return true;
  if (origin.startsWith("http://localhost")) return true;
  if (origin.startsWith("http://127.0.0.1")) return true;
  return false;
}

function publicOrigin(req: Request): string {
  const origin = req.headers.get("origin") ?? "";
  if (!originAllowed(origin)) return "https://rhozeland.lovable.app";
  return origin.replace(/\/$/, "");
}
