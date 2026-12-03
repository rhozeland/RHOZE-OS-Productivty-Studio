// @vitest-environment node
/**
 * Successful token unlock through the verify-token-grant handler
 * ──────────────────────────────────────────────────────────────
 * Runs the production request handler against a real Supabase database, with
 * only the Solana RPC replaced by a fixture that reports a positive balance.
 *
 *   - a signed challenge for the caller's linked wallet is granted
 *   - the grant stores the wallet, the creator's live mint and token
 *     generation, and a 24-hour expiry
 *   - the grant unlocks the creator's gated works until the token is revoked
 *
 * Skipped unless ALL of the following env vars are set (there is no fallback
 * to the app's VITE_* settings):
 *   SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, SUPABASE_TEST_SERVICE_ROLE_KEY
 *   RUN_TOKEN_GRANT_SUCCESS_INTEGRATION=1
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generateKeyPairSync, sign as ed25519Sign } from "node:crypto";
import bs58 from "bs58";
import { ed25519 } from "@noble/curves/ed25519";
import {
  createVerifyTokenGrantHandler,
  type TokenGrantRequest,
} from "../../../supabase/functions/_shared/verify-token-grant-handler";
import { verifyWalletMessage } from "../../../supabase/functions/_shared/wallet-signature-verifier";

const URL = process.env.SUPABASE_TEST_URL ?? "";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
const ENABLED =
  Boolean(URL && ANON && SERVICE) &&
  process.env.RUN_TOKEN_GRANT_SUCCESS_INTEGRATION === "1";
const describeIntegration = ENABLED ? describe : describe.skip;

const TEST_RPC_URL = "https://solana.integration.invalid";
const FIXTURE_BALANCE = 42.5;
const DAY_MS = 24 * 60 * 60 * 1000;

const makeWallet = () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const { x } = publicKey.export({ format: "jwk" }) as { x: string };
  return {
    address: bs58.encode(Buffer.from(x, "base64url")),
    sign: (message: string) =>
      bs58.encode(ed25519Sign(null, Buffer.from(message, "utf8"), privateKey)),
  };
};

// Same verification code production uses, with Node-side crypto.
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

const parseBody = (body: unknown) => {
  const action = (body as { action?: unknown } | null)?.action;
  return action === "challenge" || action === "grant"
    ? { data: body as TokenGrantRequest }
    : { details: { formErrors: ["Invalid request fixture"], fieldErrors: {} } };
};

describeIntegration("successful token unlock through verify-token-grant", () => {
  let admin: SupabaseClient;
  let creatorClient: SupabaseClient;
  let adminUserClient: SupabaseClient;
  let fanClient: SupabaseClient;
  let fanToken = "";
  let fanId = "";
  let creatorId = "";
  let adminUserId = "";
  let gatedWorkId = "";
  let handler: (req: Request) => Promise<Response>;
  const fanWallet = makeWallet();
  const mint = makeWallet().address;
  const rpcCalls: Array<{ owner: string; mint: string }> = [];
  // Runs once while the handler waits on the Solana fixture.
  let duringRpc: (() => Promise<void>) | null = null;

  const signIn = async (email: string, password: string) => {
    const client = createClient(URL, ANON, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.session) throw new Error(`Sign-in failed: ${error?.message}`);
    return { client, token: data.session.access_token };
  };

  // review_token_submission only acts on the exact submission the admin saw.
  const approvePendingToken = async () => {
    const { data, error } = await admin
      .from("profiles")
      .select("token_mint_address_pending, token_ticker_pending, token_submitted_at")
      .eq("user_id", creatorId)
      .single();
    if (error) throw error;
    const { error: reviewErr } = await adminUserClient.rpc("review_token_submission", {
      _user_id: creatorId,
      _approve: true,
      _expected_mint: data.token_mint_address_pending,
      _expected_ticker: data.token_ticker_pending,
      _expected_submitted_at: data.token_submitted_at,
    });
    if (reviewErr) throw reviewErr;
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

  const post = async (body: Record<string, unknown>) => {
    const res = await handler(
      new Request("http://edge-function.test", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };

  // Challenge, sign with the linked wallet, and submit the grant.
  const unlock = async () => {
    const challenge = await post({
      action: "challenge",
      creatorId,
      walletAddress: fanWallet.address,
    });
    expect(challenge.status).toBe(200);
    return post({
      action: "grant",
      challengeId: challenge.body.challengeId,
      walletAddress: fanWallet.address,
      signature: fanWallet.sign(challenge.body.message),
    });
  };

  const fanSeesGatedWork = async () => {
    const { data, error } = await fanClient.from("works").select("id").eq("id", gatedWorkId);
    if (error) throw error;
    return (data ?? []).length === 1;
  };

  beforeAll(async () => {
    admin = createClient(URL, SERVICE, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const password = `Tt!${crypto.randomUUID()}`;
    const mkUser = async (role: string) => {
      const email = `token-success-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@integration.test`;
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (error || !data.user) throw new Error(`${role} create failed: ${error?.message}`);
      return { id: data.user.id, email };
    };

    const fan = await mkUser("fan");
    const creator = await mkUser("creator");
    const adminUser = await mkUser("admin");
    fanId = fan.id;
    creatorId = creator.id;
    adminUserId = adminUser.id;

    await admin
      .from("profiles")
      .upsert([{ user_id: fanId }, { user_id: creatorId }, { user_id: adminUserId }], {
        onConflict: "user_id",
        ignoreDuplicates: true,
      });
    const { error: roleErr } = await admin
      .from("user_roles")
      .insert({ user_id: adminUserId, role: "admin" });
    if (roleErr) throw roleErr;
    const { error: linkErr } = await admin
      .from("profiles")
      .update({ wallet_address: fanWallet.address, wallet_locked: true })
      .eq("user_id", fanId);
    if (linkErr) throw linkErr;

    ({ client: fanClient, token: fanToken } = await signIn(fan.email, password));
    ({ client: creatorClient } = await signIn(creator.email, password));
    ({ client: adminUserClient } = await signIn(adminUser.email, password));

    const { data: work, error: workErr } = await admin
      .from("works")
      .insert({
        user_id: creatorId,
        title: "Token unlock success integration work",
        content_hash: `token-success-${crypto.randomUUID()}`,
        visibility: "subscribers",
      })
      .select("id")
      .single();
    if (workErr) throw workErr;
    gatedWorkId = work.id;

    handler = createVerifyTokenGrantHandler({
      getEnv: (name) =>
        name === "SUPABASE_URL" ? URL : name === "SUPABASE_SERVICE_ROLE_KEY" ? SERVICE : undefined,
      createAdminClient: () => admin,
      parseBody,
      isValidWalletSignature: (message, signature, walletAddress) =>
        verifyWalletMessage(message, signature, walletAddress, signatureAdapter),
      getSolanaConfig: () => ({ rpcUrl: TEST_RPC_URL }),
      // Only the external Solana RPC is replaced.
      fetch: async (input, init) => {
        if (String(input) !== TEST_RPC_URL) {
          throw new Error(`Unexpected outbound URL in integration fixture: ${String(input)}`);
        }
        const hook = duringRpc;
        duringRpc = null;
        await hook?.();
        const request = JSON.parse(String(init?.body)) as {
          method: string;
          params: [string, { mint: string }];
        };
        expect(request.method).toBe("getTokenAccountsByOwner");
        rpcCalls.push({ owner: request.params[0], mint: request.params[1].mint });
        const account = (uiAmount: number) => ({
          account: { data: { parsed: { info: { tokenAmount: { uiAmount } } } } },
        });
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            result: { value: [account(40), account(FIXTURE_BALANCE - 40)] },
          }),
          { status: 200 },
        );
      },
    });
  }, 60_000);

  beforeEach(async () => {
    // Every test starts with the creator's mint approved and no grants.
    rpcCalls.length = 0;
    duringRpc = null;
    await admin.from("creator_token_grants").delete().eq("user_id", fanId);
    if ((await liveToken()).token_mint_address !== mint) {
      const { error } = await creatorClient
        .from("profiles")
        .update({ token_mint_address: mint, token_ticker: "TKN" })
        .eq("user_id", creatorId);
      if (error) throw error;
      await approvePendingToken();
    }
    expect((await liveToken()).token_mint_address).toBe(mint);
  }, 30_000);

  afterAll(async () => {
    try {
      const ids = [fanId, creatorId, adminUserId].filter(Boolean);
      await admin.from("creator_token_grants").delete().in("user_id", ids);
      if (gatedWorkId) await admin.from("works").delete().eq("id", gatedWorkId);
      await admin.from("user_roles").delete().in("user_id", ids);
      await admin.from("profiles").delete().in("user_id", ids);
      for (const id of ids) await admin.auth.admin.deleteUser(id);
    } catch {
      // Best-effort cleanup — never mask the real assertion failure.
    }
  }, 30_000);

  it("grants access and records the wallet, live mint, token generation, and 24-hour expiry", async () => {
    expect(await fanSeesGatedWork()).toBe(false);
    const { token_generation: generation } = await liveToken();

    const before = Date.now();
    const res = await unlock();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ granted: true, balance: FIXTURE_BALANCE, ticker: "TKN" });
    expect(rpcCalls).toEqual([{ owner: fanWallet.address, mint }]);

    const { data: grant, error } = await admin
      .from("creator_token_grants")
      .select("wallet_address, mint_address, token_generation, balance, expires_at")
      .eq("user_id", fanId)
      .eq("creator_id", creatorId)
      .single();
    if (error) throw error;
    expect(grant.wallet_address).toBe(fanWallet.address);
    expect(grant.mint_address).toBe(mint);
    expect(grant.token_generation).toBe(generation);
    expect(Number(grant.balance)).toBe(FIXTURE_BALANCE);
    const expiresAt = new Date(grant.expires_at).getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(before + DAY_MS - 1_000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + DAY_MS + 1_000);
    expect(new Date(res.body.expiresAt).getTime()).toBe(expiresAt);

    expect(await fanSeesGatedWork()).toBe(true);
  });

  it("stops unlocking once the creator's token is revoked", async () => {
    expect((await unlock()).body.granted).toBe(true);
    expect(await fanSeesGatedWork()).toBe(true);

    const { error } = await creatorClient
      .from("profiles")
      .update({ token_mint_address: null, token_ticker: null })
      .eq("user_id", creatorId);
    if (error) throw error;

    expect(await fanSeesGatedWork()).toBe(false);
  });

  // Revokes the creator's token, then has an admin approve the same mint again.
  const reissueToken = async () => {
    const { error } = await creatorClient
      .from("profiles")
      .update({ token_mint_address: null, token_ticker: null })
      .eq("user_id", creatorId);
    if (error) throw error;
    const { error: resubmitErr } = await creatorClient
      .from("profiles")
      .update({ token_mint_address: mint, token_ticker: "TKN" })
      .eq("user_id", creatorId);
    if (resubmitErr) throw resubmitErr;
    await approvePendingToken();
  };

  const grantArgs = (generation: number) => ({
    _user_id: fanId,
    _creator_id: creatorId,
    _wallet_address: fanWallet.address,
    _mint_address: mint,
    _token_generation: generation,
    _balance: 1,
    _expires_at: new Date(Date.now() + DAY_MS).toISOString(),
  });

  it("does not bring access back when the same mint is approved again", async () => {
    expect((await unlock()).body.granted).toBe(true);

    await reissueToken();

    expect(await fanSeesGatedWork()).toBe(false);
    expect((await unlock()).body.granted).toBe(true);
    expect(await fanSeesGatedWork()).toBe(true);
  });

  it("doesn't replace a newer grant with a snapshot taken before the token changed", async () => {
    let newerGeneration = 0;
    // While this request waits on Solana, the token is reissued and a grant
    // for the new generation is saved.
    duringRpc = async () => {
      await reissueToken();
      newerGeneration = (await liveToken()).token_generation;
      const { data, error } = await admin.rpc("record_token_grant", grantArgs(newerGeneration));
      if (error) throw error;
      expect(data).toBe(true);
    };

    const res = await unlock();

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("grant_outdated");
    const { data: grant, error } = await admin
      .from("creator_token_grants")
      .select("token_generation")
      .eq("user_id", fanId)
      .eq("creator_id", creatorId)
      .single();
    if (error) throw error;
    expect(grant.token_generation).toBe(newerGeneration);
    expect(await fanSeesGatedWork()).toBe(true);
  });

  it("only the server can save a grant directly", async () => {
    const { token_generation: generation } = await liveToken();

    const { error } = await fanClient.rpc("record_token_grant", grantArgs(generation));

    expect(error).not.toBeNull();
    expect(await fanSeesGatedWork()).toBe(false);
  });
});
