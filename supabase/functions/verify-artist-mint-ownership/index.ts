import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";
import bs58 from "https://esm.sh/bs58@5.0.0";
import { isValidWalletSignature } from "../_shared/wallet-signature.ts";
import {
  CreatorLookupError,
  getHeliusPumpCreatorWallet,
} from "../_shared/helius-pump-creator.ts";
import {
  buildArtistMintChallengeMessage,
  verifyAndApproveArtistMintChallenge,
} from "../_shared/artist-mint-challenge.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });

const ChallengeSchema = z.object({
  action: z.literal("challenge"),
  mintAddress: z.string().min(32).max(44),
  signerWallet: z.string().min(32).max(44),
});

const VerifySchema = z.object({
  action: z.literal("verify"),
  challengeId: z.string().uuid(),
  signature: z.string().min(80).max(100),
});

const BodySchema = z.discriminatedUnion("action", [
  ChallengeSchema,
  VerifySchema,
]);

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function isSolanaAddress(address: string): boolean {
  try {
    return bs58.decode(address).length === 32;
  } catch {
    return false;
  }
}

type PendingProfile = {
  wallet_address: string | null;
  token_mint_address_pending: string | null;
  token_ticker_pending: string | null;
  token_submission_status: string | null;
  token_submitted_at: string | null;
};

type PendingCreatorToken = {
  id: string;
  user_id: string;
  mint_address: string;
  ticker: string;
  name: string | null;
  status: string;
  updated_at: string;
};

type PendingSubmission = {
  token: PendingCreatorToken;
  legacyProfilePending: boolean;
  profilePendingMint: string | null;
  profilePendingTicker: string | null;
  profileSubmittedAt: string | null;
};

async function loadSubmissionProfile(params: {
  admin: SupabaseClient;
  userId: string;
  creatorWallet: string;
}): Promise<PendingProfile | Response> {
  const { admin, userId, creatorWallet } = params;
  const { data: profile, error } = await admin
    .from("profiles")
    .select("wallet_address,token_mint_address_pending,token_ticker_pending,token_submission_status,token_submitted_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    return json(500, {
      verified: false,
      code: "wallet_lookup_failed",
      error: "Unable to retrieve the account wallet",
    });
  }
  if (!profile) {
    return json(404, {
      verified: false,
      code: "profile_not_found",
      error: "Account profile could not be found. Complete your profile before submitting a token."
    });
  }
  if (!profile.wallet_address) {
    return json(409, {
      verified: false,
      code: "wallet_not_linked",
      error: "Verify and link your wallet before submitting the token.",
    });
  }
  if (profile.wallet_address !== creatorWallet) {
    return json(409, {
      verified: false,
      code: "account_wallet_mismatch",
      error: "The mint creator wallet must match the wallet connected to the account.",
    });
  }
  return profile as PendingProfile;
}

async function findApprovedClaim(params: {
  admin: SupabaseClient;
  userId: string;
  creatorWallet: string;
  mintAddress: string;
}): Promise<Response | null> {
  const { admin, userId, creatorWallet, mintAddress } = params;
  const { data: rows, error } = await admin
    .from("creator_tokens")
    .select("id,mint_address,ticker,verified_creator_wallet,wallet_verified_at")
    .eq("user_id", userId)
    .eq("mint_address", mintAddress)
    .eq("status", "approved")
    .limit(2);

  if (error) {
    return json(500, { verified: false, code: "token_lookup_failed", error: "Unable to retrieve the creator token" });
  }
  if (!rows?.length) return null;

  if (rows.length === 1 && rows[0].wallet_verified_at && rows[0].verified_creator_wallet === creatorWallet) {
    return json(200, {
      verified: true,
      approved: true,
      idempotent: true,
      creatorTokenId: rows[0].id,
      mintAddress,
      creatorWallet,
      ticker: rows[0].ticker,
    });
  }
  return json(409, {
    verified: false,
    approved: false,
    code: "legacy_claim_requires_reverification",
    error: "This existing token claim has no recorded creator-wallet proof. Contact support to arrange reverification.",
  });
}

async function findMatchingPendingToken(params: {
  admin: SupabaseClient;
  userId: string;
  mintAddress: string;
}): Promise<PendingCreatorToken | undefined | Response> {
  const { admin, userId, mintAddress } = params;
  const { data: rows, error } = await admin
    .from("creator_tokens")
    .select("id,user_id,mint_address,ticker,name,status,updated_at")
    .eq("user_id", userId)
    .eq("mint_address", mintAddress)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(2);

  if (error) {
    return json(500, { verified: false, code: "token_lookup_failed", error: "Unable to retrieve the pending creator token" });
  }
  if (rows && rows.length > 1) {
    return json(409, {
      verified: false,
      code: "duplicate_pending_creator_tokens",
      error: "More than one pending creator-token row matches this mint. Resolve the duplicate before verifying ownership.",
    });
  }
  return rows?.[0] as PendingCreatorToken | undefined;
}

async function createLegacyPendingToken(params: {
  admin: SupabaseClient;
  userClient: SupabaseClient;
  userId: string;
  mintAddress: string;
  profile: PendingProfile;
}): Promise<PendingCreatorToken | Response> {
  const { admin, userClient, userId, mintAddress, profile } = params;
  const { data: openRows, error: openError } = await admin
    .from("creator_tokens")
    .select("id,mint_address")
    .eq("user_id", userId)
    .eq("status", "pending")
    .limit(1);

  if (openError) {
    return json(500, { verified: false, code: "token_lookup_failed", error: "Unable to retrieve pending creator tokens" });
  }
  if (openRows?.length) {
    return json(409, {
      verified: false,
      code: "pending_creator_token_conflict",
      error: "Resolve the existing pending creator-token submission before verifying another mint.",
    });
  }

  if (profile.token_submission_status !== "pending" ||
      profile.token_mint_address_pending !== mintAddress ||
      !profile.token_ticker_pending) {
    return json(409, {
      verified: false,
      code: "submission_not_pending",
      error: "Submit this mint through the creator-token submission flow before verifying ownership.",
    });
  }

  const { data, error } = await userClient.rpc("submit_creator_token", {
    p_mint_address: mintAddress,
    p_ticker: profile.token_ticker_pending,
    p_name: null,
  });
  if (error) {
    const conflict = /duplicate open submission|already registered|token already approved/i.test(error.message);
    return json(conflict ? 409 : 400, {
      verified: false,
      code: conflict ? "creator_token_submission_conflict" : "creator_token_submission_invalid",
      error: conflict
        ? "The creator-token submission changed or conflicts with an existing claim. Refresh and try again."
        : "The pending creator-token submission is invalid. Review its mint and ticker, then try again.",
    });
  }
  const token = Array.isArray(data) ? data[0] : data;
  return token as PendingCreatorToken;
}

function validatePendingToken(params: {
  token: PendingCreatorToken | undefined;
  userId: string;
  mintAddress: string;
}): PendingCreatorToken | Response {
  const { token, userId, mintAddress } = params;
  if (!token || token.user_id !== userId || token.status !== "pending" ||
      token.mint_address !== mintAddress || !token.updated_at) {
    return json(409, {
      verified: false,
      code: "submission_changed",
      error: "The pending creator-token submission changed. Refresh it before requesting a new challenge.",
    });
  }
  return token;
}

function buildPendingSubmission(params: {
  token: PendingCreatorToken;
  profile: PendingProfile;
  mintAddress: string;
}): PendingSubmission {
  const { token, profile, mintAddress } = params;
  const legacyProfilePending = profile.token_submission_status === "pending" &&
    profile.token_mint_address_pending === mintAddress &&
    profile.token_ticker_pending === token.ticker;
  return {
    token,
    legacyProfilePending,
    profilePendingMint: legacyProfilePending ? profile.token_mint_address_pending : null,
    profilePendingTicker: legacyProfilePending ? profile.token_ticker_pending : null,
    profileSubmittedAt: legacyProfilePending ? profile.token_submitted_at : null,
  };
}

async function getPendingSubmission(params: {
  admin: SupabaseClient;
  userClient: SupabaseClient;
  userId: string;
  creatorWallet: string;
  mintAddress: string;
}): Promise<PendingSubmission | Response> {
  const { admin, userClient, userId, creatorWallet, mintAddress } = params;
  const profile = await loadSubmissionProfile({ admin, userId, creatorWallet });
  if (profile instanceof Response) return profile;

  const approvedClaim = await findApprovedClaim({ admin, userId, creatorWallet, mintAddress });
  if (approvedClaim) return approvedClaim;

  let token = await findMatchingPendingToken({ admin, userId, mintAddress });
  if (token instanceof Response) return token;
  if (!token) {
    token = await createLegacyPendingToken({ admin, userClient, userId, mintAddress, profile });
    if (token instanceof Response) return token;
  }

  const validToken = validatePendingToken({ token, userId, mintAddress });
  if (validToken instanceof Response) return validToken;
  return buildPendingSubmission({ token: validToken, profile, mintAddress });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const authorization = req.headers.get("Authorization");
  if (!authorization) return json(401, { error: "missing authorization" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json(500, { error: "server configuration is incomplete" });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return json(401, { error: "invalid authorization" });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid json" });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return json(400, {
      error: "invalid request body",
      details: parsed.error.flatten(),
    });
  }

  const admin = createClient(supabaseUrl, serviceKey);
  const userId = userData.user.id;

  if (parsed.data.action === "challenge") {
    const { mintAddress, signerWallet } = parsed.data;
    if (!isSolanaAddress(mintAddress) || !isSolanaAddress(signerWallet)) {
      return json(400, { error: "invalid Solana address" });
    }

    const heliusApiKey = Deno.env.get("HELIUS_API_KEY");
    if (!heliusApiKey) {
      console.error("HELIUS_API_KEY is not configured");
      return json(500, {
        verified: false,
        code: "helius_not_configured",
        error: "Mint verification is temporarily unavailable.",
      });
    }

    let creatorWallet: string;
    try {
      creatorWallet = await getHeliusPumpCreatorWallet(mintAddress, heliusApiKey);
    } catch (error) {
      if (error instanceof CreatorLookupError && error.code === "not_found") {
        return json(404, {
          verified: false,
          code: "mint_not_found",
          error: "Helius could not find a successful Pump.fun creation for this mint.",
        });
      }
      if (error instanceof CreatorLookupError && error.code === "incomplete") {
        console.error("Helius creator lookup was incomplete", error.message);
        return json(502, {
          verified: false,
          code: "helius_lookup_incomplete",
          error: "Could not complete the token creator lookup. Try again later.",
        });
      }
      console.error("Helius creator lookup failed", error);
      return json(502, {
        verified: false,
        code: error instanceof CreatorLookupError
          ? `helius_${error.code}`
          : "helius_lookup_failed",
        error: "Could not verify the token creator with Helius. Try again later.",
      });
    }

    if (!isSolanaAddress(creatorWallet)) {
      return json(502, {
        verified: false,
        code: "helius_invalid_response",
        error: "Helius did not return a valid creator wallet.",
      });
    }

    if (creatorWallet !== signerWallet) {
      return json(409, {
        error: "Connect the wallet used to launch this mint on Pump.fun.",
        code: "wallet_mismatch",
        creatorWallet,
      });
    }

    const submission = await getPendingSubmission({
      admin,
      userClient,
      userId,
      creatorWallet,
      mintAddress,
    });
    if (submission instanceof Response) return submission;

    const now = new Date();
    const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
    const challengeId = crypto.randomUUID();
    const message = buildArtistMintChallengeMessage({
      creatorTokenId: submission.token.id,
      mintAddress: submission.token.mint_address,
      ticker: submission.token.ticker,
      name: submission.token.name,
      creatorWallet,
      userId,
      tokenUpdatedAt: submission.token.updated_at,
      legacyProfilePending: submission.legacyProfilePending,
      profilePendingMint: submission.profilePendingMint,
      profilePendingTicker: submission.profilePendingTicker,
      profileSubmittedAt: submission.profileSubmittedAt,
      challengeId,
      issuedAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });

    const { error: cleanupError } = await admin
      .from("artist_mint_verification_challenges")
      .delete()
      .lt("expires_at", now.toISOString())
      .is("consumed_at", null);
    if (cleanupError) {
      console.error("Expired mint challenge cleanup failed", cleanupError);
      return json(500, { error: "could not create a verification challenge" });
    }

    const { error: insertError } = await admin
      .from("artist_mint_verification_challenges")
      .insert({
        id: challengeId,
        user_id: userId,
        creator_token_id: submission.token.id,
        mint_address: submission.token.mint_address,
        token_ticker: submission.token.ticker,
        token_name: submission.token.name,
        token_updated_at: submission.token.updated_at,
        legacy_profile_pending: submission.legacyProfilePending,
        profile_pending_mint: submission.profilePendingMint,
        profile_pending_ticker: submission.profilePendingTicker,
        profile_submitted_at: submission.profileSubmittedAt,
        creator_wallet: creatorWallet,
        message,
        expires_at: expiresAt.toISOString(),
      });
    if (insertError) {
      console.error("Mint challenge insert failed", insertError);
      return json(500, { error: "could not create a verification challenge" });
    }

    return json(200, {
      challengeId,
      message,
      creatorWallet,
      creatorTokenId: submission.token.id,
      mintAddress: submission.token.mint_address,
      ticker: submission.token.ticker,
      name: submission.token.name,
      expiresAt: expiresAt.toISOString(),
    });
  }

  const { challengeId, signature } = parsed.data;
  const { data: challenge, error: challengeError } = await admin
    .from("artist_mint_verification_challenges")
    .select("id,user_id,creator_token_id,mint_address,token_ticker,token_name,token_updated_at,profile_submitted_at,creator_wallet,message,expires_at,consumed_at")
    .eq("id", challengeId)
    .eq("user_id", userId)
    .maybeSingle();

  if (challengeError) {
    console.error("Mint challenge lookup failed", challengeError);
    return json(500, { error: "could not load verification challenge" });
  }
  if (!challenge) return json(404, { error: "verification challenge not found" });
  const result = await verifyAndApproveArtistMintChallenge(
    challenge,
    userId,
    signature,
    {
      now: Date.now(),
      verifySignature: isValidWalletSignature,
      approve: async (_challengeId, _userId) => {
        const { data, error } = await admin.rpc("approve_verified_creator_token", {
          _challenge_id: _challengeId,
          _user_id: _userId,
        });
        return { data, error };
      },
    },
  );

  if (!result.ok) {
    if (result.code === "challenge_expired") {
      return json(410, { error: "verification challenge expired; request a new one" });
    }
    if (result.code === "challenge_reused") {
      return json(409, { error: "verification challenge has already been used" });
    }
    if (result.code === "invalid_signature") {
      return json(401, { error: "signature does not match the mint creator wallet" });
    }
    if (result.code === "submission_changed") {
      return json(409, {
        verified: true,
        approved: false,
        code: "submission_changed",
        error: "The pending creator-token values or wallet changed. Refresh and request a new challenge.",
      });
    }
    if (result.code === "wallet_binding_unverified") {
      return json(409, {
        verified: false,
        approved: false,
        code: "wallet_binding_unverified",
        error: "Verify and link this wallet to the account again before approving the token.",
      });
    }
    if (result.code === "approval_failed" && /mint_already_claimed/i.test(result.error ?? "")) {
      return json(409, {
        verified: true,
        approved: false,
        code: "mint_already_claimed",
        error: "This mint is already approved for another creator account.",
      });
    }
    console.error("Verified creator-token approval failed", result.error ?? result.code);
    return json(500, {
      verified: false,
      approved: false,
      code: "approval_failed",
      error: "Could not complete automatic creator-token approval. Try again.",
    });
  }

  return json(200, {
    verified: true,
    approved: true,
    creatorTokenId: result.approval.creator_token_id,
    mintAddress: result.approval.mint_address,
    creatorWallet: challenge.creator_wallet,
    ticker: result.approval.ticker,
    approvedAt: result.approval.approved_at,
    isPrimary: result.approval.is_primary,
  });
});
