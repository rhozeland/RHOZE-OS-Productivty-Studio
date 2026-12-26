/**
 * Backstage opens when the signed-in caller owns an issued Backer Pass for
 * the pitch, or holds the project coin in their verified wallet.
 * Square fans may have no wallet, so backer_id matching auth.uid() is enough.
 * A wallet string from the browser is ignored unless it is that verified wallet.
 */
import { Connection, PublicKey, clusterApiUrl } from "https://esm.sh/@solana/web3.js@1.98.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { configuredNetwork } from "../_shared/verify-usdc-pledge.ts";
import { passRpcUrl } from "../_shared/anchor-backer-pass.ts";
import { passBelongsToUser, verifiedWallet, type IssuedPass } from "../_shared/holder-gate-access.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = await requireUser(req);
    if ("response" in auth) return auth.response;

    const body = await req.json().catch(() => ({}));
    const projectId = String(body.project_id ?? body.pitch_id ?? "");
    if (!projectId) {
      return jsonResponse({ error: "project_id is required" }, 400);
    }

    const admin = serviceClient();
    const pass = await findOwnedPass(admin, projectId, auth.userId);
    const owned = passBelongsToUser(pass, auth.userId) ? pass : null;

    const coin = await loadCoin(admin, projectId);
    const wallet = await loadVerifiedWallet(admin, auth.userId);
    const holdsCoin = await checkCoin(wallet, coin);

    const unlocked = !!owned || holdsCoin;
    return jsonResponse({
      unlocked,
      perks_open: unlocked,
      via_pass: !!owned,
      via_coin: holdsCoin,
      coin_symbol: coin?.symbol ?? null,
      network: owned?.network ?? configuredNetwork(),
      on_chain_mint: owned?.on_chain_mint ?? null,
      reason: unlocked ? null : "Back this pitch to unlock Backstage",
    });
  } catch (err) {
    console.error("holder-gate", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not check holder access" }, 500);
  }
});

type Admin = ReturnType<typeof serviceClient>;

async function findOwnedPass(admin: Admin, projectId: string, userId: string): Promise<IssuedPass | null> {
  const { data } = await admin
    .from("backer_passes")
    .select("id, backer_id, network, on_chain_mint")
    .eq("status", "issued")
    .eq("backer_id", userId)
    .or(`project_id.eq.${projectId},pitch_id.eq.${projectId}`)
    .limit(1)
    .maybeSingle();
  return data as IssuedPass | null;
}

async function loadVerifiedWallet(admin: Admin, userId: string): Promise<string | null> {
  const { data } = await admin
    .from("profiles")
    .select("wallet_address, wallet_locked")
    .eq("user_id", userId)
    .maybeSingle();
  return verifiedWallet(data);
}

async function loadCoin(admin: Admin, projectId: string) {
  const { data } = await admin
    .from("project_coins")
    .select("mint, symbol, enabled, network")
    .eq("project_id", projectId)
    .maybeSingle();
  return data;
}

type CoinRow = { mint: string; enabled: boolean; network: string | null };

function coinReady(wallet: string | null, coin: CoinRow | null): wallet is string {
  if (!wallet) return false;
  if (!coin) return false;
  if (!coin.enabled) return false;
  return !!coin.mint;
}

function coinOnMainnet(coin: CoinRow): boolean {
  if (coin.network === "mainnet") return true;
  return configuredNetwork() === "mainnet";
}

async function checkCoin(wallet: string | null, coin: CoinRow | null): Promise<boolean> {
  if (!coin) return false;
  if (!coinReady(wallet, coin)) return false;
  return walletHoldsMint(wallet, coin.mint, coinOnMainnet(coin));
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
