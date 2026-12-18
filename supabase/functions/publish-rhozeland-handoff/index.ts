/**
 * Publishes a reviewed Distribute draft onto rhozeland.app.
 * Funding goal, deadline, tiers, and the optional mint are chosen here.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";
import { validatePublish } from "../_shared/handoff-contract.ts";
import { readSignedInUser } from "../_shared/handoff-import.ts";

const APP_ORIGIN = "https://rhozeland.app";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  try {
    const auth = await readSignedInUser(req);
    if ("response" in auth) return auth.response;
    if (!auth.user.emailConfirmed) return jsonResponse({ error: "email_unverified" }, 403);

    const body = await req.json().catch(() => ({}));
    const importId = String(body.import_id ?? "").trim();
    if (!importId) return jsonResponse({ error: "import_required" }, 400);

    const parsed = validatePublish({
      goalCad: String(body.goal_cad ?? ""),
      deadline: String(body.deadline_at ?? ""),
      backersGet: String(body.backers_get ?? ""),
      tiers: Array.isArray(body.tiers) ? body.tiers.map((tier: { name?: string; price_cad?: number; perks?: string }) => ({
        name: String(tier?.name ?? ""),
        priceCad: String(tier?.price_cad ?? ""),
        perks: String(tier?.perks ?? ""),
      })) : [],
      tokenize: body.tokenize === true,
      coinMint: String(body.coin_mint ?? ""),
      ticker: String(body.ticker ?? ""),
    });
    if (!parsed.ok) return jsonResponse({ error: "validation", message: parsed.message }, 400);

    const admin = serviceClient();
    const { data: row, error: readError } = await admin
      .from("rhozeland_handoff_imports")
      .select("id, user_id, project_id, status")
      .eq("id", importId)
      .maybeSingle();
    if (readError) throw readError;
    if (!row || row.user_id !== auth.user.id || !row.project_id) {
      return jsonResponse({ error: "import_not_found" }, 404);
    }
    if (row.status === "claiming" || row.status === "failed") {
      return jsonResponse({ error: "import_not_ready" }, 409);
    }

    const value = parsed.value;
    const tokenized = value.tokenize && !!value.coin_mint;
    const { error: projectError } = await admin.from("projects").update({
      pitch_ask_cad: value.goal_cad,
      pitch_deadline_at: value.deadline_at,
      pitch_backers_get: value.backers_get || null,
      is_public: true,
      status: "active",
      tokenize_opt_in: value.tokenize,
      backer_tokenized: tokenized,
      linked_token_mint: tokenized ? value.coin_mint : null,
      linked_token_ticker: tokenized && value.ticker ? value.ticker : null,
    }).eq("id", row.project_id).eq("user_id", auth.user.id);
    if (projectError) throw projectError;

    await admin.from("project_reward_tiers").delete().eq("project_id", row.project_id);
    if (value.tiers.length) {
      const { error: tierError } = await admin.from("project_reward_tiers").insert(
        value.tiers.map((tier, index) => ({
          project_id: row.project_id,
          user_id: auth.user.id,
          name: tier.name,
          price_cad: tier.price_cad,
          perks: tier.perks || null,
          sort_order: index,
        })),
      );
      if (tierError) throw tierError;
    }

    const pitchUrl = `${APP_ORIGIN}/pitch/${row.project_id}`;
    const { error: importError } = await admin.from("rhozeland_handoff_imports").update({
      status: "published",
      pitch_url: pitchUrl,
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("id", row.id);
    if (importError) throw importError;

    return jsonResponse({
      project_id: row.project_id,
      pitch_url: pitchUrl,
      pitch_path: `/pitch/${row.project_id}`,
    });
  } catch (err) {
    console.error("publish-rhozeland-handoff", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "publish_failed" }, 500);
  }
});
