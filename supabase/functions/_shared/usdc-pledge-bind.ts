/**
 * Binds one USDC transfer to one pledge.
 * Memo, sender, and cluster checks live here so the quote math file stays small.
 */
import { usdcNetworkFromEnv, type UsdcNetwork } from "./usdc-pledge.ts";

type TokenBalance = {
  mint?: string;
  owner?: string;
  uiTokenAmount?: { amount?: string };
};

type TokenMeta = { preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] } | null | undefined;
type MintAccounts = { treasury: string; mint: string };
type ParsedMemoIx = { program?: string; parsed?: unknown };
type ClusterClaim = { claimed: string | null | undefined; network: UsdcNetwork };
type StoredCluster = { cluster: string | null | undefined; network: UsdcNetwork };

const KNOWN_CLUSTERS = new Set(["devnet", "mainnet", "mainnet-beta"]);

/** Unique memo that binds one USDC transfer to one pledge id. */
export function usdcPledgeMemo(input: { pledgeId: string }): string {
  return `rhoze:usdc-pledge|${input.pledgeId}`;
}

/** True when the confirmed transaction carries this pledge's memo. */
export function memoBindsPledge(input: { memos: string[]; pledgeId: string }): boolean {
  const expected = usdcPledgeMemo({ pledgeId: input.pledgeId });
  return input.memos.some((memo) => memo.trim() === expected);
}

/** Cluster string Phase 2 writes on the pledge row. */
export function clusterForNetwork(network: UsdcNetwork): "devnet" | "mainnet-beta" {
  return network === "mainnet" ? "mainnet-beta" : "devnet";
}

function normalizedCluster(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function isKnownCluster(value: string): boolean {
  return KNOWN_CLUSTERS.has(value);
}

function clusterFitsMainnet(cluster: string): boolean {
  if (cluster === "mainnet") return true;
  return cluster === "mainnet-beta";
}

/** True when a stored cluster belongs to the live USDC network. Null is a Square row. */
export function clusterMatchesNetwork(input: StoredCluster): boolean {
  if (!input.cluster) return true;
  if (input.network === "mainnet") return clusterFitsMainnet(input.cluster);
  return input.cluster === "devnet";
}

/** True when the browser and the edge function named the same cluster. */
export function claimedNetworkMatches(input: ClusterClaim): boolean {
  const raw = normalizedCluster(input.claimed);
  if (!isKnownCluster(raw)) return false;
  return usdcNetworkFromEnv(raw) === input.network;
}

function memoFromIx(ix: ParsedMemoIx): string | null {
  if (ix.program !== "spl-memo") return null;
  if (typeof ix.parsed !== "string") return null;
  const text = ix.parsed.trim();
  return text || null;
}

/** Pull memo strings out of a parsed Solana transaction. */
export function memoTextsFromParsed(instructions: ParsedMemoIx[] | undefined): string[] {
  const memos: string[] = [];
  for (const ix of instructions ?? []) {
    const memo = memoFromIx(ix);
    if (memo) memos.push(memo);
  }
  return memos;
}

function tokenRows(meta: TokenMeta): TokenBalance[] {
  return [...(meta?.preTokenBalances ?? []), ...(meta?.postTokenBalances ?? [])];
}

function isSenderRow(row: TokenBalance, accounts: MintAccounts): boolean {
  if (row.mint !== accounts.mint) return false;
  if (!row.owner) return false;
  return row.owner !== accounts.treasury;
}

function senderOwners(meta: TokenMeta, accounts: MintAccounts): string[] {
  const owners: string[] = [];
  for (const row of tokenRows(meta)) {
    if (!isSenderRow(row, accounts)) continue;
    if (!owners.includes(row.owner as string)) owners.push(row.owner as string);
  }
  return owners;
}

function sumOwnerMint(rows: TokenBalance[] | undefined, accounts: { owner: string; mint: string }): number {
  let total = 0;
  for (const row of rows ?? []) {
    if (row.owner !== accounts.owner) continue;
    if (row.mint !== accounts.mint) continue;
    total += Number(row.uiTokenAmount?.amount ?? 0) || 0;
  }
  return total;
}

function ownerSent(meta: TokenMeta, accounts: { owner: string; mint: string }): number {
  const before = sumOwnerMint(meta?.preTokenBalances, accounts);
  const after = sumOwnerMint(meta?.postTokenBalances, accounts);
  return before - after;
}

/** Wallet whose USDC balance dropped in this transfer. */
export function usdcSenderFromBalances(meta: TokenMeta, accounts: MintAccounts): string | null {
  for (const owner of senderOwners(meta, accounts)) {
    if (ownerSent(meta, { owner, mint: accounts.mint }) > 0) return owner;
  }
  return null;
}
