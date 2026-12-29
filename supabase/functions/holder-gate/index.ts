/**
 * Backstage opens when the signed-in caller owns an issued Backer Pass for
 * the pitch, or holds the project coin in their verified wallet.
 * On Cozal, the pass must come from a paid Backstage or Producer Circle pledge.
 * Square fans may have no wallet, so backer_id matching auth.uid() is enough.
 * A wallet string from the browser is ignored unless it is that verified wallet.
 */
import { Connection, PublicKey, clusterApiUrl } from "https://esm.sh/@solana/web3.js@1.98.4";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { requireUser, serviceClient } from "../_shared/edge-auth.ts";
import { configuredNetwork } from "../_shared/verify-usdc-pledge.ts";
import { passRpcUrl } from "../_shared/anchor-backer-pass.ts";
import { passBelongsToUser, pledgeOpensBackstage, verifiedWallet, type IssuedPass } from "../_shared/holder-gate-access.ts";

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
    const pass = await findOwnedPass(admin, { projectId, userId: auth.userId });
    const owned = passBelongsToUser(pass, auth.userId) ? pass : null;
    const pledgeOpen = await paidPledgeOpensBackstage(admin, { projectId, userId: auth.userId, owned });

    const coin = await loadCoin(admin, projectId);
    const wallet = await loadVerifiedWallet(admin, auth.userId);
    const holdsCoin = await checkCoin({ wallet, coin });

    const unlocked = pledgeOpen || holdsCoin;
    return jsonResponse({
      unlocked,
      perks_open: unlocked,
      via_pass: !!owned,
      via_coin: holdsCoin,
      coin_symbol: coin?.symbol ?? null,
      network: owned?.network ?? configuredNetwork(),
      on_chain_mint: owned?.on_chain_mint ?? null,
      reason: unlocked ? null : "Backstage opens at the Backstage reward",
    });
  } catch (err) {
    console.error("holder-gate", err instanceof Error ? err.message : "error");
    return jsonResponse({ error: "Could not check holder access" }, 500);
  }
});

type Admin = ReturnType<typeof serviceClient>;

type PassLookup = { projectId: string; userId: string };
type OwnedPass = IssuedPass & { pledge_id?: string | null };
type CoinRow = { mint: string; enabled: boolean; network: string | null };
type CoinCheck = { wallet: string | null; coin: CoinRow | null };
type MintHold = { wallet: string; mint: string; mainnet: boolean };

async function findOwnedPass(admin: Admin, lookup: PassLookup): Promise<OwnedPass | null> {
  const { data } = await admin
    .from("backer_passes")
    .select("id, backer_id, network, on_chain_mint, pledge_id")
    .eq("status", "issued")
    .eq("backer_id", lookup.userId)
    .or(`project_id.eq.${lookup.projectId},pitch_id.eq.${lookup.projectId}`)
    .limit(1)
    .maybeSingle();
  return data as OwnedPass | null;
}

/** Any paid pledge on this pitch can open Backstage. Cozal still needs the Backstage amount. */
async function paidPledgeOpensBackstage(
  admin: Admin,
  lookup: { projectId: string; userId: string; owned: OwnedPass | null },
): Promise<boolean> {
  const { data } = await admin
    .from("pledges")
    .select("amount_cad, reward_tier, status, pitch_id")
    .eq("pitch_id", lookup.projectId)
    .eq("backer_id", lookup.userId)
    .eq("status", "paid");
  const pledges = Array.isArray(data) ? data : [];
  if (pledges.some((row) => pledgeOpensBackstage({
    pitchId: String(row.pitch_id ?? lookup.projectId),
    amountCad: Number(row.amount_cad) || 0,
    rewardTier: typeof row.reward_tier === "string" ? row.reward_tier : null,
    status: String(row.status ?? ""),
  }))) return true;
  // Older passes with no pledge row still open Backstage on pitches other than Cozal.
  if (!lookup.owned) return false;
  return lookup.projectId !== "33333333-3333-4333-8333-333333333333";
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
  return data as CoinRow | null;
}

function coinReady(check: CoinCheck): check is { wallet: string; coin: CoinRow } {
  if (!check.wallet) return false;
  if (!check.coin) return false;
  if (!check.coin.enabled) return false;
  return !!check.coin.mint;
}

function coinOnMainnet(coin: CoinRow): boolean {
  if (coin.network === "mainnet") return true;
  return configuredNetwork() === "mainnet";
}

async function checkCoin(check: CoinCheck): Promise<boolean> {
  if (!coinReady(check)) return false;
  return walletHoldsMint({ wallet: check.wallet, mint: check.coin.mint, mainnet: coinOnMainnet(check.coin) });
}

function tokenAmount(row: { account: { data: { parsed?: { info?: { tokenAmount?: { uiAmount?: number | null } } } } } }): number {
  return Number(row.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0);
}

async function walletHoldsMint(hold: MintHold): Promise<boolean> {
  try {
    const rpc = hold.mainnet ? passRpcUrl("mainnet") : clusterApiUrl("devnet");
    const connection = new Connection(rpc, "confirmed");
    const accounts = await connection.getParsedTokenAccountsByOwner(
      new PublicKey(hold.wallet),
      { mint: new PublicKey(hold.mint) },
    );
    return accounts.value.some((row) => tokenAmount(row) > 0);
  } catch {
    return false;
  }
}
