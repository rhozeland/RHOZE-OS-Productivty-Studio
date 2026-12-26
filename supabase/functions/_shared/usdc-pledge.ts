/**
 * USDC pledge math for fan backing.
 * CoinGecko prices the CAD amount in USD, and USDC is treated as one dollar.
 * Edge functions and the React app both import this file so the sheet
 * cannot show one number and settle another.
 */

/** Circle USDC on Solana mainnet. */
export const MAINNET_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/** Circle USDC on Solana DevNet. Used when the app is not on mainnet. */
export const DEVNET_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

/** USDC uses 6 decimal places. 1 USDC is 1_000_000 base units. */
export const USDC_DECIMALS = 6;
export const USDC_UNITS = 1_000_000;

/** Payment may land 1% under the quote, matching the SOL settlement rule. */
export const USDC_SLIPPAGE = 0.01;

export type UsdcNetwork = "devnet" | "mainnet";

export type PassAnchorInput = {
  pitchId: string;
  pledgeId: string;
  backerId: string;
  amountCad: number;
};

/** Map Vite / Solana env strings onto the two clusters this desk uses. */
export function usdcNetworkFromEnv(value: string | undefined | null): UsdcNetwork {
  const trimmed = (value ?? "").trim().toLowerCase();
  // Production configs often say mainnet-beta, which is the same cluster as mainnet.
  if (trimmed === "mainnet" || trimmed === "mainnet-beta") return "mainnet";
  return "devnet";
}

export function usdcMintFor(network: UsdcNetwork): string {
  return network === "mainnet" ? MAINNET_USDC_MINT : DEVNET_USDC_MINT;
}

/** Turn a CoinGecko USD amount into USDC base units. */
export function usdToUsdcUnits(amountUsd: number): number | null {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) return null;
  const units = Math.round(amountUsd * USDC_UNITS);
  return units > 0 ? units : null;
}

export function usdcUnitsToUsd(units: number): number {
  return units / USDC_UNITS;
}

function usableUnits(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** True when the treasury received at least 99% of the quoted USDC. */
export function usdcPaymentWithinQuote(receivedUnits: number, quotedUnits: number): boolean {
  if (!usableUnits(receivedUnits) || !usableUnits(quotedUnits)) return false;
  const floor = quotedUnits * (1 - USDC_SLIPPAGE);
  return receivedUnits + 1e-9 >= floor;
}

/** Live "Backer #N" copy. Zero backers still reads as the first seat, never as a token stat. */
export function backerSeatLabel(count: number): string {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (safe <= 0) return "Be Backer #1";
  return `Backer #${safe}`;
}

type TokenBalance = {
  mint?: string;
  owner?: string;
  uiTokenAmount?: { amount?: string };
};

/** How many USDC base units the treasury gained in this transaction. */
export function usdcReceivedByTreasury(
  meta: { preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] } | null | undefined,
  treasury: string,
  mint: string,
): number {
  const pre = sumOwnerMint(meta?.preTokenBalances, treasury, mint);
  const post = sumOwnerMint(meta?.postTokenBalances, treasury, mint);
  return Math.max(0, post - pre);
}

function sumOwnerMint(rows: TokenBalance[] | undefined, owner: string, mint: string): number {
  let total = 0;
  for (const row of rows ?? []) {
    if (row.owner !== owner || row.mint !== mint) continue;
    total += Number(row.uiTokenAmount?.amount ?? 0) || 0;
  }
  return total;
}

/** Memo text stored on chain as the Backer Pass receipt. */
export function passMemo(input: { pitchId: string; pledgeId: string; amountCad: number }): string {
  return [
    "rhoze:backer-pass",
    `pitch:${input.pitchId.slice(0, 8)}`,
    `pledge:${input.pledgeId.slice(0, 8)}`,
    `cad:${input.amountCad}`,
    `ts:${Math.floor(Date.now() / 1000)}`,
  ].join("|");
}

/** Unique memo that binds one USDC transfer to one pledge id. */
export function usdcPledgeMemo(pledgeId: string): string {
  return `rhoze:usdc-pledge|${pledgeId}`;
}

/** True when the confirmed transaction carries this pledge's memo. */
export function memoBindsPledge(memos: string[], pledgeId: string): boolean {
  const expected = usdcPledgeMemo(pledgeId);
  return memos.some((memo) => memo.trim() === expected);
}

/** Cluster string Phase 2 writes on the pledge row. */
export function clusterForNetwork(network: UsdcNetwork): "devnet" | "mainnet-beta" {
  return network === "mainnet" ? "mainnet-beta" : "devnet";
}

const KNOWN_CLUSTERS = new Set(["devnet", "mainnet", "mainnet-beta"]);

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
export function clusterMatchesNetwork(cluster: string | null | undefined, network: UsdcNetwork): boolean {
  if (!cluster) return true;
  if (network === "mainnet") return clusterFitsMainnet(cluster);
  return cluster === "devnet";
}

/** True when the browser and the edge function named the same cluster. */
export function claimedNetworkMatches(input: {
  claimed: string | null | undefined;
  network: UsdcNetwork;
}): boolean {
  const raw = normalizedCluster(input.claimed);
  if (!isKnownCluster(raw)) return false;
  return usdcNetworkFromEnv(raw) === input.network;
}

type ParsedMemoIx = {
  program?: string;
  programId?: string;
  parsed?: unknown;
};

type TokenMeta = { preTokenBalances?: TokenBalance[]; postTokenBalances?: TokenBalance[] } | null | undefined;

type MintAccounts = { treasury: string; mint: string };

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

function ownerSent(meta: TokenMeta, owner: string, mint: string): number {
  const before = sumOwnerMint(meta?.preTokenBalances, owner, mint);
  const after = sumOwnerMint(meta?.postTokenBalances, owner, mint);
  return before - after;
}

/** Wallet whose USDC balance dropped in this transfer. */
export function usdcSenderFromBalances(meta: TokenMeta, accounts: MintAccounts): string | null {
  for (const owner of senderOwners(meta, accounts)) {
    if (ownerSent(meta, owner, accounts.mint) > 0) return owner;
  }
  return null;
}
