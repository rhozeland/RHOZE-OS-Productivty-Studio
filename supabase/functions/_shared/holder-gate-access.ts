/**
 * Backstage unlock rules.
 * A pass opens only for the signed-in owner. A coin opens only for that
 * account's verified wallet. A client-supplied wallet string is never enough.
 */

export type IssuedPass = {
  id: string;
  backer_id: string;
  network: string | null;
  on_chain_mint: string | null;
};

export type WalletProfile = {
  wallet_address: string | null;
  wallet_locked: boolean;
};

/** True when this issued pass belongs to the signed-in account. */
export function passBelongsToUser(pass: IssuedPass | null, userId: string): boolean {
  return !!pass && !!userId && pass.backer_id === userId;
}

/** Verified profile wallet, or null when the account never locked a wallet. */
export function verifiedWallet(profile: WalletProfile | null): string | null {
  if (!profile?.wallet_locked) return null;
  const wallet = (profile.wallet_address ?? "").trim();
  return wallet || null;
}

const COZAL_PITCH_ID = "33333333-3333-4333-8333-333333333333";
const BACKSTAGE_MIN_CAD = 100;

/** Cozal Backstage opens at the Backstage reward. Other pitches still open on any paid pass. */
export function pledgeOpensBackstage(input: {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
  status: string;
}): boolean {
  if (input.status !== "paid") return false;
  if (input.pitchId !== COZAL_PITCH_ID) return true;
  if (input.amountCad >= BACKSTAGE_MIN_CAD) return true;
  const tier = (input.rewardTier ?? "").trim().toLowerCase();
  return tier === "backstage" || tier === "producer circle";
}
