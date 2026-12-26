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
