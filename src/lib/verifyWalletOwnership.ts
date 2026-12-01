import bs58 from "bs58";
import { supabase } from "@/integrations/supabase/client";
import { getFunctionErrorDetails } from "@/lib/supabaseFunctionError";

export type WalletVerificationIntent = "link" | "change";

type WalletVerificationOptions = {
  walletAddress: string;
  signMessage: (message: Uint8Array) => Promise<Uint8Array>;
  intent?: WalletVerificationIntent;
};

type ChallengeResponse = {
  challengeId: string;
  message: string;
  expiresAt: string;
};

export type WalletVerificationResponse = {
  verified: true;
  walletAddress: string;
  changeRequested?: true;
};

export class WalletVerificationError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "WalletVerificationError";
  }
}

function isExpectedWalletResponse(
  result: WalletVerificationResponse,
  expected: Pick<WalletVerificationOptions, "walletAddress" | "intent">,
): boolean {
  return result.verified &&
    matchesExpectedWallet(result, expected) &&
    matchesExpectedIntent(result, expected);
}

function matchesExpectedWallet(
  result: WalletVerificationResponse,
  expected: Pick<WalletVerificationOptions, "walletAddress">,
): boolean {
  return result.walletAddress === expected.walletAddress;
}

function matchesExpectedIntent(
  result: WalletVerificationResponse,
  expected: Pick<WalletVerificationOptions, "intent">,
): boolean {
  return expected.intent !== "change" || result.changeRequested === true;
}

async function functionError(error: unknown): Promise<Error> {
  const details = await getFunctionErrorDetails(error);
  if (details) return new WalletVerificationError(details.message, details.code);
  return error instanceof Error ? error : new Error(String(error));
}

async function requestChallenge(
  options: Pick<WalletVerificationOptions, "walletAddress" | "intent">,
): Promise<ChallengeResponse> {
  const { data: challenge, error: challengeError } =
    await supabase.functions.invoke<ChallengeResponse>(
      "verify-wallet-ownership",
      {
        body: {
          action: "challenge",
          walletAddress: options.walletAddress,
          intent: options.intent,
        },
      },
    );

  if (challengeError) throw await functionError(challengeError);
  if (!challenge?.challengeId) {
    throw new Error("The server returned an invalid wallet verification challenge.");
  }
  if (!challenge.message) {
    throw new Error("The server returned an invalid wallet verification challenge.");
  }
  return challenge;
}

async function confirmWalletVerification({
  challengeId,
  walletAddress,
  message,
  signature,
  intent,
}: {
  challengeId: string;
  walletAddress: string;
  message: string;
  signature: string;
  intent: WalletVerificationIntent;
}): Promise<WalletVerificationResponse> {
  const { data: result, error: verificationError } =
    await supabase.functions.invoke<WalletVerificationResponse>(
      "verify-wallet-ownership",
      {
        body: {
          action: "verify",
          challengeId,
          walletAddress,
          message,
          signature,
        },
      },
    );

  if (verificationError) throw await functionError(verificationError);
  if (!result) {
    throw new Error("Wallet verification was not confirmed by the server.");
  }
  if (!isExpectedWalletResponse(result, { walletAddress, intent })) {
    throw new Error("Wallet verification was not confirmed by the server.");
  }

  return result;
}

export async function verifyWalletOwnership({
  walletAddress,
  signMessage,
  intent = "link",
}: WalletVerificationOptions): Promise<WalletVerificationResponse> {
  if (!walletAddress) {
    throw new Error("Connect a wallet that supports message signing.");
  }
  if (!signMessage) {
    throw new Error("Connect a wallet that supports message signing.");
  }

  const challenge = await requestChallenge({ walletAddress, intent });
  const signature = bs58.encode(
    await signMessage(new TextEncoder().encode(challenge.message)),
  );
  return confirmWalletVerification({
    challengeId: challenge.challengeId,
    walletAddress,
    message: challenge.message,
    signature,
    intent,
  });
}
