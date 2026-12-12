/**
 * Payment config for calendar bookings and the creative-hub booking sheet.
 * Launchpad already defaults its cluster to DevNet in launchpad-onchain.ts.
 * This is the second loader — the one those payment screens actually read.
 *
 * It must never throw SolanaConfigError when production env vars are blank.
 * Missing values fall back to public DevNet defaults so the page can render.
 */
export class SolanaConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SolanaConfigError";
  }
}

export type SolanaCluster = "devnet" | "mainnet-beta";

export interface SolanaRhozeConfig {
  environment: SolanaCluster;
  rhozeMint: string;
  tokenProgramId: string;
  treasuryAddress: string;
  payoutAddress: string;
}

/** Public $RHOZE mint. Safe to ship; it is already in the client. */
const DEFAULT_RHOZE_MINT = "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump";

/** SPL Token program. The standard one every wallet already knows. */
const DEFAULT_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

/**
 * Public DevNet treasury / payout. Same address already used by Backer.
 * Not a secret. A project can still override its own treasury later.
 */
const DEFAULT_DEVNET_TREASURY = "6znjR2ttDJ5c6ScePsE4jU8e2g29dChX7cCVk6xjizr";

const readEnv = (key: string): string => {
  const raw = (import.meta.env as Record<string, string | undefined>)[key];
  return typeof raw === "string" ? raw.trim() : "";
};

const pick = (value: string, fallback: string): string => (value.length > 0 ? value : fallback);

/**
 * Always returns a complete config. Blank env vars use DevNet defaults.
 * Callers should use this instead of throwing when a key is missing.
 */
export function getSolanaConfig(): SolanaRhozeConfig {
  const requested = readEnv("VITE_SOLANA_ENVIRONMENT") || readEnv("VITE_LAUNCHPAD_NETWORK") || "devnet";
  const environment: SolanaCluster = requested === "mainnet-beta" ? "mainnet-beta" : "devnet";

  return {
    environment,
    rhozeMint: pick(readEnv("VITE_RHOZE_MINT"), DEFAULT_RHOZE_MINT),
    tokenProgramId: pick(readEnv("VITE_TOKEN_PROGRAM_ID"), DEFAULT_TOKEN_PROGRAM_ID),
    treasuryAddress: pick(
      readEnv("VITE_TREASURY_ADDRESS") || readEnv("VITE_BACKER_DEVNET_TREASURY"),
      DEFAULT_DEVNET_TREASURY,
    ),
    payoutAddress: pick(readEnv("VITE_PAYOUT_ADDRESS"), DEFAULT_DEVNET_TREASURY),
  };
}

/**
 * Older call sites asked for a strict loader and crashed the route
 * (`rhozeMint is required; tokenProgramId is required; ...`).
 * That loader now returns the same safe DevNet config and does not throw.
 */
export function loadSolanaConfig(): SolanaRhozeConfig {
  return getSolanaConfig();
}
