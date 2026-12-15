/**
 * Square tells us when a card charge or refund finishes.
 * The signature uses SQUARE_WEBHOOK_SIGNATURE_KEY and the exact SQUARE_WEBHOOK_URL.
 */
import { jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";
import { squareWebhookOk } from "../_shared/square.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const raw = await req.text();
  const ok = await squareWebhookOk({ rawBody: raw, header: req.headers.get("x-square-hmacsha256-signature") });
  if (!ok) return jsonResponse({ error: "Signature did not match." }, 401);

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Body was not JSON." }, 400);
  }

  const db = serviceClient();
  const type = event.type ?? "";
  const object = event.data?.object ?? {};

  if (type === "payment.updated") {
    const payment = (object.payment ?? object) as { id?: string; order_id?: string; status?: string; refunded_money?: { amount?: number } };
    if (payment?.status === "COMPLETED" && payment.order_id && !(payment.refunded_money?.amount && payment.refunded_money.amount > 0)) {
      await db.from("pledges").update({
        status: "paid",
        square_payment_id: payment.id ?? null,
      }).eq("square_order_id", payment.order_id).in("status", ["pending", "paid"]);
    }
  }

  if (type === "refund.updated" || type === "refund.created") {
    const refund = (object.refund ?? object) as { payment_id?: string; status?: string };
    if (refund?.status === "COMPLETED" && refund.payment_id) {
      await db.from("pledges").update({ status: "refunded" }).eq("square_payment_id", refund.payment_id).eq("status", "paid");
    }
  }

  return jsonResponse({ ok: true });
});
