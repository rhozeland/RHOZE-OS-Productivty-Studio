import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseTestConfig } from "./supabase-test-config";

const RUN_FLAG = "RUN_PROFILE_TOKEN_APPROVAL_UPDATE_INTEGRATION";
const testConfig = getSupabaseTestConfig(RUN_FLAG);
const { url, anonKey, serviceRoleKey, enabled } = testConfig;

const isLoopbackUrl = (value: string) => {
  try {
    const hostname = new URL(value).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return ["localhost", "127.0.0.1", "::1"].includes(hostname);
  } catch {
    return false;
  }
};

if (
  enabled &&
  (process.env.SUPABASE_TEST_ENVIRONMENT !== "local" || !isLoopbackUrl(url))
) {
  throw new Error(
    `${RUN_FLAG}=1 is local-only; use a loopback SUPABASE_TEST_URL and SUPABASE_TEST_ENVIRONMENT=local.`,
  );
}

const describeLocalIntegration = enabled ? describe : describe.skip;
const RUN_TAG = randomUUID().replace(/-/g, "").slice(0, 12);
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

interface ProfileTokenState {
  user_id: string;
  display_name: string | null;
  token_mint_address: string | null;
  token_ticker: string | null;
  token_mint_address_pending: string | null;
  token_ticker_pending: string | null;
  token_submission_status: "none" | "pending" | "approved" | "rejected";
  token_submitted_at: string | null;
  token_reviewed_at: string | null;
  token_review_note: string | null;
}

interface ProtectedFieldUpdateAttempt {
  field: keyof Pick<
    ProfileTokenState,
    | "token_mint_address_pending"
    | "token_ticker_pending"
    | "token_submission_status"
    | "token_submitted_at"
    | "token_reviewed_at"
    | "token_review_note"
  >;
  payload: () => Record<string, unknown>;
}

const createValidRandomMint = () => {
  const bytes = randomBytes(32);
  let value = BigInt(`0x${bytes.toString("hex")}`);
  let encoded = "";

  while (value > 0n) {
    const remainder = Number(value % 58n);
    encoded = BASE58_ALPHABET[remainder] + encoded;
    value /= 58n;
  }

  let leadingZeroBytes = 0;
  while (leadingZeroBytes < bytes.length && bytes[leadingZeroBytes] === 0) {
    leadingZeroBytes += 1;
  }

  return `${"1".repeat(leadingZeroBytes)}${encoded}`;
};

const createUniqueTicker = () => `T${randomUUID().replace(/-/g, "").slice(0, 9).toUpperCase()}`;
const profileSelection =
  "user_id, display_name, token_mint_address, token_ticker, token_mint_address_pending, token_ticker_pending, token_submission_status, token_submitted_at, token_reviewed_at, token_review_note";

const PROTECTED_FIELD_UPDATE_ATTEMPTS: ProtectedFieldUpdateAttempt[] = [
  {
    field: "token_mint_address_pending",
    payload: () => ({ token_mint_address_pending: createValidRandomMint() }),
  },
  {
    field: "token_ticker_pending",
    payload: () => ({ token_ticker_pending: createUniqueTicker() }),
  },
  { field: "token_submission_status", payload: () => ({ token_submission_status: "approved" }) },
  { field: "token_submitted_at", payload: () => ({ token_submitted_at: "2001-02-03T04:05:06.000Z" }) },
  { field: "token_reviewed_at", payload: () => ({ token_reviewed_at: "2002-03-04T05:06:07.000Z" }) },
  { field: "token_review_note", payload: () => ({ token_review_note: `forged review note ${RUN_TAG}` }) },
];

describeLocalIntegration("local profile token approval update security", () => {
  let serviceClient: SupabaseClient | null = null;
  let ownerClient: SupabaseClient | null = null;
  let ownerUserId: string | null = null;
  let ownerEmail: string | null = null;
  let ownerPassword: string | null = null;

  const requireServiceClient = () => {
    if (!serviceClient) throw new Error("Integration fixture client is not initialized");
    return serviceClient;
  };

  const requireOwnerClient = () => {
    if (!ownerClient) throw new Error("Authenticated owner client is not initialized");
    return ownerClient;
  };

  const requireOwnerUserId = () => {
    if (!ownerUserId) throw new Error("Owner test user is not initialized");
    return ownerUserId;
  };

  const readProfile = async (): Promise<ProfileTokenState | null> => {
    const { data, error } = await requireServiceClient()
      .from("profiles")
      .select(profileSelection)
      .eq("user_id", requireOwnerUserId())
      .maybeSingle();

    if (error) throw new Error(`Failed to read profile fixture: ${error.message}`);
    return data as ProfileTokenState | null;
  };

  const removeTestProfile = async () => {
    if (!ownerUserId) return;

    const { error } = await requireServiceClient()
      .from("profiles")
      .delete()
      .eq("user_id", ownerUserId);
    if (error) throw new Error(`Failed to remove profile fixture: ${error.message}`);

    const { data, error: readError } = await requireServiceClient()
      .from("profiles")
      .select("user_id")
      .eq("user_id", ownerUserId)
      .maybeSingle();
    if (readError) throw new Error(`Failed to verify profile fixture removal: ${readError.message}`);
    expect(data).toBeNull();
  };

  const resetProfile = async () => {
    const userId = requireOwnerUserId();
    const { data, error } = await requireServiceClient()
      .from("profiles")
      .update({
        display_name: `US154 update baseline ${RUN_TAG}`,
        token_mint_address: null,
        token_ticker: null,
        token_mint_address_pending: null,
        token_ticker_pending: null,
        token_submission_status: "none",
        token_submitted_at: null,
        token_reviewed_at: null,
        token_review_note: null,
      })
      .eq("user_id", userId)
      .select("user_id")
      .single();

    if (error) throw new Error(`Failed to reset profile fixture: ${error.message}`);
    expect(data.user_id).toBe(userId);
    expect(await readProfile()).toMatchObject({
      user_id: userId,
      display_name: `US154 update baseline ${RUN_TAG}`,
      token_mint_address: null,
      token_ticker: null,
      token_mint_address_pending: null,
      token_ticker_pending: null,
      token_submission_status: "none",
      token_submitted_at: null,
      token_reviewed_at: null,
      token_review_note: null,
    });
  };

  const submitPendingToken = async (): Promise<ProfileTokenState> => {
    const userId = requireOwnerUserId();
    const mint = createValidRandomMint();
    const ticker = createUniqueTicker();
    const { error } = await requireOwnerClient()
      .from("profiles")
      .update({ token_mint_address: mint, token_ticker: ticker })
      .eq("user_id", userId)
      .select("user_id")
      .single();

    if (error) throw new Error(`Failed to create pending token fixture: ${error.message}`);

    const profile = await readProfile();
    expect(profile).toMatchObject({
      user_id: userId,
      token_mint_address: null,
      token_ticker: null,
      token_mint_address_pending: mint,
      token_ticker_pending: ticker,
      token_submission_status: "pending",
      token_reviewed_at: null,
      token_review_note: null,
    });
    expect(profile?.token_submitted_at).toBeTruthy();
    return profile as ProfileTokenState;
  };

  beforeAll(async () => {
    serviceClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `us154-profile-update-service-${RUN_TAG}`,
      },
    });

    ownerEmail = `us154-profile-update-${RUN_TAG}@integration.test`;
    ownerPassword = `Tt!${randomUUID()}`;
    const { data: created, error: createError } = await requireServiceClient().auth.admin.createUser({
      email: ownerEmail,
      password: ownerPassword,
      email_confirm: true,
    });
    if (createError || !created.user) {
      throw new Error(`Failed to create owner test user: ${createError?.message ?? "no user returned"}`);
    }
    ownerUserId = created.user.id;

    ownerClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `us154-profile-update-owner-${RUN_TAG}`,
      },
    });
    const { error: signInError } = await ownerClient.auth.signInWithPassword({
      email: ownerEmail,
      password: ownerPassword,
    });
    if (signInError) throw new Error(`Failed to sign in owner test user: ${signInError.message}`);

    const { data: authData, error: authError } = await ownerClient.auth.getUser();
    if (authError || authData.user?.id !== ownerUserId) {
      throw new Error(`Owner client is not authenticated as its fixture user: ${authError?.message ?? "user mismatch"}`);
    }

    // Supabase's auth.users trigger creates a basic profile automatically.
    // Keep that row because this suite exercises UPDATE authorization.
    const profile = await readProfile();
    if (!profile) throw new Error("Auth fixture did not create its profile row");
  }, 30_000);

  beforeEach(async () => {
    await resetProfile();
  });

  afterAll(async () => {
    const cleanupErrors: string[] = [];

    try {
      await removeTestProfile();
    } catch (error) {
      cleanupErrors.push(error instanceof Error ? error.message : String(error));
    }

    if (ownerUserId && serviceClient) {
      const { error } = await serviceClient.auth.admin.deleteUser(ownerUserId);
      if (error) cleanupErrors.push(`Failed to delete owner test auth user: ${error.message}`);
    }

    if (cleanupErrors.length > 0) {
      throw new Error(`Integration cleanup failed: ${cleanupErrors.join("; ")}`);
    }
  }, 30_000);

  it.each(PROTECTED_FIELD_UPDATE_ATTEMPTS)(
    "rejects an authenticated owner updating protected field $field with SQLSTATE 42501",
    async ({ field, payload }) => {
      const baseline = await submitPendingToken();
      const update = payload();
      expect(update[field]).not.toBe(baseline[field]);

      const { error } = await requireOwnerClient()
        .from("profiles")
        .update(update)
        .eq("user_id", requireOwnerUserId());

      expect(error?.code).toBe("42501");
      expect(await readProfile()).toEqual(baseline);
    },
  );

  it("keeps a normal submission pending and discards forged approval metadata", async () => {
    const userId = requireOwnerUserId();
    const submittedMint = createValidRandomMint();
    const submittedTicker = createUniqueTicker();
    const forgedMint = createValidRandomMint();
    const forgedTicker = createUniqueTicker();
    const forgedSubmittedAt = "2001-02-03T04:05:06.000Z";
    const forgedReviewedAt = "2002-03-04T05:06:07.000Z";
    const forgedReviewNote = `forged approval metadata ${RUN_TAG}`;

    const { error } = await requireOwnerClient()
      .from("profiles")
      .update({
        token_mint_address: submittedMint,
        token_ticker: submittedTicker,
        token_mint_address_pending: forgedMint,
        token_ticker_pending: forgedTicker,
        token_submission_status: "approved",
        token_submitted_at: forgedSubmittedAt,
        token_reviewed_at: forgedReviewedAt,
        token_review_note: forgedReviewNote,
      })
      .eq("user_id", userId)
      .select("user_id")
      .single();

    expect(error).toBeNull();
    const persisted = await readProfile();
    expect(persisted).toMatchObject({
      user_id: userId,
      token_mint_address: null,
      token_ticker: null,
      token_mint_address_pending: submittedMint,
      token_ticker_pending: submittedTicker,
      token_submission_status: "pending",
      token_reviewed_at: null,
      token_review_note: null,
    });
    expect(persisted?.token_submitted_at).toBeTruthy();
    expect(Date.parse(persisted?.token_submitted_at ?? "")).not.toBe(Date.parse(forgedSubmittedAt));
    expect(persisted?.token_mint_address_pending).not.toBe(forgedMint);
    expect(persisted?.token_ticker_pending).not.toBe(forgedTicker);
  });

  it("allows ordinary profile fields to be updated", async () => {
    const userId = requireOwnerUserId();
    const newDisplayName = `US154 ordinary update ${RUN_TAG}`;
    const { error } = await requireOwnerClient()
      .from("profiles")
      .update({ display_name: newDisplayName })
      .eq("user_id", userId)
      .select("user_id")
      .single();

    expect(error).toBeNull();
    expect(await readProfile()).toMatchObject({
      user_id: userId,
      display_name: newDisplayName,
      token_mint_address: null,
      token_ticker: null,
      token_mint_address_pending: null,
      token_ticker_pending: null,
      token_submission_status: "none",
      token_submitted_at: null,
      token_reviewed_at: null,
      token_review_note: null,
    });
  });
});
