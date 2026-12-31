/**
 * Square tells us when a card charge or refund finishes.
 * The signature key comes from the function env when that is set.
 * Otherwise it is read once from public.app_secrets and kept in memory.
 * The signed string is the subscription notification URL plus this raw body.
 */
import { jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";
import { squareNotificationUrl, squareWebhookOk } from "../_shared/square.ts";
import { issuePassForPaidPledge } from "../_shared/issue-backer-pass.ts";
import { sendPaidPledgeReceipt } from "../_shared/pledge-receipt.ts";

const SECRET_NAME = "SQUARE_WEBHOOK_SIGNATURE_KEY";
let cachedSignatureKey = "";

async function signatureKey(db: ReturnType<typeof serviceClient>): Promise<string> {
  const fromEnv = Deno.env.get(SECRET_NAME)?.trim() ?? "";
  if (fromEnv) return fromEnv;
  if (cachedSignatureKey) return cachedSignatureKey;
  const { data } = await db.from("app_secrets").select("value").eq("name", SECRET_NAME).maybeSingle();
  const value = typeof data?.value === "string" ? data.value.trim() : "";
  if (value) cachedSignatureKey = value;
  return value;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
  const raw = await req.text();
  const db = serviceClient();
  const key = await signatureKey(db);
  const url = await squareNotificationUrl();
  const ok = await squareWebhookOk({
    rawBody: raw,
    header: req.headers.get("x-square-hmacsha256-signature"),
    key,
    url,
  });
  if (!ok) return jsonResponse({ error: "Signature did not match." }, 401);

  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "Body was not JSON." }, 400);
  }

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
      await sendSquareReceipt(db, payment.order_id).catch(() => undefined);
      // Square fans still get a Backer Pass. A pass miss must not undo the card charge.
      await issuePassAfterSquare(db, payment.order_id).catch(() => undefined);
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

type ReceiptLetter = { email: string; title: string; body: string };

function receiptBody(letter: { title: string; amount: unknown; version: unknown; accepted: unknown; agreement: string }): string {
  return [
    `Thank you for backing ${letter.title}.`,
    ``,
    `Amount: ${letter.amount} CAD`,
    `Agreement ${letter.version}`,
    `Accepted: ${letter.accepted}`,
    ``,
    letter.agreement,
    ``,
    `If the goal is not met, you are fully refunded.`,
    `Rhozeland Manifesto Design Inc.  support@rhozeland.com`,
  ].join("\n");
}

async function backerEmail(db: ReturnType<typeof serviceClient>, userId: string): Promise<string> {
  const user = await db.auth.admin.getUserById(userId);
  return user.data.user?.email?.trim() ?? "";
}

function namedTitle(title: string | null | undefined): string {
  if (!title) return "a Rhozeland project";
  return title;
}

function agreementText(body: string | null | undefined): string {
  if (!body) return "";
  return body;
}

async function loadReceipt(db: ReturnType<typeof serviceClient>, orderId: string): Promise<ReceiptLetter | null> {
  const { data: pledge } = await db.from("pledges").select("id, amount_cad, agreement_version, agreement_accepted_at, pitch_id, backer_id").eq("square_order_id", orderId).maybeSingle();
  if (!pledge?.backer_id) return null;
  const email = await backerEmail(db, pledge.backer_id);
  if (!email) return null;
  const [{ data: version }, { data: pitch }] = await Promise.all([
    db.from("agreement_versions").select("body_md").eq("version", pledge.agreement_version).maybeSingle(),
    db.from("pitches").select("title").eq("id", pledge.pitch_id).maybeSingle(),
  ]);
  const title = namedTitle(pitch?.title);
  return { email, title, body: receiptBody({ title, amount: pledge.amount_cad, version: pledge.agreement_version, accepted: pledge.agreement_accepted_at, agreement: agreementText(version?.body_md) }) };
}

async function postReceipt(key: string, letter: ReceiptLetter): Promise<void> {
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Rhozeland <noreply@support.rhozeland.app>",
      to: [letter.email],
      subject: `Your backing of ${letter.title}`,
      text: letter.body,
    }),
  });
}

/** Issues a Backer Pass after Square marks the pledge paid. */
async function issuePassAfterSquare(db: ReturnType<typeof serviceClient>, orderId: string): Promise<void> {
  const { data: pledge } = await db.from("pledges").select("id, status").eq("square_order_id", orderId).maybeSingle();
  if (!pledge?.id || pledge.status !== "paid") return;
  await issuePassForPaidPledge(db, pledge.id, null);
}

/** Emails the signed agreement after Square marks the pledge paid. */
async function sendSquareReceipt(db: ReturnType<typeof serviceClient>, orderId: string): Promise<void> {
  const { data: pledge } = await db.from("pledges").select("id").eq("square_order_id", orderId).maybeSingle();
  if (!pledge?.id) return;
  await sendPaidPledgeReceipt(db, pledge.id);
}
