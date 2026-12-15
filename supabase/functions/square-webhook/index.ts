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
      // A failed email must not undo a paid pledge.
      await sendPledgeReceipt(db, payment.order_id).catch(() => undefined);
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

/** Emails the signed agreement after Square marks the pledge paid. Skips quietly if mail is not configured. */
async function sendPledgeReceipt(db: ReturnType<typeof serviceClient>, orderId: string): Promise<void> {
  const key = Deno.env.get("RESEND_API_KEY")?.trim();
  if (!key) return;
  const { data: pledge } = await db.from("pledges").select("id, amount_cad, agreement_version, agreement_accepted_at, pitch_id, backer_id").eq("square_order_id", orderId).maybeSingle();
  if (!pledge?.backer_id) return;
  const user = await db.auth.admin.getUserById(pledge.backer_id);
  const email = user.data.user?.email?.trim();
  if (!email) return;
  const [{ data: version }, { data: pitch }] = await Promise.all([
    db.from("agreement_versions").select("body_md").eq("version", pledge.agreement_version).maybeSingle(),
    db.from("pitches").select("title").eq("id", pledge.pitch_id).maybeSingle(),
  ]);
  const title = pitch?.title || "a Rhozeland project";
  const body = [
    `Thank you for backing ${title}.`,
    ``,
    `Amount: ${pledge.amount_cad} CAD`,
    `Agreement ${pledge.agreement_version}`,
    `Accepted: ${pledge.agreement_accepted_at}`,
    ``,
    version?.body_md || "",
    ``,
    `If the goal is not met, you are fully refunded.`,
    `Rhozeland Manifesto Design Inc.  support@rhozeland.com`,
  ].join("\n");
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Rhozeland <noreply@support.rhozeland.app>",
      to: [email],
      subject: `Your backing of ${title}`,
      text: body,
    }),
  });
}
