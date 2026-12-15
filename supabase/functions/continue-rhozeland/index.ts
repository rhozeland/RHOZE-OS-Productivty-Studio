/**
 * Signed one-time link from RhozeOS to rhozeland.com/auth/handoff.
 * RhozeOS signs. rhozeland.com checks the same RHOZEOS_HANDOFF_SECRET.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { handoffSecret, signContinueToken } from "../_shared/rhozeland-sign.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Send a POST request." }, 405);

  const auth = await requireUser(req);
  if ("response" in auth) return auth.response;
  if (!handoffSecret()) return jsonResponse({ error: "The rhozeland.com link is not set up yet." }, 503);

  const user = await serviceClient().auth.admin.getUserById(auth.userId);
  const email = user.data.user?.email?.trim().toLowerCase() ?? "";
  if (!email || !user.data.user?.email_confirmed_at) {
    return jsonResponse({ error: "Confirm your email before continuing to rhozeland.com." }, 400);
  }

  const token = await signContinueToken({ email, userId: auth.userId });
  const url = `https://rhozeland.com/auth/handoff?token=${encodeURIComponent(token)}`;
  return jsonResponse({ url });
});
