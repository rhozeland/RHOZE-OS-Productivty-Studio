/**
 * Admin only. Refunds every paid fan pledge on a pitch whose goal was missed.
 * Card pledges go back through Square. USDC pledges are recorded as owed
 * to the wallet that paid, until an admin marks the transfer sent.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { squarePost } from "../_shared/square.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  try {
    const body = await req.json();
    const pitchId = String(body?.pitchId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(pitchId)) return jsonResponse({ error: "Choose a pitch." }, 400);

    const db = serviceClient();
    const { data: admin } = await db.rpc("has_role", { _user_id: auth.userId, _role: "admin" });
    if (admin !== true) return jsonResponse({ error: "Only an admin can refund a missed pitch." }, 403);

    const { data: pitch } = await db.from("pitches").select("id, status, goal_cad").eq("id", pitchId).maybeSingle();
    if (!pitch) return jsonResponse({ error: "This pitch could not be found." }, 404);
    if (pitch.status !== "missed") return jsonResponse({ error: "Refunds run after the deadline, when the goal was missed." }, 400);

    const { data: pledges } = await db
      .from("pledges")
      .select("id, amount_cad, square_payment_id, tx_signature, payer_wallet, usdc_received")
      .eq("pitch_id", pitchId)
      .eq("status", "paid");
    const rows = pledges ?? [];
    let refunded = 0;
    let usdcOwed = 0;
    const skipped: string[] = [];
    for (const pledge of rows) {
      if (pledge.square_payment_id) {
        const cents = Math.round(Number(pledge.amount_cad) * 100);
        await squarePost({
          path: "/v2/refunds",
          body: {
            idempotency_key: `refund-${pledge.id}`,
            payment_id: pledge.square_payment_id,
            amount_money: { amount: cents, currency: "CAD" },
            reason: "Goal missed. Full refund.",
          },
        });
        await db.from("pledges").update({ status: "refunded" }).eq("id", pledge.id);
        refunded += 1;
        continue;
      }
      // A USDC pledge has no Square payment. Record the refund owed to the paying wallet.
      if (pledge.tx_signature && pledge.payer_wallet) {
        const { error } = await db.from("usdc_refunds").upsert({
          pledge_id: pledge.id,
          pitch_id: pitchId,
          payer_wallet: pledge.payer_wallet,
          amount_cad: pledge.amount_cad,
          usdc_received: pledge.usdc_received ?? null,
          status: "owed",
        }, { onConflict: "pledge_id" });
        if (error) {
          skipped.push(pledge.id);
          continue;
        }
        await db.from("pledges").update({ status: "refund_due" }).eq("id", pledge.id);
        usdcOwed += 1;
        continue;
      }
      skipped.push(pledge.id);
    }
    return jsonResponse({ refunded, usdcOwed, skipped });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "The refund did not finish." }, 400);
  }
});
