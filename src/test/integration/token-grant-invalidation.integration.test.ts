/**
 * Permanent invalidation of token grants — live backend integration test
 * ──────────────────────────────────────────────────────────────────────────
 * Grants only count for the token generation they were issued in:
 *   - re-approving a replaced, removed or rejected mint revives nothing
 *   - grants without a generation unlock nothing
 *   - clients can't change generations
 *   - a grant written from a pre-revocation snapshot stays invalid
 *   - token holders can't sign URLs for gated files
 *
 * Requires the `20261203100300_invalidate_revoked_token_grants` migration on
 * the target project.
 *
 * Skipped unless ALL of the following env vars are set:
 *   SUPABASE_TEST_URL                            — project URL
 *   SUPABASE_TEST_ANON_KEY                       — anon / publishable key
 *   SUPABASE_TEST_SERVICE_ROLE_KEY               — service role key (users, fixtures, cleanup)
 *   RUN_TOKEN_GRANT_INVALIDATION_INTEGRATION=1   — explicit opt-in safety toggle
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generateKeyPairSync } from "node:crypto";
import bs58 from "bs58";
import { Pool } from "pg";
import {
  createVerifiedCreatorWalletFixture,
  type VerifiedCreatorWalletFixture,
} from "./helpers/creator-token-proof-fixture";

const URL = process.env.SUPABASE_TEST_URL ?? "";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
const DATABASE_URL = process.env.SUPABASE_TEST_DB_URL ?? "";
const OPT_IN = process.env.RUN_TOKEN_GRANT_INVALIDATION_INTEGRATION === "1";

const isLoopbackEndpoint = (value: string, protocols: string[]) => {
  try {
    const endpoint = new globalThis.URL(value);
    return protocols.includes(endpoint.protocol) &&
      ["localhost", "127.0.0.1", "::1"].includes(
        endpoint.hostname.replace(/^\[|\]$/g, "").toLowerCase(),
      );
  } catch {
    return false;
  }
};

if (OPT_IN && (
  process.env.SUPABASE_TEST_ENVIRONMENT !== "local" ||
  !isLoopbackEndpoint(URL, ["http:", "https:"]) ||
  !isLoopbackEndpoint(DATABASE_URL, ["postgres:", "postgresql:"])
)) {
  throw new Error(
    "RUN_TOKEN_GRANT_INVALIDATION_INTEGRATION=1 requires loopback local Supabase API and database targets.",
  );
}

const ENABLED = Boolean(URL && ANON && SERVICE && DATABASE_URL && OPT_IN);
const skipMessage = !OPT_IN
  ? "skipped: set RUN_TOKEN_GRANT_INVALIDATION_INTEGRATION=1 to enable"
  : "skipped: missing SUPABASE_TEST_URL / SUPABASE_TEST_ANON_KEY / SUPABASE_TEST_SERVICE_ROLE_KEY / SUPABASE_TEST_DB_URL";

const describeIntegration = ENABLED ? describe : describe.skip;

const randomAddress = () => {
  const { publicKey } = generateKeyPairSync("ed25519");
  const { x } = publicKey.export({ format: "jwk" }) as { x: string };
  return bs58.encode(Buffer.from(x, "base64url"));
};

describeIntegration(
  `Token grant invalidation — live backend (${skipMessage})`,
  () => {
    let admin: SupabaseClient;
    let creatorClient: SupabaseClient;
    let fanClient: SupabaseClient;
    let adminUserClient: SupabaseClient;
    let pgPool: InstanceType<typeof Pool>;
    let creatorWalletProof: VerifiedCreatorWalletFixture;
    let creatorId: string;
    let fanId: string;
    let adminUserId: string;
    let gatedWorkId: string;
    let gatedPath: string;

    const fanWallet = randomAddress();
    let liveMint: string;
    let liveTokenId: string;

    const submitToken = async (mint: string) => {
      const { data, error } = await creatorClient.rpc("submit_creator_token", {
        p_mint_address: mint,
        p_ticker: "TKN",
        p_name: "Token grant invalidation fixture",
      });
      if (error) throw error;
      if (!data?.id) throw new Error("submit_creator_token returned no creator-token id");
      return data.id as string;
    };

    const removeToken = async (tokenId: string) => {
      // Exercise canonical primary removal and its mirror/grant triggers.
      const { error } = await admin
        .from("creator_tokens")
        .delete()
        .eq("id", tokenId)
        .eq("user_id", creatorId);
      if (error) throw error;
    };

    const approveToken = async (mint: string) => {
      const tokenId = await submitToken(mint);
      const { approval } = await creatorWalletProof.approve(tokenId);
      return { tokenId, approval };
    };

    const setPrimaryToken = async (tokenId: string) => {
      const { error } = await creatorClient.rpc("set_primary_creator_token", {
        p_token_id: tokenId,
      });
      if (error) throw error;
    };

    const rejectApprovedToken = async (tokenId: string) => {
      // Authenticated admins may reject without wallet proof. Keep this update
      // to status only; reviewer metadata remains server controlled.
      const { error } = await adminUserClient
        .from("creator_tokens")
        .update({ status: "rejected" })
        .eq("id", tokenId)
        .eq("status", "approved");
      if (error) throw error;
      const { data, error: readError } = await admin
        .from("creator_tokens")
        .select("status")
        .eq("id", tokenId)
        .single();
      if (readError) throw readError;
      if (data.status !== "rejected") throw new Error("Admin rejection did not resolve the approved token");
    };

    const liveToken = async () => {
      const { data, error } = await admin
        .from("profiles")
        .select("token_mint_address, token_generation")
        .eq("user_id", creatorId)
        .single();
      if (error) throw error;
      return data as { token_mint_address: string | null; token_generation: number };
    };

    const seedGrant = async (mint: string, generation?: number | null) => {
      const tokenGeneration =
        generation === undefined ? (await liveToken()).token_generation : generation;
      const { error } = await admin.from("creator_token_grants").upsert(
        {
          user_id: fanId,
          creator_id: creatorId,
          wallet_address: fanWallet,
          mint_address: mint,
          token_generation: tokenGeneration,
          balance: 1,
          expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        },
        { onConflict: "user_id,creator_id" },
      );
      if (error) throw error;
    };

    const fanSeesGatedWork = async () => {
      const { data, error } = await fanClient
        .from("works")
        .select("id")
        .eq("id", gatedWorkId);
      if (error) throw error;
      return (data ?? []).length === 1;
    };

    const fanSeesGrant = async () => {
      const { data, error } = await fanClient
        .from("creator_token_grants")
        .select("id")
        .eq("creator_id", creatorId);
      if (error) throw error;
      return (data ?? []).length === 1;
    };

    beforeAll(async () => {
      pgPool = new Pool({ connectionString: DATABASE_URL });
      admin = createClient(URL, SERVICE, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const password = `Tt!${crypto.randomUUID()}`;
      const signedInUser = async (role: string) => {
        const email = `token-invalidation-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@integration.test`;
        const { data, error } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });
        if (error || !data.user)
          throw new Error(`${role} create failed: ${error?.message}`);
        await admin
          .from("profiles")
          .upsert([{ user_id: data.user.id }], {
            onConflict: "user_id",
            ignoreDuplicates: true,
          });
        const client = createClient(URL, ANON, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { error: signInErr } = await client.auth.signInWithPassword({
          email,
          password,
        });
        if (signInErr) throw new Error(`${role} sign-in failed: ${signInErr.message}`);
        return { id: data.user.id, client };
      };

      ({ id: creatorId, client: creatorClient } = await signedInUser("creator"));
      ({ id: fanId, client: fanClient } = await signedInUser("fan"));
      ({ id: adminUserId, client: adminUserClient } = await signedInUser("admin"));
      creatorWalletProof = await createVerifiedCreatorWalletFixture({
        serviceClient: admin,
        pgPool,
        userId: creatorId,
      });

      const { error: roleErr } = await admin
        .from("user_roles")
        .insert({ user_id: adminUserId, role: "admin" });
      if (roleErr) throw roleErr;

      const { error: walletErr } = await admin
        .from("profiles")
        .update({ wallet_address: fanWallet, wallet_locked: true })
        .eq("user_id", fanId);
      if (walletErr) throw walletErr;

      gatedPath = `${creatorId}/${crypto.randomUUID()}.txt`;
      const { error: uploadErr } = await creatorClient.storage
        .from("gated-works")
        .upload(gatedPath, new Blob(["gated"], { type: "text/plain" }));
      if (uploadErr) throw uploadErr;

      const { data: work, error: workErr } = await admin
        .from("works")
        .insert({
          user_id: creatorId,
          title: "Token invalidation integration work",
          content_hash: `token-invalidation-${crypto.randomUUID()}`,
          visibility: "subscribers",
          gating: { enabled: true, gated_path: gatedPath },
        })
        .select("id")
        .single();
      if (workErr) throw workErr;
      gatedWorkId = work.id;
    }, 60_000);

    beforeEach(async () => {
      // Every test starts with a proof-approved canonical primary and a grant.
      await admin.from("creator_tokens").delete().eq("user_id", creatorId);
      liveMint = randomAddress();
      ({ tokenId: liveTokenId } = await approveToken(liveMint));
      await seedGrant(liveMint);
      expect(await fanSeesGatedWork()).toBe(true);
    }, 30_000);

    afterEach(async () => {
      await creatorWalletProof?.cleanupChallenges();
    });

    afterAll(async () => {
      const cleanupErrors: string[] = [];
      const attemptCleanup = async (label: string, action: () => Promise<unknown>) => {
        try {
          const result = await action() as { error?: { message?: string } | null } | null;
          if (result?.error) cleanupErrors.push(`${label}: ${result.error.message ?? "cleanup failed"}`);
        } catch (error) {
          cleanupErrors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
        }
      };
      const ids = [creatorId, fanId, adminUserId].filter(Boolean);
      try {
        await attemptCleanup("wallet proof", async () => creatorWalletProof?.cleanup());
        await attemptCleanup("grants", () => admin.from("creator_token_grants").delete().in("user_id", ids));
        await attemptCleanup("creator tokens", () => admin.from("creator_tokens").delete().in("user_id", ids));
        if (gatedWorkId) await attemptCleanup("gated work", () => admin.from("works").delete().eq("id", gatedWorkId));
        if (gatedPath) await attemptCleanup("gated object", () => admin.storage.from("gated-works").remove([gatedPath]));
        await attemptCleanup("user roles", () => admin.from("user_roles").delete().in("user_id", ids));
        await attemptCleanup("profiles", () => admin.from("profiles").delete().in("user_id", ids));
        for (const id of ids) await attemptCleanup(`auth user ${id}`, () => admin.auth.admin.deleteUser(id));
        if (cleanupErrors.length) throw new Error(cleanupErrors.join("; "));
      } finally {
        await pgPool?.end();
      }
    }, 30_000);

    it("doesn't revive grants when switching away from and back to an old mint", async () => {
      const replacement = await approveToken(randomAddress());
      await setPrimaryToken(replacement.tokenId);
      await setPrimaryToken(liveTokenId);

      expect((await liveToken()).token_mint_address).toBe(liveMint);
      expect(await fanSeesGatedWork()).toBe(false);
      expect(await fanSeesGrant()).toBe(false);

      await seedGrant(liveMint);
      expect(await fanSeesGatedWork()).toBe(true);
    });

    it("doesn't revive grants when a removed mint is re-approved", async () => {
      await removeToken(liveTokenId);
      const reapproved = await approveToken(liveMint);

      expect((await liveToken()).token_mint_address).toBe(liveMint);
      expect(await fanSeesGatedWork()).toBe(false);
      expect(reapproved.approval.is_primary).toBe(true);
    });

    it("doesn't revive grants when a rejected primary coin is re-approved", async () => {
      const coinMint = randomAddress();
      const coin = await approveToken(coinMint);
      await setPrimaryToken(coin.tokenId);
      await seedGrant(coinMint);
      expect(await fanSeesGatedWork()).toBe(true);

      await rejectApprovedToken(coin.tokenId);
      const reapprovedCoin = await approveToken(coinMint);

      expect((await liveToken()).token_mint_address).toBe(coinMint);
      expect(await fanSeesGatedWork()).toBe(false);
      expect(reapprovedCoin.approval.is_primary).toBe(true);
    });

    it("ignores grants without a token generation", async () => {
      await seedGrant(liveMint, null);

      expect(await fanSeesGatedWork()).toBe(false);
      expect(await fanSeesGrant()).toBe(false);
    });

    it("keeps token generations out of client control", async () => {
      const { token_generation: generation } = await liveToken();
      const replacement = await approveToken(randomAddress());
      await setPrimaryToken(replacement.tokenId);
      await setPrimaryToken(liveTokenId);

      await creatorClient
        .from("profiles")
        .update({ token_generation: generation })
        .eq("user_id", creatorId);
      // Each authenticated primary switch demotes the old primary (clearing
      // its mirror) and promotes the new one, advancing two profile changes.
      expect((await liveToken()).token_generation).toBe(generation + 4);

      // Refused by table privileges (error) or by RLS (no rows changed),
      // depending on the project's default grants.
      const { data: tampered, error } = await fanClient
        .from("creator_token_grants")
        .update({ token_generation: generation + 2 })
        .eq("user_id", fanId)
        .select("id");
      expect(error !== null || (tampered ?? []).length === 0).toBe(true);
      const { data: stored, error: readErr } = await admin
        .from("creator_token_grants")
        .select("token_generation")
        .eq("user_id", fanId)
        .single();
      if (readErr) throw readErr;
      expect(stored.token_generation).toBe(generation);
      expect(await fanSeesGatedWork()).toBe(false);
    });

    it("keeps a grant written from a pre-revocation snapshot invalid", async () => {
      const snapshot = await liveToken();
      await removeToken(liveTokenId);
      await approveToken(liveMint);

      await seedGrant(liveMint, snapshot.token_generation);
      expect(await fanSeesGatedWork()).toBe(false);
    });

    it("doesn't let token holders sign URLs for gated files", async () => {
      const { data, error } = await fanClient.storage
        .from("gated-works")
        .createSignedUrl(gatedPath, 60 * 60 * 24 * 365);
      expect(error).not.toBeNull();
      expect(data?.signedUrl).toBeUndefined();

      const owner = await creatorClient.storage
        .from("gated-works")
        .createSignedUrl(gatedPath, 60);
      expect(owner.error).toBeNull();
    });
  },
);
