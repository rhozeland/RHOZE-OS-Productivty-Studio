/**
 * Browser entry for /handoff?token=...
 * Checks the signed-in email, then asks rhozeland.com for the one-time snapshot.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { readSignedInUser, receiveHandoff } from "../_shared/handoff-import.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  try {
    const auth = await readSignedInUser(req);
    if ("response" in auth) return auth.response;
    return await receiveHandoff(req, auth.user);
  } catch (err) {
    console.error("receive-rhozeland-handoff", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "import_failed" }, 500);
  }
});
