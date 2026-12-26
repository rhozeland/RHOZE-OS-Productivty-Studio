/**
 * Backstage opens when the caller holds an issued Backer Pass for the pitch,
 * or holds the project coin. Square fans may have no wallet, so a signed-in
 * backer_id also counts. Mainnet and DevNet passes both unlock.
 */
import { Connection, PublicKey, clusterApiUrl } from "https://esm.sh/@solana/web3.js@1.98.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { configuredNetwork } from "../_shared/verify-usdc-pledge.ts";
import { passRpcUrl } from "../_shared/anchor-backer-pass.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const projectId = String(body.project_id ?? body.pitch_id ?? "");
    const wallet = String(body.wallet ?? "").trim();
    const auth = await requireUser(req);
    const userId = "userId" in auth ? auth.userId : "";
    if (!projectId) {
      return jsonResponse({ error: "project_id and wallet are required" }, 400);
    }
    if (!wallet && !userId) {
      return jsonResponse({ error: "project_id and wallet are required" }, 400);
    }

    const admin = serviceClient();
    const pass = await findIssuedPass(admin, projectId, wallet, userId);

    let holdsCoin = false;
    let coinSymbol: string | null = null;
    const { data: coin } = await admin
      .from("project_coins")
      .select("mint, symbol, enabled, network")
      .eq("project_id", projectId)
      .maybeSingle();
    const network = configuredNetwork();
    const mint = coin?.enabled && wallet ? coin.mint : null;
    coinSymbol = coin?.symbol ?? null;
    if (mint && wallet) {
      holdsCoin = await walletHoldsMint(wallet, mint, coin?.network === "mainnet" || network === "mainnet");
    }

    const unlocked = !!pass || holdsCoin;
    return jsonResponse({
      unlocked,
      perks_open: unlocked,
      via_pass: !!pass,
      via_coin: holdsCoin,
      coin_symbol: coinSymbol,
      network: pass?.network ?? network,
      on_chain_mint: pass?.on_chain_mint ?? null,
      reason: unlocked ? null : "Back this pitch to unlock Backstage",
    });
  } catch (err) {
    console.error("holder-gate", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not check holder access" }, 500);
  }
});

type Admin = ReturnType<typeof serviceClient>;

async function findIssuedPass(admin: Admin, projectId: string, wallet: string, userId: string) {
  if (wallet) {
    const { data } = await admin
      .from("backer_passes")
      .select("id, network, on_chain_mint")
      .eq("status", "issued")
      .eq("wallet", wallet)
      .or(`project_id.eq.${projectId},pitch_id.eq.${projectId}`)
      .limit(1)
      .maybeSingle();
    if (data) return data;
  }
  if (!userId) return null;
  const { data } = await admin
    .from("backer_passes")
    .select("id, network, on_chain_mint")
    .eq("status", "issued")
    .eq("backer_id", userId)
    .or(`project_id.eq.${projectId},pitch_id.eq.${projectId}`)
    .limit(1)
    .maybeSingle();
  return data;
}

async function walletHoldsMint(wallet: string, mint: string, mainnet: boolean): Promise<boolean> {
  try {
    const rpc = mainnet ? passRpcUrl("mainnet") : clusterApiUrl("devnet");
    const connection = new Connection(rpc, "confirmed");
    const accounts = await connection.getParsedTokenAccountsByOwner(
      new PublicKey(wallet),
      { mint: new PublicKey(mint) },
    );
    return accounts.value.some((row) => {
      const amount = row.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0;
      return Number(amount) > 0;
    });
  } catch {
    return false;
  }
}
