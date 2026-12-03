import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseTestConfig } from "./supabase-test-config";

const RUN_FLAG = "RUN_PROFILE_TOKEN_APPROVAL_INSERT_INTEGRATION";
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
  throw new Error(`${RUN_FLAG}=1 is local-only; use a loopback SUPABASE_TEST_URL and SUPABASE_TEST_ENVIRONMENT=local.`);
}

const describeLocalIntegration = enabled ? describe : describe.skip;
const RUN_TAG = randomUUID().replaceAll("-", "").slice(0, 12);
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

interface ProfileTokenState {
  user_id: string;
  token_mint_address: string | null;
  token_ticker: string | null;
  token_mint_address_pending: string | null;
  token_ticker_pending: string | null;
  token_submission_status: "none" | "pending" | "approved" | "rejected";
  token_submitted_at: string | null;
  token_reviewed_at: string | null;
  token_review_note: string | null;
}

interface SingleFieldInsertAttempt {
  field: string;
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

const createUniqueUsername = () => `us154_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
const createUniqueTicker = () => `T${randomUUID().replaceAll("-", "").slice(0, 9).toUpperCase()}`;

const SINGLE_FIELD_INSERT_ATTEMPTS: SingleFieldInsertAttempt[] = [
  { field: "token_mint_address", payload: () => ({ token_mint_address: createValidRandomMint() }) },
  { field: "token_ticker", payload: () => ({ token_ticker: createUniqueTicker() }) },
  { field: "token_mint_address_pending", payload: () => ({ token_mint_address_pending: createValidRandomMint() }) },
  { field: "token_ticker_pending", payload: () => ({ token_ticker_pending: createUniqueTicker() }) },
  { field: "token_submission_status", payload: () => ({ token_submission_status: "approved" }) },
  { field: "token_submitted_at", payload: () => ({ token_submitted_at: "2001-02-03T04:05:06.000Z" }) },
  { field: "token_reviewed_at", payload: () => ({ token_reviewed_at: "2002-03-04T05:06:07.000Z" }) },
  { field: "token_review_note", payload: () => ({ token_review_note: `forged reviewer note ${RUN_TAG}` }) },
];

describeLocalIntegration("local profile token approval insert security", () => {
  let serviceClient: SupabaseClient | null = null;
  let ownerClient: SupabaseClient | null = null;
  let adminClient: SupabaseClient | null = null;
  let ownerUserId: string | null = null;
  let otherUserId: string | null = null;
  let adminUserId: string | null = null;

  const requireServiceClient = () => {
    if (!serviceClient) throw new Error("Integration fixture client is not initialized");
    return serviceClient;
  };

  const requireOwnerUserId = () => {
    if (!ownerUserId) throw new Error("Owner test user is not initialized");
    return ownerUserId;
  };

  const requireOtherUserId = () => {
    if (!otherUserId) throw new Error("Other test user is not initialized");
    return otherUserId;
  };

  const requireOwnerClient = () => {
    if (!ownerClient) throw new Error("Authenticated owner client is not initialized");
    return ownerClient;
  };

  const requireAdminClient = () => {
    if (!adminClient) throw new Error("Authenticated admin client is not initialized");
    return adminClient;
  };

  const requireAdminUserId = () => {
    if (!adminUserId) throw new Error("Admin test user is not initialized");
    return adminUserId;
  };

  const createTestUser = async (role: string) => {
    const email = `us154-profile-${role}-${RUN_TAG}-${randomUUID().slice(0, 8)}@integration.test`;
    const password = `Tt!${randomUUID()}`;
    const { data, error } = await requireServiceClient().auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error || !data.user) {
      throw new Error(`Failed to create ${role} test user: ${error?.message ?? "no user returned"}`);
    }

    return { id: data.user.id, email, password };
  };

  const removeTestProfiles = async () => {
    const ids = [ownerUserId, otherUserId, adminUserId].filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;

    const { error } = await requireServiceClient()
      .from("profiles")
      .delete()
      .in("user_id", ids);
    if (error) throw new Error(`Failed to remove profile fixtures: ${error.message}`);

    const { data, error: readError } = await requireServiceClient()
      .from("profiles")
      .select("user_id")
      .in("user_id", ids);
    if (readError) throw new Error(`Failed to verify profile fixtures were removed: ${readError.message}`);
    expect(data).toEqual([]);
  };

  const readProfile = async (userId: string): Promise<ProfileTokenState | null> => {
    const { data, error } = await requireServiceClient()
      .from("profiles")
      .select("user_id, token_mint_address, token_ticker, token_mint_address_pending, token_ticker_pending, token_submission_status, token_submitted_at, token_reviewed_at, token_review_note")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(`Failed to read profile fixture: ${error.message}`);
    return data as ProfileTokenState | null;
  };

  const proveBasicInsertAndRemove = async (
    client: SupabaseClient,
    userId: string,
    displayName: string,
  ) => {
    const baseProfile = {
      user_id: userId,
      username: createUniqueUsername(),
      display_name: displayName,
    };
    const { error } = await client.from("profiles").insert(baseProfile);
    expect(error).toBeNull();
    expect(await readProfile(userId)).toMatchObject({
      user_id: userId,
      token_mint_address: null,
      token_ticker: null,
      token_mint_address_pending: null,
      token_ticker_pending: null,
      token_submission_status: "none",
      token_submitted_at: null,
      token_reviewed_at: null,
      token_review_note: null,
    });

    const { error: deleteError } = await requireServiceClient()
      .from("profiles")
      .delete()
      .eq("user_id", userId);
    expect(deleteError).toBeNull();
    expect(await readProfile(userId)).toBeNull();

    return baseProfile;
  };

  beforeAll(async () => {
    serviceClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        storageKey: `us154-profile-service-${RUN_TAG}`,
      },
    });

    const owner = await createTestUser("owner");
    ownerUserId = owner.id;
    const other = await createTestUser("other");
    otherUserId = other.id;
    const admin = await createTestUser("admin");
    adminUserId = admin.id;

    const { error: roleError } = await requireServiceClient()
      .from("user_roles")
      .insert({ user_id: adminUserId, role: "admin" });
    if (roleError) throw new Error(`Failed to assign admin role: ${roleError.message}`);

    ownerClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        storageKey: `us154-profile-owner-${RUN_TAG}`,
      },
    });
    const { error: signInError } = await ownerClient.auth.signInWithPassword({
      email: owner.email,
      password: owner.password,
    });
    if (signInError) throw new Error(`Failed to sign in owner test user: ${signInError.message}`);

    adminClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        storageKey: `us154-profile-admin-${RUN_TAG}`,
      },
    });
    const { error: adminSignInError } = await adminClient.auth.signInWithPassword({
      email: admin.email,
      password: admin.password,
    });
    if (adminSignInError) throw new Error(`Failed to sign in admin test user: ${adminSignInError.message}`);

    // Supabase's auth.users trigger creates profiles automatically. Remove
    // those rows as fixture setup so each test exercises an actual INSERT.
    await removeTestProfiles();
  }, 30_000);

  beforeEach(async () => {
    // Keep each case independent and ensure the target user_id has no existing
    // row that could make the insert fail on the unique user_id constraint.
    await removeTestProfiles();
  });

  afterAll(async () => {
    const cleanupErrors: string[] = [];

    try {
      await removeTestProfiles();
    } catch (error) {
      cleanupErrors.push(error instanceof Error ? error.message : String(error));
    }

    for (const userId of [ownerUserId, otherUserId, adminUserId]) {
      if (!userId || !serviceClient) continue;
      const { error } = await serviceClient.auth.admin.deleteUser(userId);
      if (error) cleanupErrors.push(`Failed to delete test auth user: ${error.message}`);
    }

    if (cleanupErrors.length > 0) {
      throw new Error(`Integration cleanup failed: ${cleanupErrors.join("; ")}`);
    }
  }, 30_000);

  it("lets an authenticated user create their own basic profile", async () => {
    const userId = requireOwnerUserId();
    await proveBasicInsertAndRemove(
      requireOwnerClient(),
      userId,
      `US154 basic profile ${RUN_TAG}`,
    );
  });

  it("does not let an authenticated user create a profile for another account", async () => {
    const otherId = requireOtherUserId();
    expect(await readProfile(otherId)).toBeNull();

    const { error } = await requireOwnerClient().from("profiles").insert({
      user_id: otherId,
      username: createUniqueUsername(),
      display_name: `US154 foreign profile ${RUN_TAG}`,
    });

    // The target auth user exists, its auto-created profile was removed, and
    // the unique username is fresh. Therefore absence proves the owner check,
    // rather than a duplicate profile or unrelated uniqueness collision.
    expect(error?.code).toBe("42501");
    expect(await readProfile(otherId)).toBeNull();
  });

  it("does not let an authenticated user insert an approved token or forged review state", async () => {
    const userId = requireOwnerUserId();
    // Prove the base insert is valid using the same authenticated client and
    // same profile identity, then remove it before the attack attempt. This
    // rules out duplicate-user/username failures as a passing security result.
    const baseProfile = await proveBasicInsertAndRemove(
      requireOwnerClient(),
      userId,
      `US154 approved token probe ${RUN_TAG}`,
    );

    const mint = createValidRandomMint();
    const ticker = createUniqueTicker();
    const forgedSubmittedAt = "2001-02-03T04:05:06.000Z";
    const forgedReviewedAt = "2002-03-04T05:06:07.000Z";
    const forgedReviewNote = `forged reviewer note ${RUN_TAG}`;

    const { data: existingMintRows, error: mintReadError } = await requireServiceClient()
      .from("profiles")
      .select("user_id")
      .or(`token_mint_address.eq.${mint},token_mint_address_pending.eq.${mint}`);
    expect(mintReadError).toBeNull();
    expect(existingMintRows).toEqual([]);

    // Every value is valid for the current column type/status constraint. The
    // mint is a unique 32-byte base58 public key, and the profile row and
    // username are absent before this write.
    const { error: attackError } = await requireOwnerClient().from("profiles").insert({
      ...baseProfile,
      token_mint_address: mint,
      token_ticker: ticker,
      token_mint_address_pending: mint,
      token_ticker_pending: ticker,
      token_submission_status: "approved",
      token_submitted_at: forgedSubmittedAt,
      token_reviewed_at: forgedReviewedAt,
      token_review_note: forgedReviewNote,
    });

    expect(attackError?.code).toBe("42501");
    expect(await readProfile(userId)).toBeNull();
  });

  it.each(SINGLE_FIELD_INSERT_ATTEMPTS)(
    "rejects an INSERT when only $field is set",
    async ({ payload }) => {
      const userId = requireOwnerUserId();
      const baseProfile = await proveBasicInsertAndRemove(
        requireOwnerClient(),
        userId,
        `US154 single-field probe ${RUN_TAG}`,
      );

      const { error } = await requireOwnerClient().from("profiles").insert({
        ...baseProfile,
        ...payload(),
      });

      expect(error?.code).toBe("42501");
      expect(await readProfile(userId)).toBeNull();
    },
  );

  it("rejects an authenticated administrator inserting an unverified approved token", async () => {
    const userId = requireAdminUserId();
    const { data: { user }, error: authError } = await requireAdminClient().auth.getUser();
    expect(authError).toBeNull();
    expect(user?.id).toBe(userId);

    const { data: role, error: roleReadError } = await requireServiceClient()
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();
    expect(roleReadError).toBeNull();
    expect(role?.role).toBe("admin");

    const baseProfile = await proveBasicInsertAndRemove(
      requireAdminClient(),
      userId,
      `US154 admin token probe ${RUN_TAG}`,
    );
    const { error } = await requireAdminClient().from("profiles").insert({
      ...baseProfile,
      token_mint_address: createValidRandomMint(),
      token_ticker: createUniqueTicker(),
      token_submission_status: "approved",
      token_reviewed_at: "2002-03-04T05:06:07.000Z",
      token_review_note: `unverified admin approval ${RUN_TAG}`,
    });

    expect(error?.code).toBe("42501");
    expect(await readProfile(userId)).toBeNull();
  });
});
