import { randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Pool } from "pg";
import bs58 from "bs58";
import { ed25519 } from "@noble/curves/ed25519";
import {
  buildArtistMintChallengeMessage,
  verifyAndApproveArtistMintChallenge,
  type ArtistMintChallenge,
} from "../../../supabase/functions/_shared/artist-mint-challenge";
import { verifyWalletMessage } from "../../../supabase/functions/_shared/wallet-signature-verifier";

const URL = process.env.SUPABASE_TEST_URL ?? process.env.VITE_SUPABASE_URL ?? "";
const ANON =
  process.env.SUPABASE_TEST_ANON_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
const DATABASE_URL = process.env.SUPABASE_TEST_DB_URL ?? "";
function isLoopbackEndpoint(value: string, protocols: string[]): boolean {
  try {
    const endpoint = new globalThis.URL(value);
    const hostname = endpoint.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return protocols.includes(endpoint.protocol) &&
      ["localhost", "127.0.0.1", "::1"].includes(hostname);
  } catch {
    return false;
  }
}

const LOOPBACK_TARGETS =
  isLoopbackEndpoint(URL, ["http:", "https:"]) &&
  isLoopbackEndpoint(DATABASE_URL, ["postgres:", "postgresql:"]);
const ENABLED = Boolean(URL && ANON && SERVICE) &&
  LOOPBACK_TARGETS &&
  process.env.RUN_ARTIST_MINT_APPROVAL_INTEGRATION === "1";
const describeIntegration = ENABLED ? describe : describe.skip;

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

describe("Task156 integration target safety", () => {
  it("accepts only loopback API and PostgreSQL targets", () => {
    expect(isLoopbackEndpoint("http://127.0.0.1:54321", ["http:", "https:"])).toBe(true);
    expect(isLoopbackEndpoint("http://localhost:54321", ["http:", "https:"])).toBe(true);
    expect(isLoopbackEndpoint("https://example.com", ["http:", "https:"])).toBe(false);
    expect(isLoopbackEndpoint("postgresql://postgres:postgres@127.0.0.1:54322/postgres", ["postgres:", "postgresql:"])).toBe(true);
    expect(isLoopbackEndpoint("postgresql://user:pass@db.example.com/postgres", ["postgres:", "postgresql:"])).toBe(false);
  });
});

describeIntegration("Task156 verified creator-token auto-approval", () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let artist: SupabaseClient;
  let reviewer: SupabaseClient;
  let pgPool: InstanceType<typeof Pool> | undefined;
  let userId = "";
  let reviewerId = "";
  let userEmail = "";
  let userPassword = "";
  let reviewerEmail = "";
  let reviewerPassword = "";
  let walletSeed: Uint8Array;
  let walletAddress = "";
  let mintAddress = "";
  let ticker = "";
  let profileSubmittedAt = "";
  let creatorTokenId = "";
  let challengeId = "";
  let walletProofId = "";
  let challengeIds: string[] = [];

  beforeAll(async () => {
    pgPool = new Pool({ connectionString: DATABASE_URL });
    admin = createClient(URL, SERVICE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anon = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    userEmail = `task156-artist-${crypto.randomUUID()}@integration.test`;
    userPassword = `Tt!${crypto.randomUUID()}`;
    const { data: artistData, error: artistCreateError } = await admin.auth.admin.createUser({
      email: userEmail,
      password: userPassword,
      email_confirm: true,
    });
    if (artistCreateError || !artistData.user) {
      throw new Error(`Failed to create integration artist: ${artistCreateError?.message ?? "no user"}`);
    }
    userId = artistData.user.id;

    reviewerEmail = `task156-reviewer-${crypto.randomUUID()}@integration.test`;
    reviewerPassword = `Tt!${crypto.randomUUID()}`;
    const { data: reviewerData, error: reviewerCreateError } = await admin.auth.admin.createUser({
      email: reviewerEmail,
      password: reviewerPassword,
      email_confirm: true,
    });
    if (reviewerCreateError || !reviewerData.user) {
      throw new Error(`Failed to create integration reviewer: ${reviewerCreateError?.message ?? "no user"}`);
    }
    reviewerId = reviewerData.user.id;

    const { error: roleError } = await admin
      .from("user_roles")
      .insert({ user_id: reviewerId, role: "admin" });
    if (roleError) throw new Error(`Failed to grant test admin role: ${roleError.message}`);

    artist = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    reviewer = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const [{ error: artistSignInError }, { error: reviewerSignInError }] = await Promise.all([
      artist.auth.signInWithPassword({ email: userEmail, password: userPassword }),
      reviewer.auth.signInWithPassword({ email: reviewerEmail, password: reviewerPassword }),
    ]);
    if (artistSignInError) throw new Error(`Failed to sign in artist: ${artistSignInError.message}`);
    if (reviewerSignInError) throw new Error(`Failed to sign in reviewer: ${reviewerSignInError.message}`);
  }, 60_000);

  beforeEach(async () => {
    walletSeed = Uint8Array.from(randomBytes(32));
    walletAddress = bs58.encode(ed25519.getPublicKey(walletSeed));
    mintAddress = bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32))));
    ticker = `T${crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    profileSubmittedAt = new Date(Date.now() - 1_000).toISOString();
    challengeIds = [];
    walletProofId = crypto.randomUUID();

    await requirePgPool().query(
      `UPDATE public.profiles
          SET wallet_address = $1,
              wallet_locked = true,
              token_mint_address = NULL,
              token_ticker = NULL,
              token_mint_address_pending = $2,
              token_ticker_pending = $3,
              token_submission_status = 'pending',
              token_submitted_at = $4,
              token_reviewed_at = NULL,
              token_review_note = NULL
        WHERE user_id = $5`,
      [walletAddress, mintAddress, ticker, profileSubmittedAt, userId],
    );

    const walletProofTime = new Date().toISOString();
    await requirePgPool().query(
      `INSERT INTO public.wallet_verification_challenges
         (id, user_id, wallet_address, purpose, nonce, message, issued_at,
          expires_at, consumed_at, verified_at)
       VALUES ($1, $2, $3, 'rhoze-wallet-verification', $4, $5, $6, $7, $6, $6)`,
      [
        walletProofId,
        userId,
        walletAddress,
        crypto.randomUUID(),
        `Verified integration wallet ${walletAddress}`,
        walletProofTime,
        new Date(Date.now() + 5 * 60_000).toISOString(),
      ],
    );

    const { data: token, error: tokenError } = await admin
      .from("creator_tokens")
      .insert({
        user_id: userId,
        mint_address: mintAddress,
        ticker,
        name: "Task156 Integration Token",
        source: "submission",
        status: "pending",
        is_primary: false,
      })
      .select("id,user_id,mint_address,ticker,name,status,updated_at")
      .single();
    if (tokenError || !token) {
      throw new Error(`Failed to seed pending creator token: ${tokenError?.message ?? "no row"}`);
    }
    creatorTokenId = token.id;
    await createChallenge(token);
  });

  afterEach(async () => {
    if (challengeIds.length) {
      await admin.from("artist_mint_verification_challenges").delete().in("id", challengeIds);
    }
    if (creatorTokenId) {
      await admin.from("creator_tokens").delete().eq("id", creatorTokenId);
    }
    if (walletProofId) {
      await requirePgPool().query(
        "DELETE FROM public.wallet_verification_challenges WHERE id = $1",
        [walletProofId],
      );
    }
  });

  afterAll(async () => {
    if (artist) await artist.auth.signOut();
    if (reviewer) await reviewer.auth.signOut();
    if (reviewerId) await admin.from("user_roles").delete().eq("user_id", reviewerId);
    if (userId) await admin.auth.admin.deleteUser(userId);
    if (reviewerId) await admin.auth.admin.deleteUser(reviewerId);
    await pgPool?.end();
  }, 30_000);

  function requirePgPool() {
    if (!pgPool) throw new Error("Privileged PostgreSQL fixture connection is unavailable");
    return pgPool;
  }

  async function createChallenge(token: {
    id: string;
    user_id: string;
    mint_address: string;
    ticker: string;
    name: string | null;
    updated_at: string;
  }, legacyProfilePending = true) {
    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    challengeId = crypto.randomUUID();
    challengeIds.push(challengeId);
    const message = buildArtistMintChallengeMessage({
      creatorTokenId: token.id,
      mintAddress: token.mint_address,
      ticker: token.ticker,
      name: token.name,
      creatorWallet: walletAddress,
      userId: token.user_id,
      tokenUpdatedAt: token.updated_at,
      legacyProfilePending,
      profilePendingMint: legacyProfilePending ? mintAddress : null,
      profilePendingTicker: legacyProfilePending ? ticker : null,
      profileSubmittedAt: legacyProfilePending ? profileSubmittedAt : null,
      challengeId,
      issuedAt,
      expiresAt,
    });

    const { error } = await admin.from("artist_mint_verification_challenges").insert({
      id: challengeId,
      user_id: token.user_id,
      creator_token_id: token.id,
      mint_address: token.mint_address,
      token_ticker: token.ticker,
      token_name: token.name,
      token_updated_at: token.updated_at,
      legacy_profile_pending: legacyProfilePending,
      profile_pending_mint: legacyProfilePending ? mintAddress : null,
      profile_pending_ticker: legacyProfilePending ? ticker : null,
      profile_submitted_at: legacyProfilePending ? profileSubmittedAt : null,
      creator_wallet: walletAddress,
      message,
      expires_at: expiresAt,
    });
    if (error) throw new Error(`Failed to seed challenge: ${error.message}`);
  }

  async function readChallenge(): Promise<ArtistMintChallenge> {
    const { data, error } = await admin
      .from("artist_mint_verification_challenges")
      .select("*")
      .eq("id", challengeId)
      .single();
    if (error || !data) throw new Error(`Failed to read challenge: ${error?.message ?? "no row"}`);
    return data as ArtistMintChallenge;
  }

  function signMessage(message: string, seed = walletSeed): string {
    return bs58.encode(ed25519.sign(new TextEncoder().encode(message), seed));
  }

  async function verifyAndApprove(
    challenge: ArtistMintChallenge,
    signature: string,
    approve = (id: string, uid: string) => admin.rpc("approve_verified_creator_token", {
      _challenge_id: id,
      _user_id: uid,
    }),
  ) {
    return verifyAndApproveArtistMintChallenge(challenge, userId, signature, {
      now: Date.now(),
      verifySignature: (message, signed, wallet) =>
        verifyWalletMessage(message, signed, wallet, signatureAdapter),
      approve,
    });
  }

  it("verifies the exact challenge, automatically approves the canonical row, and mirrors its primary", async () => {
    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.approval).toMatchObject({
      creator_token_id: creatorTokenId,
      mint_address: mintAddress,
      ticker,
      is_primary: true,
    });

    const { data: token, error: tokenError } = await admin
      .from("creator_tokens")
      .select("status,is_primary,verification_challenge_id,verified_creator_wallet,wallet_verified_at")
      .eq("id", creatorTokenId)
      .single();
    expect(tokenError).toBeNull();
    expect(token).toMatchObject({
      status: "approved",
      is_primary: true,
      verification_challenge_id: challengeId,
      verified_creator_wallet: walletAddress,
    });
    expect(token?.wallet_verified_at).toBeTruthy();

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("token_mint_address,token_ticker,token_mint_address_pending,token_ticker_pending,token_submission_status,token_submitted_at,token_reviewed_at,token_review_note")
      .eq("user_id", userId)
      .single();
    expect(profileError).toBeNull();
    expect(profile).toMatchObject({
      token_mint_address: mintAddress,
      token_ticker: ticker,
      token_mint_address_pending: null,
      token_ticker_pending: null,
      token_submission_status: "approved",
      token_review_note: null,
    });
    expect(Date.parse(profile?.token_submitted_at ?? "")).toBe(Date.parse(profileSubmittedAt));
    expect(profile?.token_reviewed_at).toBeTruthy();

    const { data: usedChallenge, error: challengeError } = await admin
      .from("artist_mint_verification_challenges")
      .select("consumed_at,signature_verified_at,creator_token_id")
      .eq("id", challengeId)
      .single();
    expect(challengeError).toBeNull();
    expect(usedChallenge?.consumed_at).toBeTruthy();
    expect(usedChallenge?.signature_verified_at).toBe(usedChallenge?.consumed_at);
    expect(usedChallenge?.creator_token_id).toBe(creatorTokenId);

    const { error: databaseReplayError } = await admin.rpc("approve_verified_creator_token", {
      _challenge_id: challengeId,
      _user_id: userId,
    });
    expect(databaseReplayError?.message).toContain("creator_token_challenge_reused");

    const { error: identityChangeError } = await reviewer
      .from("creator_tokens")
      .update({ mint_address: bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32)))) })
      .eq("id", creatorTokenId);
    expect(identityChangeError?.message).toContain("verified_creator_token_identity_immutable");

    const { data: unchangedToken } = await admin
      .from("creator_tokens")
      .select("mint_address,ticker,verification_challenge_id")
      .eq("id", creatorTokenId)
      .single();
    expect(unchangedToken).toMatchObject({
      mint_address: mintAddress,
      ticker,
      verification_challenge_id: challengeId,
    });
  });

  it("rejects an invalid wallet signature without calling the approval transaction", async () => {
    const challenge = await readChallenge();
    let approvalCalled = false;
    const result = await verifyAndApprove(
      challenge,
      signMessage(`${challenge.message}\nchanged`),
      async () => {
        approvalCalled = true;
        return { data: null, error: null };
      },
    );

    expect(result).toMatchObject({ ok: false, code: "invalid_signature" });
    expect(approvalCalled).toBe(false);
    const { data: token } = await admin
      .from("creator_tokens")
      .select("status")
      .eq("id", creatorTokenId)
      .single();
    expect(token?.status).toBe("pending");
  });

  it("preserves a conflicting legacy profile token association during automatic approval", async () => {
    const legacyMint = bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32))));
    await requirePgPool().query(
      "UPDATE public.profiles SET token_mint_address = $1, token_ticker = 'LEGACY' WHERE user_id = $2",
      [legacyMint, userId],
    );

    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.approval.is_primary).toBe(false);

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("token_mint_address,token_ticker")
      .eq("user_id", userId)
      .single();
    expect(profileError).toBeNull();
    expect(profile).toMatchObject({ token_mint_address: legacyMint, token_ticker: "LEGACY" });

    const { data: token, error: tokenError } = await admin
      .from("creator_tokens")
      .select("status,is_primary,verification_challenge_id")
      .eq("id", creatorTokenId)
      .single();
    expect(tokenError).toBeNull();
    expect(token).toMatchObject({
      status: "approved",
      is_primary: false,
      verification_challenge_id: challengeId,
    });
  });

  it("preserves unrelated profile pending metadata when only a canonical token matches", async () => {
    const unrelatedMint = bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32))));
    const unrelatedTicker = "OTHER";
    const unrelatedSubmittedAt = new Date().toISOString();
    await requirePgPool().query(
      `UPDATE public.profiles
          SET token_mint_address_pending = $1,
              token_ticker_pending = $2,
              token_submitted_at = $3,
              token_submission_status = 'pending'
        WHERE user_id = $4`,
      [unrelatedMint, unrelatedTicker, unrelatedSubmittedAt, userId],
    );

    const { data: token, error: tokenError } = await admin
      .from("creator_tokens")
      .select("id,user_id,mint_address,ticker,name,updated_at")
      .eq("id", creatorTokenId)
      .single();
    expect(tokenError).toBeNull();
    challengeIds = challengeIds.filter((id) => id !== challengeId);
    await admin.from("artist_mint_verification_challenges").delete().eq("id", challengeId);
    await createChallenge(token, false);

    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.approval.is_primary).toBe(true);

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("token_mint_address_pending,token_ticker_pending,token_submitted_at,token_submission_status")
      .eq("user_id", userId)
      .single();
    expect(profileError).toBeNull();
    expect(profile).toMatchObject({
      token_mint_address_pending: unrelatedMint,
      token_ticker_pending: unrelatedTicker,
      token_submission_status: "pending",
    });
    expect(Date.parse(profile?.token_submitted_at ?? "")).toBe(Date.parse(unrelatedSubmittedAt));
  });

  it("requires a current verified wallet binding, not just a matching profile address", async () => {
    await requirePgPool().query(
      "UPDATE public.wallet_verification_challenges SET verified_at = NULL WHERE id = $1",
      [walletProofId],
    );

    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));
    expect(result).toMatchObject({ ok: false, code: "wallet_binding_unverified" });

    const { data: token } = await admin
      .from("creator_tokens")
      .select("status")
      .eq("id", creatorTokenId)
      .single();
    const { data: creatorChallenge } = await admin
      .from("artist_mint_verification_challenges")
      .select("consumed_at")
      .eq("id", challengeId)
      .single();
    expect(token?.status).toBe("pending");
    expect(creatorChallenge?.consumed_at).toBeNull();
  });

  it.each([
    "profile mint changed",
    "profile ticker changed",
    "creator-token mint changed",
    "creator-token ticker changed",
  ])("rejects approval when the %s after challenge issuance", async (change) => {
    if (change === "profile mint changed") {
      await requirePgPool().query(
        "UPDATE public.profiles SET token_mint_address_pending = $1 WHERE user_id = $2",
        [bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32)))), userId],
      );
    } else if (change === "profile ticker changed") {
      await requirePgPool().query(
        "UPDATE public.profiles SET token_ticker_pending = 'CHANGED' WHERE user_id = $1",
        [userId],
      );
    } else if (change === "creator-token mint changed") {
      await admin.from("creator_tokens").update({ mint_address: bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32)))) }).eq("id", creatorTokenId);
    } else {
      await admin.from("creator_tokens").update({ ticker: "CHANGED" }).eq("id", creatorTokenId);
    }

    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));
    expect(result).toMatchObject({ ok: false, code: "submission_changed" });

    const { data: token } = await admin
      .from("creator_tokens")
      .select("status")
      .eq("id", creatorTokenId)
      .single();
    expect(token?.status).toBe("pending");
  });

  it("rejects approval after the profile wallet changes to an unverified binding", async () => {
    await requirePgPool().query(
      "UPDATE public.profiles SET wallet_address = $1 WHERE user_id = $2",
      [bs58.encode(ed25519.getPublicKey(Uint8Array.from(randomBytes(32)))), userId],
    );

    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));
    expect(result).toMatchObject({ ok: false, code: "wallet_binding_unverified" });

    const { data: token } = await admin
      .from("creator_tokens")
      .select("status")
      .eq("id", creatorTokenId)
      .single();
    expect(token?.status).toBe("pending");
  });

  it("rechecks challenge expiry after waiting for the creator-token row lock", async () => {
    const expiresAtMs = Date.now() + 4_000;
    const { error: expiryError } = await admin
      .from("artist_mint_verification_challenges")
      .update({ expires_at: new Date(expiresAtMs).toISOString() })
      .eq("id", challengeId);
    expect(expiryError).toBeNull();

    const challenge = await readChallenge();
    const lockClient = await requirePgPool().connect();
    let transactionOpen = false;
    try {
      await lockClient.query("BEGIN");
      transactionOpen = true;
      await lockClient.query(
        "SELECT id FROM public.creator_tokens WHERE id = $1 FOR UPDATE",
        [creatorTokenId],
      );

      expect(Date.now()).toBeLessThan(expiresAtMs);
      const approvalPromise = verifyAndApprove(challenge, signMessage(challenge.message));
      await new Promise((resolve) => setTimeout(resolve, expiresAtMs - Date.now() + 250));
      await lockClient.query("COMMIT");
      transactionOpen = false;

      const result = await approvalPromise;
      expect(result).toMatchObject({ ok: false, code: "challenge_expired" });

      const { data: token } = await admin
        .from("creator_tokens")
        .select("status")
        .eq("id", creatorTokenId)
        .single();
      const { data: creatorChallenge } = await admin
        .from("artist_mint_verification_challenges")
        .select("consumed_at")
        .eq("id", challengeId)
        .single();
      expect(token?.status).toBe("pending");
      expect(creatorChallenge?.consumed_at).toBeNull();
    } finally {
      if (transactionOpen) await lockClient.query("ROLLBACK");
      lockClient.release();
    }
  }, 15_000);

  it("rolls back challenge consumption when the canonical token update affects no row", async () => {
    const pool = requirePgPool();
    try {
      // Recover from a hard-interrupted prior run before installing fault injection.
      await pool.query("DROP TRIGGER IF EXISTS zz_task156_suppress_approval ON public.creator_tokens");
      await pool.query("DROP FUNCTION IF EXISTS public.__task156_suppress_approval()");
      await pool.query(`
        CREATE OR REPLACE FUNCTION public.__task156_suppress_approval()
        RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
        BEGIN
          RETURN NULL;
        END;
        $$;
      `);
      await pool.query(`
        CREATE TRIGGER zz_task156_suppress_approval
        BEFORE UPDATE ON public.creator_tokens
        FOR EACH ROW
        WHEN (OLD.id = '${creatorTokenId}'::uuid AND NEW.status = 'approved')
        EXECUTE FUNCTION public.__task156_suppress_approval();
      `);

      const challenge = await readChallenge();
      const signature = signMessage(challenge.message);
      const result = await verifyAndApprove(
        challenge,
        signature,
        async (id, uid) => {
          const client = await pool.connect();
          try {
            await client.query("BEGIN");
            await client.query(
              "SELECT set_config('request.jwt.claims', $1, true)",
              [JSON.stringify({ role: "service_role" })],
            );
            try {
              const { rows } = await client.query(
                "SELECT * FROM public.approve_verified_creator_token($1, $2)",
                [id, uid],
              );
              await client.query("COMMIT");
              return { data: rows, error: null };
            } catch (error) {
              await client.query("ROLLBACK");
              return {
                data: null,
                error: { message: error instanceof Error ? error.message : String(error) },
              };
            }
          } finally {
            client.release();
          }
        },
      );
      expect(result).toMatchObject({ ok: false, code: "approval_failed" });
      if (!result.ok) expect(result.error).toContain("creator_token_approval_update_failed");

      const { rows } = await pool.query(
        `SELECT ct.status, c.consumed_at, c.signature_verified_at
           FROM public.creator_tokens ct
           JOIN public.artist_mint_verification_challenges c
             ON c.creator_token_id = ct.id
          WHERE ct.id = $1
            AND c.id = $2`,
        [creatorTokenId, challengeId],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].status).toBe("pending");
      expect(rows[0].consumed_at).toBeNull();
      expect(rows[0].signature_verified_at).toBeNull();
    } finally {
      await pool.query("DROP TRIGGER IF EXISTS zz_task156_suppress_approval ON public.creator_tokens");
      await pool.query("DROP FUNCTION IF EXISTS public.__task156_suppress_approval()");
    }
  });

  it("rejects expired and already-consumed challenges without reusing a signature", async () => {
    const oldCreatedAt = new Date(Date.now() - 10 * 60_000).toISOString();
    const oldExpiresAt = new Date(Date.now() - 5 * 60_000).toISOString();
    const { error: expireError } = await admin
      .from("artist_mint_verification_challenges")
      .update({ created_at: oldCreatedAt, expires_at: oldExpiresAt })
      .eq("id", challengeId);
    expect(expireError).toBeNull();

    let approvalCalls = 0;
    const expired = await verifyAndApprove(
      await readChallenge(),
      signMessage((await readChallenge()).message),
      async () => {
        approvalCalls += 1;
        return { data: null, error: null };
      },
    );
    expect(expired).toMatchObject({ ok: false, code: "challenge_expired" });
    expect(approvalCalls).toBe(0);

    // A fresh challenge is required after expiry; successful use then makes
    // replay fail before the database approval RPC is called again.
    const { data: token, error: tokenError } = await admin
      .from("creator_tokens")
      .select("id,user_id,mint_address,ticker,name,updated_at")
      .eq("id", creatorTokenId)
      .single();
    expect(tokenError).toBeNull();
    challengeIds = challengeIds.filter((id) => id !== challengeId);
    await admin.from("artist_mint_verification_challenges").delete().eq("id", challengeId);
    await createChallenge(token);

    const freshChallenge = await readChallenge();
    const success = await verifyAndApprove(freshChallenge, signMessage(freshChallenge.message));
    expect(success.ok).toBe(true);

    const usedChallenge = await readChallenge();
    const replay = await verifyAndApprove(
      usedChallenge,
      signMessage(usedChallenge.message),
      async () => {
        approvalCalls += 1;
        return { data: null, error: null };
      },
    );
    expect(replay).toMatchObject({ ok: false, code: "challenge_reused" });
    expect(approvalCalls).toBe(0);
  });

  it("rejects owner/admin and legacy approval paths without proof but keeps rejection available", async () => {
    const { error: ownerUpdateError } = await artist
      .from("creator_tokens")
      .update({ status: "approved" })
      .eq("id", creatorTokenId);
    expect(ownerUpdateError).toBeTruthy();

    const { error: adminTokenUpdateError } = await reviewer
      .from("creator_tokens")
      .update({ status: "approved" })
      .eq("id", creatorTokenId);
    expect(adminTokenUpdateError?.message).toContain("wallet_verification_required");

    const { data: profileBeforeAdminUpdate, error: profileBeforeAdminUpdateError } = await admin
      .from("profiles")
      .select("token_submission_status,token_mint_address_pending,token_ticker_pending,token_submitted_at")
      .eq("user_id", userId)
      .single();
    expect(profileBeforeAdminUpdateError).toBeNull();
    expect(profileBeforeAdminUpdate?.token_submission_status).toBe("pending");

    const {
      data: adminProfileUpdateRows,
      error: adminProfileUpdateError,
      count: adminProfileUpdateCount,
    } = await reviewer
      .from("profiles")
      .update({ token_submission_status: "approved" }, { count: "exact" })
      .eq("user_id", userId)
      .select("user_id,token_submission_status");
    expect(adminProfileUpdateError).toBeNull();
    expect(adminProfileUpdateCount).toBe(0);
    expect(adminProfileUpdateRows).toEqual([]);

    const { data: profileAfterAdminUpdate, error: profileAfterAdminUpdateError } = await admin
      .from("profiles")
      .select("token_submission_status,token_mint_address_pending,token_ticker_pending,token_submitted_at")
      .eq("user_id", userId)
      .single();
    expect(profileAfterAdminUpdateError).toBeNull();
    expect(profileAfterAdminUpdate).toEqual(profileBeforeAdminUpdate);
    expect(profileAfterAdminUpdate?.token_submission_status).not.toBe("approved");

    const { data: token } = await admin
      .from("creator_tokens")
      .select("mint_address,ticker,updated_at")
      .eq("id", creatorTokenId)
      .single();
    const { error: canonicalReviewError } = await reviewer.rpc("review_creator_token", {
      _token_id: creatorTokenId,
      _decision: "approved",
      _reason: null,
      _expected_mint: token?.mint_address,
      _expected_ticker: token?.ticker,
      _expected_updated_at: token?.updated_at,
    });
    expect(canonicalReviewError?.message).toContain("wallet_verification_required");

    const { error: legacyReviewError } = await reviewer.rpc("review_token_submission", {
      _user_id: userId,
      _approve: true,
      _note: "proofless attempt",
      _expected_mint: mintAddress,
      _expected_ticker: ticker,
      _expected_submitted_at: profileSubmittedAt,
    });
    expect(legacyReviewError?.message).toContain("wallet_verification_required");

    const { error: legacyApprovalError } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(legacyApprovalError).toBeTruthy();

    const { data: rejectedToken, error: rejectTokenError } = await reviewer.rpc("review_creator_token", {
      _token_id: creatorTokenId,
      _decision: "rejected",
      _reason: "not verified",
      _expected_mint: token?.mint_address,
      _expected_ticker: token?.ticker,
      _expected_updated_at: token?.updated_at,
    });
    expect(rejectTokenError).toBeNull();
    expect(rejectedToken?.status).toBe("rejected");

    const { error: rejectProfileError } = await reviewer.rpc("review_token_submission", {
      _user_id: userId,
      _approve: false,
      _note: "not verified",
      _expected_mint: mintAddress,
      _expected_ticker: ticker,
      _expected_submitted_at: profileSubmittedAt,
    });
    expect(rejectProfileError).toBeNull();
  });

  it("does not let a cancelled legacy submission reuse its prior challenge", async () => {
    const { data, error } = await artist.rpc("cancel_artist_token_submission");
    expect(error).toBeNull();
    expect(data).toBe(true);

    const challenge = await readChallenge();
    const result = await verifyAndApprove(challenge, signMessage(challenge.message));
    expect(result).toMatchObject({ ok: false, code: "submission_changed" });

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("token_mint_address,token_ticker,token_mint_address_pending,token_ticker_pending,token_submission_status")
      .eq("user_id", userId)
      .single();
    expect(profileError).toBeNull();
    expect(profile).toMatchObject({
      token_mint_address: null,
      token_ticker: null,
      token_mint_address_pending: null,
      token_ticker_pending: null,
      token_submission_status: "none",
    });
  });

  it("denies the service-only approval RPC to anon and a different account", async () => {
    const challenge = await readChallenge();
    const { error: anonError } = await anon.rpc("approve_verified_creator_token", {
      _challenge_id: challengeId,
      _user_id: userId,
    });
    expect(anonError).toBeTruthy();

    const wrongAccount = await verifyAndApproveArtistMintChallenge(
      challenge,
      crypto.randomUUID(),
      signMessage(challenge.message),
      {
        now: Date.now(),
        verifySignature: (message, signature, wallet) =>
          verifyWalletMessage(message, signature, wallet, signatureAdapter),
        approve: async () => ({ data: null, error: null }),
      },
    );
    expect(wrongAccount).toMatchObject({ ok: false, code: "challenge_not_found" });
  });
});
