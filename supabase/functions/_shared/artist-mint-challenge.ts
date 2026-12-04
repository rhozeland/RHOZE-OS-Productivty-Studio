export interface ArtistMintChallenge {
  id: string;
  user_id: string;
  creator_token_id: string | null;
  mint_address: string;
  token_ticker: string | null;
  token_name: string | null;
  token_updated_at: string | null;
  profile_submitted_at: string | null;
  creator_wallet: string;
  message: string;
  expires_at: string;
  consumed_at: string | null;
}

export interface ArtistMintApproval {
  creator_token_id: string;
  mint_address: string;
  ticker: string;
  approved_at: string;
  is_primary: boolean;
}

export type ArtistMintVerificationResult =
  | { ok: true; approval: ArtistMintApproval }
  | {
      ok: false;
      code:
        | "challenge_not_found"
        | "challenge_reused"
        | "challenge_expired"
        | "wallet_binding_unverified"
        | "invalid_signature"
        | "submission_changed"
        | "approval_failed";
      error?: string;
    };

export function buildArtistMintChallengeMessage(input: {
  creatorTokenId: string;
  mintAddress: string;
  ticker: string | null;
  name: string | null;
  creatorWallet: string;
  userId: string;
  tokenUpdatedAt: string;
  legacyProfilePending: boolean;
  profilePendingMint: string | null;
  profilePendingTicker: string | null;
  profileSubmittedAt: string | null;
  challengeId: string;
  issuedAt: string;
  expiresAt: string;
}): string {
  return [
    "Rhozeland artist mint ownership verification",
    `Creator token: ${input.creatorTokenId}`,
    `Mint: ${input.mintAddress}`,
    `Ticker: ${input.ticker ?? "(not set)"}`,
    `Name: ${input.name ?? "(not set)"}`,
    `Creator wallet: ${input.creatorWallet}`,
    `Rhozeland user: ${input.userId}`,
    `Token submission updated: ${input.tokenUpdatedAt}`,
    `Legacy profile pending: ${input.legacyProfilePending ? "yes" : "no"}`,
    `Legacy profile mint: ${input.profilePendingMint ?? "(not linked)"}`,
    `Legacy profile ticker: ${input.profilePendingTicker ?? "(not linked)"}`,
    `Legacy profile submission: ${input.profileSubmittedAt ?? "(not linked)"}`,
    `Challenge: ${input.challengeId}`,
    `Issued: ${input.issuedAt}`,
    `Expires: ${input.expiresAt}`,
    "Sign this message to prove control of the creator wallet. This is not a transaction and does not spend SOL.",
  ].join("\n");
}

export async function verifyAndApproveArtistMintChallenge(
  challenge: ArtistMintChallenge,
  userId: string,
  signature: string,
  options: {
    now: number;
    verifySignature: (message: string, signature: string, wallet: string) => boolean;
    approve: (
      challengeId: string,
      userId: string,
    ) => Promise<{ data: unknown; error: { message?: string } | null }>;
  },
): Promise<ArtistMintVerificationResult> {
  if (
    challenge.user_id !== userId ||
    !challenge.creator_token_id ||
    !challenge.token_updated_at
  ) {
    return { ok: false, code: "challenge_not_found" };
  }

  if (challenge.consumed_at) {
    return { ok: false, code: "challenge_reused" };
  }

  if (new Date(challenge.expires_at).getTime() <= options.now) {
    return { ok: false, code: "challenge_expired" };
  }

  if (!options.verifySignature(challenge.message, signature, challenge.creator_wallet)) {
    return { ok: false, code: "invalid_signature" };
  }

  const { data, error } = await options.approve(challenge.id, userId);
  if (error) {
    const message = error.message ?? "";
    if (/creator_token_challenge_expired/i.test(message)) {
      return { ok: false, code: "challenge_expired", error: message };
    }
    if (/creator_token_challenge_reused/i.test(message)) {
      return { ok: false, code: "challenge_reused", error: message };
    }
    if (/creator_wallet_binding_unverified/i.test(message)) {
      return { ok: false, code: "wallet_binding_unverified", error: message };
    }
    return { ok: false, code: "approval_failed", error: message };
  }

  const approval = Array.isArray(data) ? data[0] : data;
  if (!approval || typeof approval !== "object") {
    return { ok: false, code: "submission_changed" };
  }

  return { ok: true, approval: approval as ArtistMintApproval };
}
