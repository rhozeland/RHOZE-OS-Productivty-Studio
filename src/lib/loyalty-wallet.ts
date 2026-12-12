/**
 * $RHOZE Loyalty Wallet helpers. The wallet itself is created and held by
 * Privy; this app only ever reads its public address.
 */
export const RHOZE_MINT = "7khGn21aGKKAPi1LZF5EsdECdtyDcnYHtMKELrZDpump";

export const LOYALTY_COPY =
  "Earn $RHOZE loyalty points from projects and drops—spend inside Rhozeland or withdraw to any Solana wallet anytime.";
export const LOYALTY_PENDING_COPY =
  "Embedded wallets are coming online — your loyalty points are tracked on your account in the meantime.";

export const DEFAULT_PRIVY_APP_ID = "cmxkrwy1101xq0gidkxfho8cm";

/** Use the public default unless overridden; an explicit empty override disables Privy. */
export function privyAppId(): string | null {
  const id = (import.meta.env.VITE_PRIVY_APP_ID ?? DEFAULT_PRIVY_APP_ID).trim();
  return id ? id : null;
}

export const shortAddress = (address: string) =>
  address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;

interface LinkedAccountLike {
  type?: string;
  chainType?: string;
  walletClientType?: string;
  address?: string;
}

/** The embedded (Privy-held) Solana wallet among a user's linked accounts. */
export function embeddedSolanaAddress(accounts: readonly LinkedAccountLike[] | null | undefined): string | null {
  const wallet = (accounts ?? []).find(
    (account) =>
      account.type === "wallet" &&
      account.chainType === "solana" &&
      (account.walletClientType === "privy" || account.walletClientType === "privy-v2") &&
      !!account.address,
  );
  return wallet?.address ?? null;
}

/** Reads the on-chain $RHOZE balance through the existing balance function. Null when it cannot be read. */
export async function fetchRhozeBalance(wallet: string): Promise<number | null> {
  try {
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/check-rhoze-balance?wallet=${encodeURIComponent(wallet)}`,
      { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } },
    );
    if (!res.ok) return null;
    const body = await res.json();
    return typeof body?.balance === "number" && Number.isFinite(body.balance) ? body.balance : null;
  } catch {
    return null;
  }
}
