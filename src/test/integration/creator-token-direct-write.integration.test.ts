import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Pool } from "pg";
import { getSupabaseTestConfig } from "./supabase-test-config";
import {
  createVerifiedCreatorWalletFixture,
  type VerifiedCreatorWalletFixture,
} from "./helpers/creator-token-proof-fixture";

const RUN_FLAG = "RUN_CREATOR_TOKEN_DIRECT_WRITE_INTEGRATION";
const testConfig = getSupabaseTestConfig(RUN_FLAG);
const { url, anonKey, serviceRoleKey, enabled } = testConfig;
const databaseUrl = process.env.SUPABASE_TEST_DB_URL ?? "";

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

const describeLocalIntegration = enabled && databaseUrl ? describe : describe.skip;
const RUN_TAG = randomUUID().replace(/-/g, "").slice(0, 12);
const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const TOKEN_SELECTION =
  "id, user_id, mint_address, ticker, name, is_primary, status, approved_at, approved_by, reject_reason, created_at, updated_at";

type TokenStatus = "pending" | "approved" | "rejected";
type MetadataField = "approved_at" | "approved_by" | "reject_reason";
type DatabaseError = { code?: string; message: string };

interface CreatorTokenState {
  id: string;
  user_id: string;
  mint_address: string;
  ticker: string;
  name: string | null;
  is_primary: boolean;
  status: TokenStatus;
  approved_at: string | null;
  approved_by: string | null;
  reject_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface TokenWriteResult {
  error: DatabaseError | null;
  data: unknown;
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

describeLocalIntegration("local creator_tokens direct-write security", () => {
  let serviceClient: SupabaseClient | null = null;
  let ownerClient: SupabaseClient | null = null;
  let otherClient: SupabaseClient | null = null;
  let adminClient: SupabaseClient | null = null;
  let ownerUserId: string | null = null;
  let otherUserId: string | null = null;
  let reviewerUserId: string | null = null;
  let pgPool: Pool | null = null;
  let walletProofFixture: VerifiedCreatorWalletFixture | null = null;

  const requireServiceClient = () => {
    if (!serviceClient) throw new Error("Integration fixture client is not initialized");
    return serviceClient;
  };

  const requireOwnerClient = () => {
    if (!ownerClient) throw new Error("Authenticated owner client is not initialized");
    return ownerClient;
  };

  const requireOtherClient = () => {
    if (!otherClient) throw new Error("Authenticated other-user client is not initialized");
    return otherClient;
  };

  const requireAdminClient = () => {
    if (!adminClient) throw new Error("Authenticated admin client is not initialized");
    return adminClient;
  };

  const requireOwnerUserId = () => {
    if (!ownerUserId) throw new Error("Owner test user is not initialized");
    return ownerUserId;
  };

  const requireOtherUserId = () => {
    if (!otherUserId) throw new Error("Other test user is not initialized");
    return otherUserId;
  };

  const requireReviewerUserId = () => {
    if (!reviewerUserId) throw new Error("Reviewer test user is not initialized");
    return reviewerUserId;
  };

  const requireWalletProofFixture = () => {
    if (!walletProofFixture) throw new Error("Verified creator-wallet fixture is not initialized");
    return walletProofFixture;
  };

  const createTestUser = async (role: string) => {
    const email = `us154-creator-token-${role}-${RUN_TAG}-${randomUUID().slice(0, 8)}@integration.test`;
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

  const assertSignedInAs = async (client: SupabaseClient, expectedUserId: string) => {
    const { data, error } = await client.auth.getUser();
    if (error || data.user?.id !== expectedUserId) {
      throw new Error(`Test client is not authenticated as its fixture user: ${error?.message ?? "user mismatch"}`);
    }
  };

  const readTokenById = async (tokenId: string): Promise<CreatorTokenState | null> => {
    const { data, error } = await requireServiceClient()
      .from("creator_tokens")
      .select(TOKEN_SELECTION)
      .eq("id", tokenId)
      .maybeSingle();
    if (error) throw new Error(`Failed to read creator-token fixture: ${error.message}`);
    return data as CreatorTokenState | null;
  };

  const readTokenByMint = async (
    userId: string,
    mintAddress: string,
  ): Promise<CreatorTokenState | null> => {
    const { data, error } = await requireServiceClient()
      .from("creator_tokens")
      .select(TOKEN_SELECTION)
      .eq("user_id", userId)
      .eq("mint_address", mintAddress)
      .maybeSingle();
    if (error) throw new Error(`Failed to read creator-token fixture: ${error.message}`);
    return data as CreatorTokenState | null;
  };

  const assertMintIsUnused = async (mintAddress: string) => {
    const { data, error } = await requireServiceClient()
      .from("creator_tokens")
      .select("id")
      .eq("mint_address", mintAddress);
    if (error) throw new Error(`Failed to check creator-token mint fixture: ${error.message}`);
    expect(data).toEqual([]);
  };

  const createPendingPayload = (userId: string, mintAddress = createValidRandomMint()) => ({
    user_id: userId,
    mint_address: mintAddress,
    ticker: createUniqueTicker(),
    name: `US154 direct-write ${RUN_TAG}`,
    is_primary: false,
    status: "pending" as const,
  });

  const createPendingToken = async (
    client: SupabaseClient,
    userId: string,
  ): Promise<CreatorTokenState> => {
    const payload = createPendingPayload(userId);
    await assertMintIsUnused(payload.mint_address);

    const { error } = await client.from("creator_tokens").insert(payload);
    const persisted = await readTokenByMint(userId, payload.mint_address);
    expect(error).toBeNull();
    if (!persisted) throw new Error("Authenticated pending insert did not persist");
    expect(persisted).toMatchObject({
      user_id: userId,
      mint_address: payload.mint_address,
      ticker: payload.ticker,
      is_primary: false,
      status: "pending",
      approved_at: null,
      approved_by: null,
      reject_reason: null,
    });
    return persisted;
  };

  const getMetadataValue = (field: MetadataField): string => {
    if (field === "approved_at") return "2001-02-03T04:05:06.000Z";
    if (field === "approved_by") return requireReviewerUserId();
    return `forged reviewer note ${RUN_TAG}`;
  };

  const assertRejectedWithoutAffectedRow = (result: TokenWriteResult) => {
    // RLS USING filters can yield no error and zero affected rows. A policy or
    // trigger rejection may instead return SQLSTATE 42501. Other SQL errors
    // indicate a fixture/schema problem and must not count as a security pass.
    expect(result.error === null || result.error.code === "42501").toBe(true);
    expect(result.data).toBeNull();
  };

  const assertRejectedWithInsufficientPrivilege = (result: TokenWriteResult) => {
    expect(result.error?.code).toBe("42501");
    expect(result.data).toBeNull();
  };

  const removeTestFixtures = async () => {
    const userIds = [ownerUserId, otherUserId, reviewerUserId]
      .filter((id): id is string => Boolean(id));
    if (userIds.length === 0) return;

    const { error: tokenDeleteError } = await requireServiceClient()
      .from("creator_tokens")
      .delete()
      .in("user_id", userIds);
    if (tokenDeleteError) {
      throw new Error(`Failed to remove creator-token fixtures: ${tokenDeleteError.message}`);
    }

    const { data: remainingTokens, error: tokenReadError } = await requireServiceClient()
      .from("creator_tokens")
      .select("id")
      .in("user_id", userIds);
    if (tokenReadError) {
      throw new Error(`Failed to verify creator-token fixture cleanup: ${tokenReadError.message}`);
    }
    expect(remainingTokens).toEqual([]);

    if (reviewerUserId) {
      const { error: roleDeleteError } = await requireServiceClient()
        .from("user_roles")
        .delete()
        .eq("user_id", reviewerUserId);
      if (roleDeleteError) {
        throw new Error(`Failed to remove reviewer role fixture: ${roleDeleteError.message}`);
      }
    }
  };

  beforeAll(async () => {
    pgPool = new Pool({ connectionString: databaseUrl });
    serviceClient = createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `us154-creator-token-service-${RUN_TAG}`,
      },
    });

    const owner = await createTestUser("owner");
    ownerUserId = owner.id;
    const other = await createTestUser("other");
    otherUserId = other.id;
    const reviewer = await createTestUser("reviewer");
    reviewerUserId = reviewer.id;

    walletProofFixture = await createVerifiedCreatorWalletFixture({
      serviceClient: requireServiceClient(),
      pgPool,
      userId: requireOwnerUserId(),
    });

    // Use a real auth user with an admin role as approved_by so reviewer
    // fixtures remain valid if a future schema adds a reviewer foreign key.
    const { error: roleError } = await requireServiceClient()
      .from("user_roles")
      .insert({ user_id: reviewerUserId, role: "admin" });
    if (roleError) throw new Error(`Failed to assign reviewer role: ${roleError.message}`);

    ownerClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `us154-creator-token-owner-${RUN_TAG}`,
      },
    });
    const { error: ownerSignInError } = await ownerClient.auth.signInWithPassword({
      email: owner.email,
      password: owner.password,
    });
    if (ownerSignInError) {
      throw new Error(`Failed to sign in owner test user: ${ownerSignInError.message}`);
    }
    await assertSignedInAs(ownerClient, owner.id);

    otherClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `us154-creator-token-other-${RUN_TAG}`,
      },
    });
    const { error: otherSignInError } = await otherClient.auth.signInWithPassword({
      email: other.email,
      password: other.password,
    });
    if (otherSignInError) {
      throw new Error(`Failed to sign in other test user: ${otherSignInError.message}`);
    }
    await assertSignedInAs(otherClient, other.id);

    adminClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `us154-creator-token-admin-${RUN_TAG}`,
      },
    });
    const { error: adminSignInError } = await adminClient.auth.signInWithPassword({
      email: reviewer.email,
      password: reviewer.password,
    });
    if (adminSignInError) {
      throw new Error(`Failed to sign in admin test user: ${adminSignInError.message}`);
    }
    await assertSignedInAs(adminClient, reviewer.id);
  }, 30_000);

  afterAll(async () => {
    const cleanupErrors: string[] = [];

    try {
      try {
        await walletProofFixture?.cleanup();
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : String(error));
      }

      try {
        await removeTestFixtures();
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : String(error));
      }

      for (const userId of [ownerUserId, otherUserId, reviewerUserId]) {
        if (!userId || !serviceClient) continue;
        const { error } = await serviceClient.auth.admin.deleteUser(userId);
        if (error) cleanupErrors.push(`Failed to delete test auth user: ${error.message}`);
      }

      if (cleanupErrors.length > 0) {
        throw new Error(`Integration cleanup failed: ${cleanupErrors.join("; ")}`);
      }
    } finally {
      await pgPool?.end();
    }
  }, 30_000);

  it("allows an authenticated owner to create a legitimate pending creator token", async () => {
    const persisted = await createPendingToken(
      requireOwnerClient(),
      requireOwnerUserId(),
    );

    expect(persisted).toMatchObject({
      user_id: requireOwnerUserId(),
      is_primary: false,
      status: "pending",
      approved_at: null,
      approved_by: null,
      reject_reason: null,
    });
  });

  it("does not allow an authenticated owner to insert an approved creator token", async () => {
    const userId = requireOwnerUserId();
    const payload = {
      ...createPendingPayload(userId),
      status: "approved" as const,
    };
    await assertMintIsUnused(payload.mint_address);

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .insert(payload)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenByMint(userId, payload.mint_address);

    expect(persisted).toBeNull();
    assertRejectedWithoutAffectedRow({ error, data });
  });

  it("does not allow an authenticated owner to promote their pending token to approved", async () => {
    const baseline = await createPendingToken(requireOwnerClient(), requireOwnerUserId());

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .update({ status: "approved" })
      .eq("id", baseline.id)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenById(baseline.id);

    expect(persisted).toEqual(baseline);
    assertRejectedWithoutAffectedRow({ error, data });
  });

  it("does not allow an authenticated owner to modify another account's token", async () => {
    const otherToken = await createPendingToken(requireOtherClient(), requireOtherUserId());

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .update({ ticker: createUniqueTicker() })
      .eq("id", otherToken.id)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenById(otherToken.id);

    expect(persisted).toEqual(otherToken);
    assertRejectedWithoutAffectedRow({ error, data });
  });

  it("does not allow an authenticated owner to transfer their pending token to another account", async () => {
    const baseline = await createPendingToken(requireOwnerClient(), requireOwnerUserId());

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .update({ user_id: requireOtherUserId() })
      .eq("id", baseline.id)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenById(baseline.id);

    expect(persisted).toEqual(baseline);
    assertRejectedWithoutAffectedRow({ error, data });
  });

  it("allows an authenticated owner to edit their own pending mint and ticker", async () => {
    const baseline = await createPendingToken(requireOwnerClient(), requireOwnerUserId());
    const newMint = createValidRandomMint();
    const newTicker = createUniqueTicker();
    await assertMintIsUnused(newMint);
    expect(newMint).not.toBe(baseline.mint_address);
    expect(newTicker).not.toBe(baseline.ticker);

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .update({ mint_address: newMint, ticker: newTicker })
      .eq("id", baseline.id)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenById(baseline.id);

    expect(persisted).toMatchObject({
      id: baseline.id,
      user_id: requireOwnerUserId(),
      mint_address: newMint,
      ticker: newTicker,
      is_primary: false,
      status: "pending",
      approved_at: null,
      approved_by: null,
      reject_reason: null,
      created_at: baseline.created_at,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ id: baseline.id });
  });

  it.each([
    "approved_at",
    "approved_by",
    "reject_reason",
  ] as const)("rejects INSERT attempts to forge %s", async (field) => {
    const userId = requireOwnerUserId();
    const forgedValue = getMetadataValue(field);
    const payload = {
      ...createPendingPayload(userId),
      [field]: forgedValue,
    };
    await assertMintIsUnused(payload.mint_address);

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .insert(payload)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenByMint(userId, payload.mint_address);

    // Keep the readback before the assertions so a failed security expectation
    // still records whether the forged metadata persisted.
    if (field === "approved_at") {
      const persistedTimestamp = persisted?.approved_at
        ? Date.parse(persisted.approved_at)
        : null;
      expect(
        persistedTimestamp,
        `forged ${field} should not be persisted by an authenticated INSERT (timestamps compared by instant)`,
      ).not.toBe(Date.parse(forgedValue));
    } else {
      expect(
        persisted?.[field],
        `forged ${field} should not be persisted by an authenticated INSERT`,
      ).not.toBe(forgedValue);
    }
    expect(persisted).toBeNull();
    assertRejectedWithInsufficientPrivilege({ error, data });
  });

  it.each([
    "approved_at",
    "approved_by",
    "reject_reason",
  ] as const)("rejects UPDATE attempts to forge %s", async (field) => {
    const baseline = await createPendingToken(requireOwnerClient(), requireOwnerUserId());
    const value = getMetadataValue(field);
    const update = { [field]: value };

    const { data, error } = await requireOwnerClient()
      .from("creator_tokens")
      .update(update)
      .eq("id", baseline.id)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenById(baseline.id);

    expect(
      persisted?.[field],
      `forged ${field} should match its pre-write value; updated_at is checked separately`,
    ).toBe(baseline[field]);
    expect(
      persisted?.updated_at,
      "a rejected metadata UPDATE should not persist the automatic updated_at change",
    ).toBe(baseline.updated_at);
    expect(persisted).toEqual(baseline);
    assertRejectedWithInsufficientPrivilege({ error, data });
  });

  it.each([
    "approved_at",
    "approved_by",
    "reject_reason",
  ] as const)("rejects authenticated admins from inserting %s directly", async (field) => {
    const userId = requireReviewerUserId();
    const payload = {
      ...createPendingPayload(userId),
      [field]: getMetadataValue(field),
    };
    await assertMintIsUnused(payload.mint_address);

    const { data, error } = await requireAdminClient()
      .from("creator_tokens")
      .insert(payload)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenByMint(userId, payload.mint_address);

    expect(persisted).toBeNull();
    assertRejectedWithInsufficientPrivilege({ error, data });
  });

  it.each([
    "approved_at",
    "approved_by",
    "reject_reason",
  ] as const)("rejects authenticated admins from updating %s directly", async (field) => {
    const baseline = await createPendingToken(requireOwnerClient(), requireOwnerUserId());
    const { data, error } = await requireAdminClient()
      .from("creator_tokens")
      .update({ [field]: getMetadataValue(field) })
      .eq("id", baseline.id)
      .select("id")
      .maybeSingle();
    const persisted = await readTokenById(baseline.id);

    expect(persisted).toEqual(baseline);
    assertRejectedWithInsufficientPrivilege({ error, data });
  });

  it("requires wallet proof for approval and preserves trusted rejection metadata", async () => {
    const approvedToken = await createPendingToken(requireOwnerClient(), requireOwnerUserId());
    const rejectedToken = await createPendingToken(requireOwnerClient(), requireOwnerUserId());
    const rejectionReason = `reviewer rejection ${RUN_TAG}`;

    const { error: prooflessApproveError } = await requireAdminClient().rpc("review_creator_token", {
      _token_id: approvedToken.id,
      _decision: "approved",
      _reason: null,
      _expected_mint: approvedToken.mint_address,
      _expected_ticker: approvedToken.ticker,
      _expected_updated_at: approvedToken.updated_at,
    });
    expect(prooflessApproveError?.message).toContain("wallet_verification_required");
    expect(await readTokenById(approvedToken.id)).toMatchObject({
      status: "pending",
      approved_at: null,
      approved_by: null,
      reject_reason: null,
    });

    const proofApproval = await requireWalletProofFixture().approve(approvedToken.id);
    expect(proofApproval.approval).toMatchObject({
      creator_token_id: approvedToken.id,
      mint_address: approvedToken.mint_address,
      ticker: approvedToken.ticker,
    });
    expect(await readTokenById(approvedToken.id)).toMatchObject({
      status: "approved",
      approved_by: null,
      reject_reason: null,
    });
    expect((await readTokenById(approvedToken.id))?.approved_at).not.toBeNull();

    const { error: rejectError } = await requireAdminClient().rpc("review_creator_token", {
      _token_id: rejectedToken.id,
      _decision: "rejected",
      _reason: rejectionReason,
      _expected_mint: rejectedToken.mint_address,
      _expected_ticker: rejectedToken.ticker,
      _expected_updated_at: rejectedToken.updated_at,
    });
    expect(rejectError).toBeNull();

    expect(await readTokenById(approvedToken.id)).toMatchObject({
      status: "approved",
      approved_by: null,
      reject_reason: null,
    });
    expect((await readTokenById(approvedToken.id))?.approved_at).not.toBeNull();
    expect(await readTokenById(rejectedToken.id)).toMatchObject({
      status: "rejected",
      approved_at: null,
      approved_by: null,
      reject_reason: rejectionReason,
    });
  });
});
