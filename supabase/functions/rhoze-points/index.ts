/**
 * Reads a Rhoze points balance from rhozeland.com.
 * The browser never sees the handoff secret. If rhozeland.com does not answer, points stay hidden.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { fetchPointsBalance } from "../_shared/rhozeland-sign.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ available: false, points: 0 }, 405);

  const auth = await requireUser(req);
  if ("response" in auth) return jsonResponse({ available: false, points: 0 });

  const user = await serviceClient().auth.admin.getUserById(auth.userId);
  const email = user.data.user?.email?.trim().toLowerCase() ?? "";
  if (!email) return jsonResponse({ available: false, points: 0 });

  const balance = await fetchPointsBalance(email);
  return jsonResponse(balance);
});
