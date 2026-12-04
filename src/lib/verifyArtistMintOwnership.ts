import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { supabase } from "@/integrations/supabase/client";
import { getFunctionErrorDetails } from "@/lib/supabaseFunctionError";

type VerifyArtistMintOwnershipOptions = {
  mintAddress: string;
  publicKey: PublicKey;
  signMessage: (message: Uint8Array) => Promise<Uint8Array>;
};

type ChallengeResponse = {
  challengeId: string;
  message: string;
  creatorWallet: string;
  mintAddress: string;
  ticker: string | null;
};

type IdempotentApprovalResponse = {
  verified: true;
  approved: true;
  idempotent: true;
  creatorTokenId: string;
  creatorWallet: string;
  mintAddress: string;
  ticker: string | null;
};

type VerificationResponse = {
  verified: true;
  approved: true;
  creatorWallet: string;
  mintAddress: string;
  ticker: string | null;
  approvedAt?: string;
  idempotent?: boolean;
};

export class ArtistMintOwnershipError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "ArtistMintOwnershipError";
  }
}

async function functionError(error: unknown): Promise<Error> {
  const details = await getFunctionErrorDetails(error);
  if (details) return new ArtistMintOwnershipError(details.message, details.code);
  return error instanceof Error ? error : new Error(String(error));
}

async function requestChallenge(
  mintAddress: string,
  signerWallet: string,
): Promise<ChallengeResponse | IdempotentApprovalResponse> {
  const { data: challenge, error: challengeError } =
    await supabase.functions.invoke<ChallengeResponse | IdempotentApprovalResponse>(
      "verify-artist-mint-ownership",
      {
        body: {
          action: "challenge",
          mintAddress,
          signerWallet,
        },
      },
    );

  if (challengeError) throw await functionError(challengeError);
  if (challenge && "idempotent" in challenge && challenge.idempotent && challenge.approved && challenge.verified) {
    return challenge;
  }
  if (!challenge?.challengeId) {
    throw new Error("The server returned an invalid verification challenge.");
  }
  if (!challenge.message) {
    throw new Error("The server returned an invalid verification challenge.");
  }
  return challenge;
}

async function confirmVerification(
  challengeId: string,
  signature: string,
): Promise<VerificationResponse> {
  const { data: result, error: verificationError } =
    await supabase.functions.invoke<VerificationResponse>(
      "verify-artist-mint-ownership",
      {
        body: {
          action: "verify",
          challengeId,
          signature,
        },
      },
    );

  if (verificationError) throw await functionError(verificationError);
  if (!result?.verified) {
    throw new Error("Mint ownership verification and approval were not confirmed.");
  }
  if (!result.approved) {
    throw new Error("Mint ownership verification and approval were not confirmed.");
  }

  return result;
}

export async function verifyArtistMintOwnership({
  mintAddress,
  publicKey,
  signMessage,
}: VerifyArtistMintOwnershipOptions): Promise<VerificationResponse> {
  if (!publicKey) {
    throw new Error("Connect a wallet that supports message signing.");
  }
  if (!signMessage) {
    throw new Error("Connect a wallet that supports message signing.");
  }

  const challenge = await requestChallenge(mintAddress, publicKey.toBase58());
  if ("idempotent" in challenge && challenge.idempotent) return challenge;
  const signature = bs58.encode(
    await signMessage(new TextEncoder().encode(challenge.message)),
  );
  return confirmVerification(challenge.challengeId, signature);
}
