import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL =
  process.env.SUPABASE_TEST_URL ?? process.env.VITE_SUPABASE_URL ?? "";
const ANON =
  process.env.SUPABASE_TEST_ANON_KEY ??
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
const ENABLED =
  Boolean(URL && ANON && SERVICE) &&
  process.env.RUN_ARTIST_MINT_APPROVAL_INTEGRATION === "1";
const describeIntegration = ENABLED ? describe : describe.skip;

const MINT = "So11111111111111111111111111111111111111112";
const WALLET = "11111111111111111111111111111111";
const TICKER = "RHOZE";
const staleProfileCases = [
  {
    description: "the pending mint changed after challenge issuance",
    update: { token_mint_address_pending: "ChangedMintAddress" },
  },
  {
    description: "the pending ticker changed after challenge issuance",
    update: { token_ticker_pending: "CHANGED" },
  },
  {
    description: "the profile wallet no longer matches the creator",
    update: { wallet_address: "11111111111111111111111111111112" },
  },
] as const;

describeIntegration("verified artist mint auto-approval", () => {
  let admin: SupabaseClient;
  let anon: SupabaseClient;
  let artist: SupabaseClient;
  let userId: string;
  let challengeId: string;
  let userEmail: string;
  let userPassword: string;

  beforeAll(async () => {
    admin = createClient(URL, SERVICE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anon = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    userEmail = `artist-mint-approval-${crypto.randomUUID()}@integration.test`;
    userPassword = `Tt!${crypto.randomUUID()}`;
    const { data, error } = await admin.auth.admin.createUser({
      email: userEmail,
      password: userPassword,
      email_confirm: true,
    });
    if (error || !data.user) {
      throw new Error(`Failed to create integration user: ${error?.message ?? "no user"}`);
    }
    userId = data.user.id;

    artist = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInError } = await artist.auth.signInWithPassword({
      email: userEmail,
      password: userPassword,
    });
    if (signInError) {
      throw new Error(`Failed to sign in integration user: ${signInError.message}`);
    }
  }, 60_000);

  beforeEach(async () => {
    const { error: profileError } = await admin
      .from("profiles")
      .update({
        wallet_address: WALLET,
        token_mint_address: null,
        token_ticker: null,
        token_mint_address_pending: MINT,
        token_ticker_pending: TICKER,
        token_submission_status: "pending",
      })
      .eq("user_id", userId);
    if (profileError) throw new Error(`Failed to seed profile: ${profileError.message}`);

    challengeId = crypto.randomUUID();
    const { error: challengeError } = await admin
      .from("artist_mint_verification_challenges")
      .insert({
        id: challengeId,
        user_id: userId,
        mint_address: MINT,
        token_ticker: TICKER,
        creator_wallet: WALLET,
        message: "integration test signature challenge",
        expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      });
    if (challengeError) {
      throw new Error(`Failed to seed challenge: ${challengeError.message}`);
    }
  });

  afterEach(async () => {
    if (challengeId) {
      await admin
        .from("artist_mint_verification_challenges")
        .delete()
        .eq("id", challengeId);
    }
  });

  afterAll(async () => {
    if (artist) await artist.auth.signOut();
    if (userId) await admin.auth.admin.deleteUser(userId);
  }, 30_000);

  it("atomically approves the matching pending mint and ticker and consumes the challenge", async () => {
    const { data, error } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0]).toMatchObject({ mint_address: MINT, ticker: TICKER });
    expect(data?.[0].approved_at).toBeTruthy();

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select(
        "token_mint_address,token_ticker,token_mint_address_pending,token_ticker_pending,token_submission_status,token_reviewed_at",
      )
      .eq("user_id", userId)
      .single();
    expect(profileError).toBeNull();
    expect(profile).toMatchObject({
      token_mint_address: MINT,
      token_ticker: TICKER,
      token_mint_address_pending: null,
      token_ticker_pending: null,
      token_submission_status: "approved",
    });
    expect(profile?.token_reviewed_at).toBeTruthy();

    const { data: challenge, error: challengeError } = await admin
      .from("artist_mint_verification_challenges")
      .select("consumed_at")
      .eq("id", challengeId)
      .single();
    expect(challengeError).toBeNull();
    expect(challenge?.consumed_at).toBeTruthy();
  });

  it("clears the previous ticker when the verified replacement ticker is null", async () => {
    const { error: profileError } = await admin
      .from("profiles")
      .update({
        token_mint_address: "PreviousMintAddress",
        token_ticker: "OLD",
        token_ticker_pending: null,
      })
      .eq("user_id", userId);
    expect(profileError).toBeNull();

    const { error: challengeError } = await admin
      .from("artist_mint_verification_challenges")
      .update({ token_ticker: null })
      .eq("id", challengeId);
    expect(challengeError).toBeNull();

    const { data, error } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(error).toBeNull();
    expect(data?.[0]?.ticker).toBeNull();

    const { data: profile, error: resultError } = await admin
      .from("profiles")
      .select("token_mint_address,token_ticker")
      .eq("user_id", userId)
      .single();
    expect(resultError).toBeNull();
    expect(profile).toMatchObject({
      token_mint_address: MINT,
      token_ticker: null,
    });
  });

  it.each(staleProfileCases)("does not approve when $description", async ({ update }) => {
    const { error: updateError } = await admin
      .from("profiles")
      .update(update)
      .eq("user_id", userId);
    expect(updateError).toBeNull();

    const { data, error } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("allows the owner to cancel a pending-only token submission", async () => {
    const { data, error } = await artist.rpc("cancel_artist_token_submission");
    expect(error).toBeNull();
    expect(data).toBe(true);

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select(
        "token_mint_address,token_ticker,token_mint_address_pending,token_ticker_pending,token_submission_status",
      )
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

  it("does not approve a challenge for a different user", async () => {
    const { data, error } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: crypto.randomUUID() },
    );
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("does not approve an expired or previously consumed challenge", async () => {
    const createdAt = new Date(Date.now() - 10 * 60_000);
    const expiredAt = new Date(Date.now() - 5 * 60_000);
    const { error: expireError } = await admin
      .from("artist_mint_verification_challenges")
      .update({
        created_at: createdAt.toISOString(),
        expires_at: expiredAt.toISOString(),
      })
      .eq("id", challengeId);
    expect(expireError).toBeNull();

    const { data: expired, error: expiredError } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(expiredError).toBeNull();
    expect(expired).toEqual([]);

    const { error: renewError } = await admin
      .from("artist_mint_verification_challenges")
      .update({
        created_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      })
      .eq("id", challengeId);
    expect(renewError).toBeNull();

    const { data: firstUse, error: firstError } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(firstError).toBeNull();
    expect(firstUse).toHaveLength(1);

    const { data: replay, error: replayError } = await admin.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(replayError).toBeNull();
    expect(replay).toEqual([]);
  });

  it("denies RPC execution to anon clients", async () => {
    const { error } = await anon.rpc(
      "approve_verified_artist_token_submission",
      { _challenge_id: challengeId, _user_id: userId },
    );
    expect(error).toBeTruthy();
  });
});
