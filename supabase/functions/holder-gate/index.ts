/**
 * A supporters-only post opens when the wallet holds a DevNet pass
 * for the project, or holds the project coin on DevNet.
 * Mainnet balances are not checked.
 */
import { Connection, PublicKey, clusterApiUrl } from "https://esm.sh/@solana/web3.js@1.98.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { serviceClient } from "../_shared/edge-auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const projectId = String(body.project_id ?? "");
    const wallet = String(body.wallet ?? "").trim();
    if (!projectId || !wallet) {
      return jsonResponse({ error: "project_id and wallet are required" }, 400);
    }

    const admin = serviceClient();
    const { data: pass } = await admin
      .from("backer_passes")
      .select("id")
      .eq("project_id", projectId)
      .eq("wallet", wallet)
      .eq("status", "issued")
      .eq("network", "devnet")
      .limit(1)
      .maybeSingle();

    let holdsCoin = false;
    let coinSymbol: string | null = null;
    const { data: coin } = await admin
      .from("project_coins")
      .select("mint, symbol, enabled, network")
      .eq("project_id", projectId)
      .maybeSingle();
    // The toggle is optional. A stored mint that is switched off does not gate.
    const mint = coin?.enabled && coin.network === "devnet" ? coin.mint : null;
    coinSymbol = coin?.symbol ?? null;
    if (mint) {
      try {
        const connection = new Connection(clusterApiUrl("devnet"), "confirmed");
        const accounts = await connection.getParsedTokenAccountsByOwner(
          new PublicKey(wallet),
          { mint: new PublicKey(mint) },
        );
        holdsCoin = accounts.value.some((row) => {
          const amount = row.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0;
          return Number(amount) > 0;
        });
      } catch {
        holdsCoin = false;
      }
    }

    const unlocked = !!pass || holdsCoin;
    return jsonResponse({
      unlocked,
      perks_open: unlocked,
      via_pass: !!pass,
      via_coin: holdsCoin,
      coin_symbol: coinSymbol,
      network: "devnet",
      reason: unlocked ? null : "No DevNet pass and no DevNet balance of this project's coin",
    });
  } catch (err) {
    console.error("holder-gate", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not check holder access" }, 500);
  }
});

