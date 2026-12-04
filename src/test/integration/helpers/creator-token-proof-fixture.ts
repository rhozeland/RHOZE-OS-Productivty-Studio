import { randomBytes, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ed25519 } from "@noble/curves/ed25519";
import bs58 from "bs58";
import type { Pool } from "pg";
import {
  buildArtistMintChallengeMessage,
  verifyAndApproveArtistMintChallenge,
  type ArtistMintChallenge,
  type ArtistMintVerificationResult,
} from "../../../../supabase/functions/_shared/artist-mint-challenge";
import { verifyWalletMessage } from "../../../../supabase/functions/_shared/wallet-signature-verifier";

const signatureAdapter = {
  decodeBase58: (value: string) => Uint8Array.from(bs58.decode(value)),
  signatureLength: 64,
  publicKeyLength: 32,
  isOwnablePublicKey: (bytes: Uint8Array) => {
    try {
      return !ed25519.ExtendedPoint.fromHex(bytes).isSmallOrder();
    } catch {
      return false;
    }
  },
  verifyDetached: (message: Uint8Array, signature: Uint8Array, publicKey: Uint8Array) =>
    ed25519.verify(signature, message, publicKey),
};

interface CreatorTokenSnapshot {
  id: string;
  user_id: string;
  mint_address: string;
  ticker: string | null;
  name: string | null;
  status: string;
  updated_at: string;
}

export interface PreparedCreatorTokenApproval {
  challengeId: string;
  verify: () => Promise<ArtistMintVerificationResult>;
}

export interface VerifiedCreatorWalletFixture {
  walletAddress: string;
  signMessage: (message: string) => string;
  prepareApproval: (tokenId: string) => Promise<PreparedCreatorTokenApproval>;
  approve: (tokenId: string) => Promise<{
    challengeId: string;
    approval: Extract<ArtistMintVerificationResult, { ok: true }>['approval'];
  }>;
  attemptApproval: (tokenId: string) => Promise<{
    challengeId: string;
    result: ArtistMintVerificationResult;
  }>;
  cleanupChallenges: () => Promise<void>;
  cleanup: () => Promise<void>;
}

/**
 * Seeds the same linked-wallet proof state used by the Task156 integration
 * suite, then issues and signs exact creator-token snapshots through the
 * shared verifier before calling the service-only approval RPC.
 */
export async function createVerifiedCreatorWalletFixture(input: {
  serviceClient: SupabaseClient;
  pgPool: Pool;
  userId: string;
}): Promise<VerifiedCreatorWalletFixture> {
  const { serviceClient, pgPool, userId } = input;
  const walletSeed = Uint8Array.from(randomBytes(32));
  const walletAddress = bs58.encode(ed25519.getPublicKey(walletSeed));
  const walletProofId = randomUUID();
  const walletProofAt = new Date();
  const walletProofExpiresAt = new Date(walletProofAt.getTime() + 10 * 60_000);
  const challengeIds = new Set<string>();

  await pgPool.query(
    `UPDATE public.profiles
        SET wallet_address = $1,
            wallet_locked = true
      WHERE user_id = $2`,
    [walletAddress, userId],
  );
  await pgPool.query(
    `INSERT INTO public.wallet_verification_challenges
       (id, user_id, wallet_address, purpose, nonce, message, issued_at,
        expires_at, consumed_at, verified_at)
     VALUES ($1, $2, $3, 'rhoze-wallet-verification', $4, $5, $6, $7, $6, $6)`,
    [
      walletProofId,
      userId,
      walletAddress,
      randomUUID(),
      `Verified integration wallet ${walletAddress}`,
      walletProofAt.toISOString(),
      walletProofExpiresAt.toISOString(),
    ],
  );

  const prepareApproval = async (tokenId: string): Promise<PreparedCreatorTokenApproval> => {
    const { data: token, error: tokenError } = await serviceClient
      .from("creator_tokens")
      .select("id,user_id,mint_address,ticker,name,status,updated_at")
      .eq("id", tokenId)
      .eq("user_id", userId)
      .single();
    if (tokenError || !token) {
      throw new Error(`Failed to read pending creator-token fixture: ${tokenError?.message ?? "no row"}`);
    }
    const snapshot = token as CreatorTokenSnapshot;
    if (snapshot.status !== "pending") {
      throw new Error(`Proof fixture requires a pending creator token; found ${snapshot.status}`);
    }

    const challengeId = randomUUID();
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + 5 * 60_000);
    const message = buildArtistMintChallengeMessage({
      creatorTokenId: snapshot.id,
      mintAddress: snapshot.mint_address,
      ticker: snapshot.ticker,
      name: snapshot.name,
      creatorWallet: walletAddress,
      userId: snapshot.user_id,
      tokenUpdatedAt: snapshot.updated_at,
      legacyProfilePending: false,
      profilePendingMint: null,
      profilePendingTicker: null,
      profileSubmittedAt: null,
      challengeId,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });
    const { rows: [challengeRow] } = await pgPool.query<ArtistMintChallenge>(
      `INSERT INTO public.artist_mint_verification_challenges
         (id, user_id, creator_token_id, mint_address, token_ticker, token_name,
          token_updated_at, legacy_profile_pending, profile_pending_mint,
          profile_pending_ticker, profile_submitted_at, creator_wallet, message, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, NULL, NULL, NULL, $8, $9, $10)
       RETURNING id, user_id, creator_token_id, mint_address, token_ticker, token_name,
                 token_updated_at, profile_submitted_at, creator_wallet, message,
                 expires_at, consumed_at`,
      [
        challengeId,
        snapshot.user_id,
        snapshot.id,
        snapshot.mint_address,
        snapshot.ticker,
        snapshot.name,
        snapshot.updated_at,
        walletAddress,
        message,
        expiresAt.toISOString(),
      ],
    );
    if (!challengeRow) throw new Error("Failed to seed proof-backed approval challenge: no row");
    challengeIds.add(challengeId);

    const challenge = challengeRow as ArtistMintChallenge;
    const signature = bs58.encode(
      ed25519.sign(new TextEncoder().encode(challenge.message), walletSeed),
    );
    let attempted = false;

    return {
      challengeId,
      verify: async () => {
        if (attempted) throw new Error("Prepared creator-token challenge can only be verified once");
        attempted = true;
        return verifyAndApproveArtistMintChallenge(challenge, userId, signature, {
          now: Date.now(),
          verifySignature: (messageToVerify, signed, wallet) =>
            verifyWalletMessage(messageToVerify, signed, wallet, signatureAdapter),
          approve: (id, uid) => serviceClient.rpc("approve_verified_creator_token", {
            _challenge_id: id,
            _user_id: uid,
          }),
        });
      },
    };
  };

  const attemptApproval: VerifiedCreatorWalletFixture["attemptApproval"] = async (tokenId) => {
    const prepared = await prepareApproval(tokenId);
    return { challengeId: prepared.challengeId, result: await prepared.verify() };
  };

  const approve: VerifiedCreatorWalletFixture["approve"] = async (tokenId) => {
    const attempt = await attemptApproval(tokenId);
    if (!attempt.result.ok) {
      throw new Error(
        `Proof-backed creator-token approval failed (${attempt.result.code}): ${attempt.result.error ?? "no approval returned"}`,
      );
    }
    return { challengeId: attempt.challengeId, approval: attempt.result.approval };
  };

  const cleanupChallenges = async () => {
    const ids = [...challengeIds];
    if (!ids.length) return;
    await pgPool.query(
      "DELETE FROM public.artist_mint_verification_challenges WHERE id = ANY($1::uuid[])",
      [ids],
    );
    challengeIds.clear();
  };

  return {
    walletAddress,
    signMessage: (message: string) => bs58.encode(
      ed25519.sign(new TextEncoder().encode(message), walletSeed),
    ),
    prepareApproval,
    approve,
    attemptApproval,
    cleanupChallenges,
    cleanup: async () => {
      await cleanupChallenges();
      await pgPool.query("DELETE FROM public.wallet_verification_challenges WHERE id = $1", [walletProofId]);
    },
  };
}
