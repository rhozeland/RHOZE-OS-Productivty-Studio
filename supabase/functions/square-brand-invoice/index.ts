/**
 * When the creator accepts a brand, Square emails an invoice for the full package.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { cadCents, squareLocation, squarePost } from "../_shared/square.ts";
import { BACKING_CLOSED, pitchCanTakePayment } from "../_shared/seller-gate.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;

  try {
    const body = await req.json();
    const requestId = String(body?.requestId ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(requestId)) return jsonResponse({ error: "Choose a request." }, 400);

    const db = serviceClient();
    const { data: request } = await db.from("sponsorship_requests").select("id, pitch_id, package_id, company_name, contact_email, status").eq("id", requestId).maybeSingle();
    if (!request) return jsonResponse({ error: "That request was not found." }, 404);
    if (request.status !== "requested") return jsonResponse({ error: "This request is no longer waiting." }, 400);

    const pitch = await loadPitch(db, request.pitch_id);
    if (!pitch || pitch.creator_id !== auth.userId) return jsonResponse({ error: "Only the creator can accept this." }, 403);
    // A brand invoice is a Rhozeland sale. Other pitches cannot invoice yet.
    if (!pitchCanTakePayment(pitch)) return jsonResponse({ error: BACKING_CLOSED }, 403);

    const { data: pack } = await db.from("sponsorship_packages").select("id, name, amount_cad").eq("id", request.package_id).maybeSingle();
    if (!pack) return jsonResponse({ error: "That package is no longer available." }, 400);

    const cents = cadCents(Number(pack.amount_cad));
    const customerId = await customerFor(request.contact_email, request.company_name);
    const order = await squarePost({ path: "/v2/orders", body: {
      idempotency_key: `order-${request.id}`,
      order: {
        location_id: squareLocation(),
        customer_id: customerId,
        reference_id: request.id,
        line_items: [{
          name: `Brand package ${pack.name} for ${pitch.title}`.slice(0, 512),
          quantity: "1",
          base_price_money: { amount: cents, currency: "CAD" },
        }],
      },
    } });
    const orderId = (order.order as { id?: string } | undefined)?.id;
    if (!orderId) return jsonResponse({ error: "Square did not open an order." }, 502);

    // The full package is due up front, so the invoice due date is today.
    const dueDate = new Date().toISOString().slice(0, 10);
    const draft = await squarePost({ path: "/v2/invoices", body: {
      idempotency_key: `invoice-${request.id}`,
      invoice: {
        location_id: squareLocation(),
        order_id: orderId,
        primary_recipient: { customer_id: customerId },
        payment_requests: [{ request_type: "BALANCE", due_date: dueDate }],
        delivery_method: "EMAIL",
        title: `Back ${pitch.title}`,
        description: "The full package amount is due up front.",
        accepted_payment_methods: { card: true },
      },
    } });
    const invoice = draft.invoice as { id?: string; version?: number } | undefined;
    if (!invoice?.id) return jsonResponse({ error: "Square did not create an invoice." }, 502);

    await squarePost({
      path: `/v2/invoices/${invoice.id}/publish`,
      body: {
        version: invoice.version ?? 0,
        idempotency_key: `publish-${request.id}`,
      },
    });

    await db.from("sponsorship_requests").update({
      status: "accepted",
      square_invoice_id: invoice.id,
      square_order_id: orderId,
    }).eq("id", request.id);

    return jsonResponse({ invoiceId: invoice.id });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "The invoice was not sent." }, 400);
  }
});

/** Loads the pitch, including the seller flag when that column exists. */
async function loadPitch(db: ReturnType<typeof serviceClient>, pitchId: string) {
  const withSeller = await db.from("pitches").select("id, title, creator_id, slug, rhozeland_seller").eq("id", pitchId).maybeSingle();
  if (!withSeller.error) return withSeller.data;
  if (!/rhozeland_seller/i.test(withSeller.error.message)) return null;
  const fallback = await db.from("pitches").select("id, title, creator_id, slug").eq("id", pitchId).maybeSingle();
  return fallback.data;
}

async function customerFor(email: string, company: string): Promise<string> {
  const found = await squarePost({
    path: "/v2/customers/search",
    body: { query: { filter: { email_address: { exact: email } } } },
  });
  const existing = (found.customers as { id?: string }[] | undefined)?.[0]?.id;
  if (existing) return existing;
  const created = await squarePost({
    path: "/v2/customers",
    body: {
      idempotency_key: crypto.randomUUID(),
      email_address: email,
      company_name: company.slice(0, 255),
    },
  });
  const id = (created.customer as { id?: string } | undefined)?.id;
  if (!id) throw new Error("Square did not save the brand contact.");
  return id;
}
