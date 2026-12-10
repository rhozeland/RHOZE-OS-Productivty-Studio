/**
 * rhozeland.com sends a project here. RhozeOS stores the published card
 * and the team roster. It does not create invites or applications.
 * Tokenize is a toggle plus a mint. This function does not launch a coin.
 */
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const secret = Deno.env.get("DISTRIBUTION_HANDOFF_SECRET")?.trim() ?? "";
    const sent = req.headers.get("x-distribution-secret") ?? "";
    if (!secret || sent !== secret) {
      return jsonResponse({ error: "Rhozeland distribution secret is missing or does not match" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? "").trim();
    if (!title) return jsonResponse({ error: "title is required" }, 400);

    const team = Array.isArray(body.team) ? body.team : [];
    const projectId = typeof body.project_id === "string" && body.project_id ? body.project_id : null;
    const coinMint = typeof body.coin_mint === "string" ? body.coin_mint.trim() : "";
    if (coinMint && !MINT_RE.test(coinMint)) {
      return jsonResponse({ error: "coin_mint must be a Solana token address" }, 400);
    }
    const tokenized = body.tokenized === true && !!coinMint;

    const admin = serviceClient();
    const { data: handoff, error } = await admin
      .from("distribution_handoffs")
      .insert({
        project_id: projectId,
        title,
        cover_url: body.cover_url ?? body.cover ?? null,
        creator_name: body.creator_name ?? body.creator ?? null,
        pitch: body.pitch ?? null,
        goal_cad: body.goal_cad ?? body.goal ?? null,
        slug: body.slug ?? null,
        tokenized,
        coin_mint: coinMint || null,
        published: body.published !== false,
      })
      .select("id, project_id")
      .single();
    if (error) throw error;

    const members = [];
    for (const person of team) {
      const displayName = String(person?.display_name ?? person?.name ?? "").trim();
      const role = String(person?.role ?? "").trim();
      if (!displayName || !role) continue;
      const wallet = typeof person?.wallet === "string" ? person.wallet.trim() : "";
      const suggested = person?.suggested_split_percent ?? person?.suggested_split ?? null;
      const { data: member, error: memberError } = await admin
        .from("project_members")
        .insert({
          handoff_id: handoff.id,
          project_id: projectId,
          display_name: displayName,
          role,
          wallet: wallet || null,
          suggested_split_percent: suggested == null || suggested === "" ? null : Number(suggested),
        })
        .select("id, suggested_split_percent")
        .single();
      if (memberError) throw memberError;
      members.push(member);
    }

    if (projectId && coinMint) {
      const symbol = String(body.symbol ?? body.ticker ?? "COIN").trim() || "COIN";
      await admin.from("project_coins").upsert({
        project_id: projectId,
        mint: coinMint,
        symbol,
        supply: body.supply == null || body.supply === "" ? null : Number(body.supply),
        network: "devnet",
        enabled: tokenized,
      }, { onConflict: "project_id" });
      await admin.from("projects").update({
        backer_tokenized: tokenized,
        linked_token_mint: coinMint,
        linked_token_ticker: symbol,
      }).eq("id", projectId);
    } else if (projectId) {
      await admin.from("projects").update({ backer_tokenized: false }).eq("id", projectId);
    }

    if (projectId) {
      const suggested = members
        .filter((row) => row.suggested_split_percent != null)
        .map((row) => ({ member_id: row.id, percent: Number(row.suggested_split_percent) }));
      const total = suggested.reduce((sum, row) => sum + row.percent, 0);
      if (suggested.length && Math.round(total * 100) / 100 === 100) {
        await admin.rpc("replace_collab_splits", { _project_id: projectId, _splits: suggested });
      }
    }

    return jsonResponse({
      id: handoff.id,
      project_id: projectId,
      pitch_url: `/pitch/${handoff.id}`,
      member_count: members.length,
      tokenized,
    });
  } catch (err) {
    console.error("distribution-handoff", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not store the distribution handoff" }, 500);
  }
});

