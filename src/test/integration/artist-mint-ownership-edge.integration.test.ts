// @vitest-environment node

import { randomBytes, randomUUID } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, type Plugin } from "esbuild";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ed25519 } from "@noble/curves/ed25519";
import bs58 from "bs58";
import { Pool } from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createVerifiedCreatorWalletFixture, type VerifiedCreatorWalletFixture } from "./helpers/creator-token-proof-fixture";

const API_URL = process.env.SUPABASE_TEST_URL ?? "";
const ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? "";
const DATABASE_URL = process.env.SUPABASE_TEST_DB_URL ?? "";
const ENABLED = process.env.RUN_ARTIST_MINT_OWNERSHIP_EDGE_INTEGRATION === "1" &&
  Boolean(ANON_KEY && SERVICE_KEY) && isLoopback(API_URL, ["http:"]) &&
  isLoopback(DATABASE_URL, ["postgres:", "postgresql:"]);
const describeLocalIntegration = ENABLED ? describe : describe.skip;

interface AccountContext {
  userId: string;
  email: string;
  client: SupabaseClient;
  accessToken: string;
}

interface EdgeResponse {
  challengeId?: string;
  message?: string;
  creatorWallet?: string;
  creatorTokenId?: string;
  mintAddress?: string;
  ticker?: string;
  code?: string;
  error?: string;
  approved?: boolean;
}

type EdgeHandler = (request: Request) => Promise<Response>;

function isLoopback(value: string, protocols: string[]): boolean {
  try {
    const endpoint = new URL(value);
    return protocols.includes(endpoint.protocol) &&
      ["localhost", "127.0.0.1", "::1"].includes(endpoint.hostname.replace(/^\[|\]$/g, "").toLowerCase());
  } catch {
    return false;
  }
}

async function readHandlerSource(functionPath: string): Promise<string> {
  const source = await readFile(functionPath, "utf8");
  const handlerSource = source.replace(
    "Deno.serve(async (req) => {",
    "export async function handle(req: Request) {",
  ).replace(/Deno\.env\.get\("([A-Z0-9_]+)"\)/g, "process.env[\"$1\"]");
  const finalServe = handlerSource.lastIndexOf("\n});");
  if (finalServe < 0) throw new Error("Could not expose the production Edge Function request handler for the test harness.");
  return `${handlerSource.slice(0, finalServe)}\n}`;
}

function resolveTestDependency(path: string) {
  if (path.includes("/@supabase/supabase-js@")) return { path: "@supabase/supabase-js", external: true };
  if (path.includes("/zod@")) return { path: "zod", external: true };
  if (path.includes("/bs58@")) return { path: "bs58", external: true };
  if (path.includes("/tweetnacl@")) return { path: "task160-tweetnacl", namespace: "task160-test" };
  if (path.includes("/@noble/curves@") && path.endsWith("/ed25519")) {
    return { path: "@noble/curves/ed25519", external: true };
  }
  return { errors: [{ text: `No local test dependency mapping for ${path}` }] };
}

function createRemoteDependencyPlugin(): Plugin {
  return {
    name: "map-deno-remote-dependencies-to-local-test-dependencies",
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /^https:\/\/esm\.sh\// }, ({ path }) => resolveTestDependency(path));
      pluginBuild.onLoad({ filter: /^task160-tweetnacl$/, namespace: "task160-test" }, () => ({
        contents: `
          import { ed25519 } from "@noble/curves/ed25519";
          export default {
            sign: {
              signatureLength: 64,
              publicKeyLength: 32,
              detached: {
                verify: (message, signature, publicKey) => ed25519.verify(signature, message, publicKey),
              },
            },
          };
        `,
        loader: "js",
      }));
    },
  };
}

async function loadActualEdgeHandler(): Promise<{ handle: EdgeHandler; cleanup: () => Promise<void> }> {
  const functionPath = resolve(process.cwd(), "supabase/functions/verify-artist-mint-ownership/index.ts");
  const source = await readHandlerSource(functionPath);

  const outputPath = join(dirname(fileURLToPath(import.meta.url)), `.verify-artist-mint-${randomUUID()}.mjs`);
  await build({
    stdin: {
      contents: source,
      resolveDir: dirname(functionPath),
      sourcefile: functionPath,
      loader: "ts",
    },
    outfile: outputPath,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    external: ["@supabase/supabase-js", "zod", "bs58", "@noble/curves/ed25519"],
    plugins: [createRemoteDependencyPlugin()],
  });

  try {
    const loaded = await import(pathToFileURL(outputPath).href) as { handle?: EdgeHandler };
    if (typeof loaded.handle !== "function") throw new Error("The production Edge Function handler was not exported by the test harness.");
    return { handle: loaded.handle, cleanup: () => rm(outputPath, { force: true }) };
  } catch (error) {
    await rm(outputPath, { force: true });
    throw error;
  }
}

function createHeliusResponse(body: { address?: string }, creators: Map<string, string[]>): Response {
  const address = body.address ?? "";
  const queued = creators.get(address) ?? [];
  const creatorWallet = queued.shift();
  if (!creatorWallet) throw new Error(`No deterministic Helius fixture was queued for mint ${address || "(missing)"}`);
  creators.set(address, queued);

  return new Response(JSON.stringify({
    data: [{
      parserStatus: "OK",
      parsed: {
        transactionStatus: "OK",
        instructions: [{
          programId: "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",
          instructionName: "create",
          decoded: {
            accounts: [
              { name: "mint", pubkey: body.address },
              { name: "creator", pubkey: creatorWallet },
            ],
          },
        }],
      },
    }],
    scan: { stoppedOn: "windowEnd" },
  }), { status: 200, headers: { "Content-Type": "application/json" } });
}

function createHeliusFetchMock(originalFetch: typeof fetch, creators: Map<string, string[]>): typeof fetch {
  return async (input, init) => {
    const requestUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!requestUrl.startsWith("https://mainnet.helius-rpc.com/v1/parsed-events/scan")) {
      return originalFetch(input, init);
    }
    const body = JSON.parse(String(init?.body ?? "{}")) as { address?: string };
    return createHeliusResponse(body, creators);
  };
}

async function cleanupChallenges(admin: SupabaseClient, challengeIds: string[]): Promise<void> {
  if (!challengeIds.length) return;
  const { error } = await admin.from("artist_mint_verification_challenges").delete().in("id", challengeIds);
  if (error) throw new Error(`Failed to clean Edge Function challenges: ${error.message}`);
}

async function cleanupProofFixtures(fixtures: VerifiedCreatorWalletFixture[]): Promise<void> {
  for (const fixture of fixtures) await fixture.cleanup();
}

async function cleanupAccounts(admin: SupabaseClient, accounts: AccountContext[]): Promise<void> {
  for (const account of accounts) {
    const { error } = await admin.from("creator_tokens").delete().eq("user_id", account.userId);
    if (error) throw new Error(`Failed to clean creator tokens: ${error.message}`);
    await account.client.auth.signOut();
    const { error: deleteError } = await admin.auth.admin.deleteUser(account.userId);
    if (deleteError) throw new Error(`Failed to delete integration user: ${deleteError.message}`);
  }
}

describe("Task160 Increment B local target safety", () => {
  it("accepts only loopback Supabase API and database targets", () => {
    expect(isLoopback("http://127.0.0.1:54321", ["http:"])).toBe(true);
    expect(isLoopback("https://example.com", ["http:", "https:"])).toBe(false);
    expect(isLoopback("postgresql://postgres:postgres@127.0.0.1:54322/postgres", ["postgres:", "postgresql:"])).toBe(true);
    expect(isLoopback("postgresql://user:pass@db.example.com/postgres", ["postgres:", "postgresql:"])).toBe(false);
  });
});

describeLocalIntegration("Task160 Increment B creator mint verification regressions", () => {
  let admin: SupabaseClient;
  let pgPool: InstanceType<typeof Pool>;
  let edgeHandler: EdgeHandler;
  let disposeEdgeHandler: (() => Promise<void>) | undefined;
  let originalFetch: typeof fetch;
  let originalEnv: Record<string, string | undefined>;
  let accounts: AccountContext[] = [];
  let proofFixtures: VerifiedCreatorWalletFixture[] = [];
  let edgeChallengeIds: string[] = [];
  const heliusCreators = new Map<string, string[]>();

  beforeAll(async () => {
    originalEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      HELIUS_API_KEY: process.env.HELIUS_API_KEY,
    };
    process.env.SUPABASE_URL = API_URL;
    process.env.SUPABASE_ANON_KEY = ANON_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
    process.env.HELIUS_API_KEY = "task160-deterministic-test-key";

    admin = createClient(API_URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    pgPool = new Pool({ connectionString: DATABASE_URL });
    const bundle = await loadActualEdgeHandler();
    edgeHandler = bundle.handle;
    disposeEdgeHandler = bundle.cleanup;

    originalFetch = globalThis.fetch;
    globalThis.fetch = createHeliusFetchMock(originalFetch, heliusCreators);
  }, 60_000);

  beforeEach(() => {
    accounts = [];
    proofFixtures = [];
    edgeChallengeIds = [];
    heliusCreators.clear();
  });

  afterEach(async () => {
    await cleanupChallenges(admin, edgeChallengeIds);
    await cleanupProofFixtures(proofFixtures);
    await cleanupAccounts(admin, accounts);
  });

  afterAll(async () => {
    if (globalThis.fetch !== originalFetch && originalFetch) globalThis.fetch = originalFetch;
    if (disposeEdgeHandler) await disposeEdgeHandler();
    if (pgPool) await pgPool.end();
    for (const [key, value] of Object.entries(originalEnv ?? {})) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const createAccount = async (): Promise<AccountContext> => {
    const email = `task160-increment-b-${randomUUID()}@integration.test`;
    const password = `Tt!${randomUUID()}`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw new Error(`Could not create test account: ${error?.message ?? "no user"}`);

    const client = createClient(API_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: login, error: loginError } = await client.auth.signInWithPassword({ email, password });
    if (loginError || !login.session) throw new Error(`Could not sign in test account: ${loginError?.message ?? "no session"}`);

    const account = { userId: data.user.id, email, client, accessToken: login.session.access_token };
    accounts.push(account);
    return account;
  };

  const addProofFixture = async (account: AccountContext): Promise<VerifiedCreatorWalletFixture> => {
    const fixture = await createVerifiedCreatorWalletFixture({
      serviceClient: admin,
      pgPool,
      userId: account.userId,
    });
    proofFixtures.push(fixture);
    return fixture;
  };

  const submitPendingToken = async (account: AccountContext, mint: string, suffix: string): Promise<string> => {
    const ticker = `T${suffix.replace(/[^A-Z0-9]/gi, "").slice(-8).toUpperCase()}`;
    const { data, error } = await account.client.rpc("submit_creator_token", {
      p_mint_address: mint,
      p_ticker: ticker,
      p_name: `Increment B ${suffix}`,
    });
    if (error || !data?.id) throw new Error(`Could not submit test creator token: ${error?.message ?? "no token id"}`);
    return data.id as string;
  };

  const queueHeliusCreator = (mint: string, wallet: string): void => {
    const entries = heliusCreators.get(mint) ?? [];
    entries.push(wallet);
    heliusCreators.set(mint, entries);
  };

  const callEdge = async (
    account: AccountContext,
    body: Record<string, unknown>,
  ): Promise<{ response: Response; payload: EdgeResponse }> => {
    const response = await edgeHandler(new Request("http://127.0.0.1/functions/v1/verify-artist-mint-ownership", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${account.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }));
    return { response, payload: await response.json() as EdgeResponse };
  };

  const requestEdgeChallenge = async (
    account: AccountContext,
    mint: string,
    wallet: string,
  ): Promise<EdgeResponse> => {
    queueHeliusCreator(mint, wallet);
    const { response, payload } = await callEdge(account, {
      action: "challenge",
      mintAddress: mint,
      signerWallet: wallet,
    });
    expect(response.status, JSON.stringify(payload)).toBe(200);
    expect(payload.challengeId).toBeTruthy();
    edgeChallengeIds.push(payload.challengeId!);
    return payload;
  };

  const randomMint = (): string => bs58.encode(ed25519.getPublicKey(randomBytes(32)));

  it("issues a challenge through the actual Edge Function service client and approves a signed snapshot", async () => {
    const account = await createAccount();
    const proof = await addProofFixture(account);
    const mint = randomMint();
    const tokenId = await submitPendingToken(account, mint, "edge-proof");

    const challengePayload = await requestEdgeChallenge(account, mint, proof.walletAddress);
    expect(challengePayload.creatorTokenId).toBe(tokenId);
    expect(challengePayload.mintAddress).toBe(mint);
    expect(challengePayload.creatorWallet).toBe(proof.walletAddress);

    const { data: challenge, error: challengeError } = await admin
      .from("artist_mint_verification_challenges")
      .select("id,user_id,creator_token_id,mint_address,token_ticker,token_name,token_updated_at,creator_wallet,message,consumed_at")
      .eq("id", challengePayload.challengeId!)
      .single();
    expect(challengeError).toBeNull();
    expect(challenge).toMatchObject({
      id: challengePayload.challengeId,
      user_id: account.userId,
      creator_token_id: tokenId,
      mint_address: mint,
      token_ticker: challengePayload.ticker,
      creator_wallet: proof.walletAddress,
      consumed_at: null,
    });
    expect(challenge.message).toContain(`Creator token: ${tokenId}`);
    expect(challenge.message).toContain(`Rhozeland user: ${account.userId}`);

    const { data: pendingBefore, error: pendingBeforeError } = await admin
      .from("creator_tokens")
      .select("status,verification_challenge_id,wallet_verified_at")
      .eq("id", tokenId)
      .single();
    expect(pendingBeforeError).toBeNull();
    expect(pendingBefore).toMatchObject({ status: "pending", verification_challenge_id: null, wallet_verified_at: null });

    const { response: verifyResponse, payload: verifyPayload } = await callEdge(account, {
      action: "verify",
      challengeId: challengePayload.challengeId,
      signature: proof.signMessage(challengePayload.message!),
    });
    expect(verifyResponse.status, JSON.stringify(verifyPayload)).toBe(200);
    expect(verifyPayload).toMatchObject({
      verified: true,
      approved: true,
      creatorTokenId: tokenId,
      mintAddress: mint,
      creatorWallet: proof.walletAddress,
    });

    const [{ data: approved, error: approvedError }, { data: consumed, error: consumedError }, { data: profile, error: profileError }] = await Promise.all([
      admin.from("creator_tokens").select("status,verification_challenge_id,verified_creator_wallet,wallet_verified_at,is_primary")
        .eq("id", tokenId).single(),
      admin.from("artist_mint_verification_challenges").select("consumed_at,signature_verified_at")
        .eq("id", challengePayload.challengeId!).single(),
      admin.from("profiles").select("token_mint_address,token_ticker,token_submission_status")
        .eq("user_id", account.userId).single(),
    ]);
    expect(approvedError).toBeNull();
    expect(consumedError).toBeNull();
    expect(profileError).toBeNull();
    expect(approved).toMatchObject({
      status: "approved",
      verification_challenge_id: challengePayload.challengeId,
      verified_creator_wallet: proof.walletAddress,
      is_primary: true,
    });
    expect(approved.wallet_verified_at).toBeTruthy();
    expect(consumed.consumed_at).toBeTruthy();
    expect(consumed.signature_verified_at).toBeTruthy();
    expect(profile).toMatchObject({
      token_mint_address: mint,
      token_ticker: challengePayload.ticker,
      token_submission_status: "none",
    });

    queueHeliusCreator(mint, proof.walletAddress);
    const { response: retryResponse, payload: retryPayload } = await callEdge(account, {
      action: "challenge",
      mintAddress: mint,
      signerWallet: proof.walletAddress,
    });
    expect(retryResponse.status, JSON.stringify(retryPayload)).toBe(200);
    expect(retryPayload).toMatchObject({
      verified: true,
      approved: true,
      idempotent: true,
      creatorTokenId: tokenId,
      mintAddress: mint,
      creatorWallet: proof.walletAddress,
    });

    const { data: retryRows, error: retryRowsError } = await admin
      .from("creator_tokens")
      .select("id,status")
      .eq("user_id", account.userId)
      .eq("mint_address", mint);
    expect(retryRowsError).toBeNull();
    expect(retryRows).toEqual([{ id: tokenId, status: "approved" }]);
  }, 30_000);

  it("allows at most one concurrent valid proof-backed approval claim for a mint", async () => {
    const mint = randomMint();
    const first = await createAccount();
    const second = await createAccount();
    const firstToken = await submitPendingToken(first, mint, "parallel-a");
    const secondToken = await submitPendingToken(second, mint, "parallel-b");
    const [firstProof, secondProof] = await Promise.all([addProofFixture(first), addProofFixture(second)]);

    const outcomes = await Promise.all([
      firstProof.attemptApproval(firstToken),
      secondProof.attemptApproval(secondToken),
    ]);
    const winners = outcomes.filter(({ result }) => result.ok);
    const losers = outcomes.filter(({ result }) => !result.ok);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(losers[0].result).toMatchObject({ code: "approval_failed" });
    if (!losers[0].result.ok) expect(losers[0].result.error).toMatch(/mint_already_claimed/i);

    const { data: rows, error: rowsError } = await admin
      .from("creator_tokens")
      .select("id,user_id,status,verification_challenge_id,wallet_verified_at")
      .eq("mint_address", mint);
    expect(rowsError).toBeNull();
    expect(rows).toHaveLength(2);
    expect(rows?.filter((row) => row.status === "approved")).toHaveLength(1);
    expect(rows?.filter((row) => row.status === "pending")).toHaveLength(1);
    const winner = winners[0].result;
    if (winner.ok) {
      expect(rows?.find((row) => row.id === winner.approval.creator_token_id)).toMatchObject({
        status: "approved",
        wallet_verified_at: expect.any(String),
      });
    }
    const challengeIds = outcomes.map(({ challengeId }) => challengeId);
    const { data: challenges, error: challengesError } = await admin
      .from("artist_mint_verification_challenges")
      .select("id,consumed_at,signature_verified_at")
      .in("id", challengeIds);
    expect(challengesError).toBeNull();
    expect(challenges).toHaveLength(2);
    expect(challenges?.filter((row) => row.consumed_at !== null)).toHaveLength(1);
    expect(challenges?.filter((row) => row.signature_verified_at !== null)).toHaveLength(1);
  }, 30_000);

  it("returns a stable mint conflict and leaves the losing signed submission pending", async () => {
    const mint = randomMint();
    const winnerAccount = await createAccount();
    const losingAccount = await createAccount();
    const winnerToken = await submitPendingToken(winnerAccount, mint, "claim-winner");
    const losingToken = await submitPendingToken(losingAccount, mint, "claim-loser");
    const [winnerProof, losingProof] = await Promise.all([
      addProofFixture(winnerAccount),
      addProofFixture(losingAccount),
    ]);

    // The deterministic Helius fixture queues the creator reported for each request;
    // each account still signs the exact wallet-bound challenge returned by the handler.
    const winnerChallenge = await requestEdgeChallenge(winnerAccount, mint, winnerProof.walletAddress);
    const losingChallenge = await requestEdgeChallenge(losingAccount, mint, losingProof.walletAddress);
    const winnerResult = await callEdge(winnerAccount, {
      action: "verify",
      challengeId: winnerChallenge.challengeId,
      signature: winnerProof.signMessage(winnerChallenge.message!),
    });
    expect(winnerResult.response.status, JSON.stringify(winnerResult.payload)).toBe(200);

    const losingResult = await callEdge(losingAccount, {
      action: "verify",
      challengeId: losingChallenge.challengeId,
      signature: losingProof.signMessage(losingChallenge.message!),
    });
    expect(losingResult.response.status).toBe(409);
    expect(losingResult.payload).toMatchObject({
      verified: true,
      approved: false,
      code: "mint_already_claimed",
    });

    const [{ data: winnerRow, error: winnerError }, { data: losingRow, error: losingError }, { data: losingChallengeRow, error: challengeError }] = await Promise.all([
      admin.from("creator_tokens").select("status,verification_challenge_id,wallet_verified_at")
        .eq("id", winnerToken).single(),
      admin.from("creator_tokens").select("status,verification_challenge_id,wallet_verified_at")
        .eq("id", losingToken).single(),
      admin.from("artist_mint_verification_challenges").select("consumed_at,signature_verified_at")
        .eq("id", losingChallenge.challengeId!).single(),
    ]);
    expect(winnerError).toBeNull();
    expect(losingError).toBeNull();
    expect(challengeError).toBeNull();
    expect(winnerRow.status).toBe("approved");
    expect(winnerRow.verification_challenge_id).toBe(winnerChallenge.challengeId);
    expect(winnerRow.wallet_verified_at).toBeTruthy();
    expect(losingRow).toEqual({ status: "pending", verification_challenge_id: null, wallet_verified_at: null });
    expect(losingChallengeRow).toEqual({ consumed_at: null, signature_verified_at: null });
  }, 30_000);
});
