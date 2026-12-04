import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import {
  createVerifiedCreatorWalletFixture,
  type VerifiedCreatorWalletFixture,
} from './helpers/creator-token-proof-fixture';

// US169 / Task #188 Increment 2A - end-to-end composition tests for the three
// canonical creator-token RPCs (submit_creator_token, review_creator_token,
// set_primary_creator_token).
//
// Env-gated integration test for the dedicated Supabase test database.
// Uses REAL RPCs with authenticated creator JWTs (signInWithPassword) for
// submit/set_primary and an admin JWT for review. Service role is used ONLY
// for setup (user creation), seeding, and verification reads - never to
// bridge P1->P2 state.

const SUPABASE_TEST_URL =
  process.env.SUPABASE_TEST_URL ||
  'https://YOUR-TEST-PROJECT.supabase.co';

const SUPABASE_TEST_ANON_KEY =
  process.env.SUPABASE_TEST_ANON_KEY ||
  'YOUR_TEST_PROJECT_PUBLISHABLE_KEY';

const SUPABASE_TEST_SERVICE_ROLE_KEY =
  process.env.SUPABASE_TEST_SERVICE_ROLE_KEY || '';

const SUPABASE_TEST_DB_URL =
  process.env.SUPABASE_TEST_DB_URL || '';

const ENABLED = Boolean(
  process.env.RUN_CREATOR_TOKEN_2A_E2E_INTEGRATION === '1' &&
  SUPABASE_TEST_URL &&
  SUPABASE_TEST_ANON_KEY &&
  SUPABASE_TEST_SERVICE_ROLE_KEY &&
  SUPABASE_TEST_DB_URL
);

const describeIntegration = ENABLED ? describe : describe.skip;

describeIntegration('Creator token Increment 2A E2E composition', () => {
  let serviceSupabase: ReturnType<typeof createClient>;
  let pgPool: InstanceType<typeof Pool>;
  let admin: { id: string };
  let creator1: { id: string };
  let adminClient: ReturnType<typeof createClient>;
  let creatorWalletProof: VerifiedCreatorWalletFixture;

  const password = 'password123';
  // Base58-safe tag (no 0, O, I, l) so every generated mint passes the RPC's regex.
  const base58Chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const tag = 'qa169e2e' + Array.from({ length: 12 }, () =>
    base58Chars[Math.floor(Math.random() * base58Chars.length)]
  ).join('');

  // Base58-safe mint generator (no 0, O, I, l), 43 chars total, unique tag
  // embedded using only base58 chars. submit_creator_token validates mints
  // against ^[1-9A-HJ-NP-Za-km-z]{32,64}$ and rejects mints ending 'RHOZE'.
  const generateMint = (label: string): string => {
    const base = `1${tag}${label}`;
    const targetLength = 43;
    const paddingLength = Math.max(0, targetLength - base.length);
    const padding = base58Chars.repeat(4).slice(0, paddingLength);
    const mint = `${base}${padding}`.slice(0, 64);
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,64}$/.test(mint)) {
      throw new Error(`test bug: generated mint is not base58-safe: ${mint}`);
    }
    if (mint.endsWith('RHOZE')) {
      throw new Error(`test bug: generated mint ends with RHOZE: ${mint}`);
    }
    return mint;
  };

  const clientAs = async (email: string) => {
    const client = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, {
      db: { schema: 'public' },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return client;
  };

  const waitForRpcInSchemaCache = async (
    probes: Array<{ funcName: string; args: Record<string, any> }>,
    maxAttempts = 50,
    delayMs = 100,
  ): Promise<void> => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      await pgPool.query(`NOTIFY pgrst, 'reload schema';`);
      let allVisible = true;
      for (const probe of probes) {
        const { error } = await serviceSupabase.rpc(probe.funcName, probe.args);
        const notInSchemaCache =
          error !== null &&
          ('code' in error
            ? error.code === 'PGRST202' || String(error.message ?? '').includes('Could not find the function')
            : true);
        if (notInSchemaCache) {
          allVisible = false;
          break;
        }
      }
      if (allVisible) return;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    throw new Error(`PostgREST schema cache did not pick up ${probes.map((p) => p.funcName).join(', ')} within 5s`);
  };

  beforeAll(async () => {
    serviceSupabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY);
    pgPool = new Pool({ connectionString: SUPABASE_TEST_DB_URL });

    const mkUser = async (label: string, isAdmin = false) => {
      const { data, error } = await serviceSupabase.auth.admin.createUser({
        email: `${tag}_${label}@example.com`,
        password,
        email_confirm: true,
      });
      if (error) throw error;
      if (!data?.user) throw new Error(`createUser returned no user for ${label}`);
      const user = data.user;
      if (isAdmin) {
        await pgPool.query(
          `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin') ON CONFLICT DO NOTHING`,
          [user.id],
        );
      }
      return user;
    };

    admin = await mkUser('admin', true);
    creator1 = await mkUser('a');
    creatorWalletProof = await createVerifiedCreatorWalletFixture({
      serviceClient: serviceSupabase,
      pgPool,
      userId: creator1.id,
    });

    // Profile rows are auto-created by the handle_new_user trigger; make usernames compliant.
    const { error: profileError } = await serviceSupabase
      .from('profiles')
      .update({ username: `qa169e2e_a${tag.slice(-8)}` })
      .eq('user_id', creator1.id);
    if (profileError) throw profileError;

    adminClient = await clientAs(`${tag}_admin@example.com`);

    // Wait for PostgREST to see all three RPCs before running tests.
    await waitForRpcInSchemaCache([
      { funcName: 'submit_creator_token', args: { p_mint_address: 'probe', p_ticker: 'PROBE' } },
      { funcName: 'review_creator_token', args: { _token_id: '00000000-0000-0000-0000-000000000000', _decision: 'approved' } },
      { funcName: 'set_primary_creator_token', args: { p_token_id: '00000000-0000-0000-0000-000000000000' } },
    ]);
  }, 60000);

  const resetProfile = async (userId: string) => {
    await pgPool.query(
      `
      UPDATE public.profiles
      SET token_mint_address = NULL,
          token_ticker = NULL,
          token_mint_address_pending = NULL,
          token_ticker_pending = NULL,
          token_submission_status = 'none',
          token_submitted_at = NULL,
          token_reviewed_at = NULL,
          token_review_note = NULL
      WHERE user_id = $1
      `,
      [userId],
    );
  };

  afterAll(async () => {
    const errors: string[] = [];
    try {
      try {
        await creatorWalletProof?.cleanup();
      } catch (e: any) {
        errors.push(`wallet proof cleanup failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (creator1?.id) await serviceSupabase.from('creator_tokens').delete().eq('user_id', creator1.id);
      } catch (e: any) {
        errors.push(`creator1 tokens cleanup failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (creator1?.id) await resetProfile(creator1.id);
      } catch (e: any) {
        errors.push(`profiles reset failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (creator1) await serviceSupabase.auth.admin.deleteUser(creator1.id);
      } catch (e: any) {
        errors.push(`deleteUser(creator1) failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (admin) await serviceSupabase.auth.admin.deleteUser(admin.id);
      } catch (e: any) {
        errors.push(`deleteUser(admin) failed: ${e?.message ?? String(e)}`);
      }
      if (errors.length > 0) {
        throw new Error(errors.join('; '));
      }
    } finally {
      await pgPool?.end();
    }
  });

  afterEach(async () => {
    await creatorWalletProof?.cleanupChallenges();
  });

  beforeEach(async () => {
    // Reset creator1's profile token state between tests (service-role write bypasses the guard).
    await resetProfile(creator1.id);
    // Clean up any existing tokens for creator1 so tests are order-independent.
    await pgPool.query(
      `DELETE FROM public.creator_tokens WHERE user_id = $1`,
      [creator1.id],
    );
  });

  const readProfile = async (userId: string) => {
    const { data, error } = await serviceSupabase.from('profiles').select(`
      user_id,
      token_mint_address,
      token_ticker,
      token_mint_address_pending,
      token_ticker_pending,
      token_submission_status,
      token_submitted_at,
      token_reviewed_at,
      token_review_note
    `).eq('user_id', userId).single();
    if (error) throw error;
    return data as Record<string, any>;
  };

  const fetchTokenRow = async (tokenId: string) => {
    const { data, error } = await serviceSupabase
      .from('creator_tokens')
      .select('id, user_id, mint_address, ticker, status, source, is_primary, updated_at')
      .eq('id', tokenId)
      .single();
    if (error) throw error;
    return data as Record<string, any>;
  };

  const listCreatorTokens = async (userId: string) => {
    const { data, error } = await serviceSupabase
      .from('creator_tokens')
      .select('id, mint_address, ticker, status, source, is_primary')
      .eq('user_id', userId);
    if (error) throw error;
    return data as Array<Record<string, any>>;
  };

  const expectNoDeadlock = (error: any) => {
    if (error instanceof Error) {
      expect(error.message).not.toContain('40P01');
      expect(error.message).not.toContain('deadlock');
    } else if (error) {
      expect(String(error.code ?? '')).not.toBe('40P01');
      expect(String(error.message ?? '')).not.toContain('deadlock');
    }
  };

  it('E2E-1: submit -> review -> auto-primary -> mirror (P1->P2 TOCTOU handoff)', async () => {
    const creatorClient = await clientAs(`${tag}_a@example.com`);

    // P1: creator submits via the real RPC.
    const mint = generateMint('E1');
    const ticker = 'E2E1TK';
    const { data: submitted, error: submitError } = await creatorClient.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: ticker,
      p_name: 'E2E One Token',
    });
    expect(submitError).toBeNull();
    expect(submitted).toMatchObject({ status: 'pending', source: 'submission', is_primary: false });

    // Service-role SELECT of that EXACT canonical row (read-only, no writes) for TOCTOU binding.
    const canonical = await fetchTokenRow((submitted as any).id);
    // No service-role write happened between submit and review: the read row equals the RPC return.
    expect(canonical.mint_address).toBe(mint);
    expect(canonical.ticker).toBe(ticker);
    expect(canonical.updated_at).toBe((submitted as any).updated_at);

    const { error: prooflessReviewError } = await adminClient.rpc('review_creator_token', {
      _token_id: canonical.id,
      _decision: 'approved',
      _expected_mint: canonical.mint_address,
      _expected_ticker: canonical.ticker,
      _expected_updated_at: canonical.updated_at,
    });
    expect(prooflessReviewError?.message).toContain('wallet_verification_required');
    expect((await fetchTokenRow(canonical.id)).status).toBe('pending');

    // Proof approval binds the exact canonical row snapshot and selects its first primary.
    const { approval: reviewed, challengeId } = await creatorWalletProof.approve(canonical.id);
    expect(reviewed).toMatchObject({
      creator_token_id: canonical.id,
      mint_address: canonical.mint_address,
      ticker: canonical.ticker,
      is_primary: true,
    });
    const approved = await fetchTokenRow(canonical.id);
    expect(approved).toMatchObject({ status: 'approved', source: 'submission', is_primary: true });
    const { data: verifiedRow, error: verifiedRowError } = await serviceSupabase
      .from('creator_tokens')
      .select('verification_challenge_id,verified_creator_wallet,wallet_verified_at')
      .eq('id', canonical.id)
      .single();
    expect(verifiedRowError).toBeNull();
    expect(verifiedRow?.verification_challenge_id).toBe(challengeId);
    expect(verifiedRow?.verified_creator_wallet).toBe(creatorWalletProof.walletAddress);
    expect(verifiedRow?.wallet_verified_at).toBeTruthy();

    // Profile mirror equals the submitted mint/ticker; pending fields cleared.
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(mint);
    expect(p.token_ticker).toBe(ticker);
    expect(p.token_mint_address_pending).toBeNull();
    expect(p.token_ticker_pending).toBeNull();
    expect(p.token_submission_status).toBe('none');
  });

  it('E2E-2: approve A -> approve B -> switch to B composes', async () => {
    const creatorClient = await clientAs(`${tag}_a@example.com`);

    // Wallet proof approves A as primary.
    const mintA = generateMint('E2A');
    const { data: subA, error: subAErr } = await creatorClient.rpc('submit_creator_token', {
      p_mint_address: mintA,
      p_ticker: 'E2E2AA',
      });
    expect(subAErr).toBeNull();
    const rowA = await fetchTokenRow((subA as any).id);
    const { approval: appA } = await creatorWalletProof.approve(rowA.id);
    expect(appA.is_primary).toBe(true);

    // Approve B (approved non-primary, since A holds the primary slot).
    const mintB = generateMint('E2B');
    const { data: subB, error: subBErr } = await creatorClient.rpc('submit_creator_token', {
      p_mint_address: mintB,
      p_ticker: 'E2E2BB',
    });
    expect(subBErr).toBeNull();
    const rowB = await fetchTokenRow((subB as any).id);
    const { approval: appB } = await creatorWalletProof.approve(rowB.id);
    expect(appB).toMatchObject({ creator_token_id: rowB.id, is_primary: false });

    // Keep an independent pending creator_tokens row and its legacy profile
    // shadow while switching primaries. The authenticated RPC must not reset
    // profile submission/review metadata as a side effect of mirroring.
    const pendingMint = generateMint('E2P');
    const { data: subPending, error: subPendingErr } = await creatorClient.rpc('submit_creator_token', {
      p_mint_address: pendingMint,
      p_ticker: 'E2E2PD',
    });
    expect(subPendingErr).toBeNull();
    const pendingSubmittedAt = '2026-01-02T03:04:05.000Z';
    const priorReviewedAt = '2025-12-31T23:59:59.000Z';
    const priorReviewNote = 'unrelated prior review context';
    const { error: shadowError } = await serviceSupabase
      .from('profiles')
      .update({
        token_mint_address_pending: pendingMint,
        token_ticker_pending: 'E2E2PD',
        token_submission_status: 'pending',
        token_submitted_at: pendingSubmittedAt,
        token_reviewed_at: priorReviewedAt,
        token_review_note: priorReviewNote,
      })
      .eq('user_id', creator1.id);
    expect(shadowError).toBeNull();

    // Creator switches primary to B via the real RPC.
    const { error: switchErr } = await creatorClient.rpc('set_primary_creator_token', {
      p_token_id: rowB.id,
    });
    expect(switchErr).toBeNull();

    // A non-primary, B primary, exactly one primary, mirror equals B.
    const tokens = await listCreatorTokens(creator1.id);
    const primaries = tokens.filter((t) => t.is_primary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0].id).toBe(rowB.id);
    const tokenA = tokens.find((t) => t.id === rowA.id);
    expect(tokenA?.is_primary).toBe(false);

    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(mintB);
    expect(p.token_ticker).toBe('E2E2BB');
    expect(p.token_mint_address_pending).toBe(pendingMint);
    expect(p.token_ticker_pending).toBe('E2E2PD');
    expect(p.token_submission_status).toBe('pending');
    expect(Date.parse(p.token_submitted_at)).toBe(Date.parse(pendingSubmittedAt));
    expect(Date.parse(p.token_reviewed_at)).toBe(Date.parse(priorReviewedAt));
    expect(p.token_review_note).toBe(priorReviewNote);
    const pendingRow = await fetchTokenRow((subPending as any).id);
    expect(pendingRow).toMatchObject({ status: 'pending', is_primary: false });
  });

  it('E2E-3: simulated source cannot be approved through the proof path', async () => {
    // Provenance invariant: seed a pending 'simulated' row via direct pgPool insert
    // (this is intentional - the submit RPC can never create simulated rows).
    const simMint = generateMint('E3S');
    const simSeed = await pgPool.query(
      `
      INSERT INTO public.creator_tokens (user_id, mint_address, ticker, status, source, is_primary)
      VALUES ($1, $2, 'E3SIM', 'pending', 'simulated', false)
      RETURNING id, updated_at
      `,
      [creator1.id, simMint],
    );
    const simId = simSeed.rows[0].id as string;

    try {
      const { result } = await creatorWalletProof.attemptApproval(simId);
      expect(result).toMatchObject({ ok: false, code: 'submission_changed' });
      expect((await fetchTokenRow(simId)).status).toBe('pending');

      // Mirror never published for simulated source.
      const p = await readProfile(creator1.id);
      expect(p.token_mint_address).toBeNull();
      expect(p.token_ticker).toBeNull();
    } finally {
      // Clean up the seeded simulated row and reset profile state.
      await pgPool.query(`DELETE FROM public.creator_tokens WHERE id = $1`, [simId]);
      await resetProfile(creator1.id);
    }
  });

  it('E2E-4: concurrent primary switches never deadlock and leave exactly one primary', async () => {
    // Seed pending rows, then establish each eligible approved fixture through Task156.
    const seedToken = async (label: string, ticker: string) => {
      const { data, error } = await serviceSupabase
        .from('creator_tokens')
        .insert({
          user_id: creator1.id,
          mint_address: generateMint(label),
          ticker,
          status: 'pending',
          source: 'submission',
          is_primary: false,
        })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    };
    const tokenAId = await seedToken('E4A', 'E4AAA');
    const tokenBId = await seedToken('E4B', 'E4BBB');
    const tokenCId = await seedToken('E4C', 'E4CCC');
    expect((await creatorWalletProof.approve(tokenAId)).approval.is_primary).toBe(true);
    expect((await creatorWalletProof.approve(tokenBId)).approval.is_primary).toBe(false);
    expect((await creatorWalletProof.approve(tokenCId)).approval.is_primary).toBe(false);

    // Two authenticated sessions of the SAME creator fire set_primary concurrently.
    const session1 = await clientAs(`${tag}_a@example.com`);
    const session2 = await clientAs(`${tag}_a@example.com`);
    const results = await Promise.allSettled([
      session1.rpc('set_primary_creator_token', { p_token_id: tokenBId }),
      session2.rpc('set_primary_creator_token', { p_token_id: tokenCId }),
    ]);

    // No deadlock (40P01) and no raw unique-constraint error leaked to the client.
    // With harmonized locks both calls should succeed, but if one failed its error
    // must be a clean domain message rather than a crash.
    for (const result of results) {
      expect(result.status).toBe('fulfilled');
      const value = (result as PromiseFulfilledResult<any>).value;
      expectNoDeadlock(value.error);
      if (value.error) {
        expect(['42501', '22023', '23505', 'PGRST116']).toContain(String(value.error.code ?? ''));
      }
    }

    // Final state: exactly one primary; profile mirror equals the final primary.
    const tokens = await listCreatorTokens(creator1.id);
    const primaries = tokens.filter((t) => t.is_primary);
    expect(primaries).toHaveLength(1);
    const finalPrimary = primaries[0];
    expect([tokenBId, tokenCId]).toContain(finalPrimary.id);
    expect(tokens.find((t) => t.id === tokenAId)?.is_primary).toBe(false);

    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(finalPrimary.mint_address);
    expect(p.token_ticker).toBe(finalPrimary.ticker);
  });

  it('E2E-5: concurrent submit/resubmit + proof approval is deadlock-free and internally consistent', async () => {
    const creatorClient = await clientAs(`${tag}_a@example.com`);

    // Seed one pending row via the REAL submit RPC, then pre-read its canonical
    // values for the review's TOCTOU binding.
    const mint1 = generateMint('E5A');
    const { data: submitted, error: submitError } = await creatorClient.rpc('submit_creator_token', {
      p_mint_address: mint1,
      p_ticker: 'E5E5AA',
    });
    expect(submitError).toBeNull();
    const pendingRow = await fetchTokenRow((submitted as any).id);
    expect(pendingRow.status).toBe('pending');

    // Issue proof against the exact row snapshot, then race its verification with
    // the creator's different-mint resubmission.
    const mint2 = generateMint('E5B');
    const approvalAttempt = await creatorWalletProof.prepareApproval(pendingRow.id);
    const [submitResult, reviewResult] = await Promise.allSettled([
      clientAs(`${tag}_a@example.com`).then((c) =>
        c.rpc('submit_creator_token', { p_mint_address: mint2, p_ticker: 'E5E5BB' }),
      ),
      approvalAttempt.verify(),
    ]);

    expect(submitResult.status).toBe('fulfilled');
    expect(reviewResult.status).toBe('fulfilled');
    const submitValue = (submitResult as PromiseFulfilledResult<any>).value;
    const reviewValue = (reviewResult as PromiseFulfilledResult<any>).value;
    expectNoDeadlock(submitValue.error);
    expectNoDeadlock(reviewValue.ok ? null : reviewValue.error);

    // If resubmission wins, the old proof is stale; if proof approval wins,
    // the resubmission creates the next pending claim. Both serializations are safe.
    if (reviewValue.ok) {
      expect(reviewValue.approval.creator_token_id).toBe(pendingRow.id);
    } else {
      expect(reviewValue.code).toBe('submission_changed');
    }
    expect(submitValue.error).toBeNull();

    // Final creator_tokens state is internally consistent.
    const tokens = await listCreatorTokens(creator1.id);
    const pending = tokens.filter((t) => t.status === 'pending');
    expect(pending.length).toBeLessThanOrEqual(1);
    const primaries = tokens.filter((t) => t.is_primary);
    expect(primaries.length).toBeLessThanOrEqual(1);

    // Mirror is consistent with the final primary if any.
    const p = await readProfile(creator1.id);
    if (primaries.length === 1) {
      expect(p.token_mint_address).toBe(primaries[0].mint_address);
      expect(p.token_ticker).toBe(primaries[0].ticker);
    } else {
      expect(p.token_mint_address).toBeNull();
      expect(p.token_ticker).toBeNull();
    }
  });

  it('E2E-6: concurrent proof approval + primary switch converge to R2 in both interleavings', async () => {
    // Seed R1/R2 as pending, then approve them with valid wallet proof. R3 stays pending.
    const seedToken = async (label: string, ticker: string, status: string) => {
      const { data, error } = await serviceSupabase
        .from('creator_tokens')
        .insert({
          user_id: creator1.id,
          mint_address: generateMint(label),
          ticker,
          status,
          source: 'submission',
          is_primary: false,
        })
        .select('id, mint_address, ticker, updated_at')
        .single();
      if (error) throw error;
      return data as Record<string, any>;
    };
    const r1 = await seedToken('E6R1', 'E6RAAA', 'pending');
    const r2 = await seedToken('E6R2', 'E6RBBB', 'pending');
    const r3 = await seedToken('E6R3', 'E6RCCC', 'pending');
    expect((await creatorWalletProof.approve(r1.id)).approval.is_primary).toBe(true);
    expect((await creatorWalletProof.approve(r2.id)).approval.is_primary).toBe(false);
    const approvalAttempt = await creatorWalletProof.prepareApproval(r3.id);

    // Concurrently: proof verifies R3 while the creator switches primary to R2.
    const creatorClient = await clientAs(`${tag}_a@example.com`);
    const [reviewResult, switchResult] = await Promise.allSettled([
      approvalAttempt.verify(),
      creatorClient.rpc('set_primary_creator_token', { p_token_id: r2.id }),
    ]);

    expect(reviewResult.status).toBe('fulfilled');
    expect(switchResult.status).toBe('fulfilled');
    const proofResult = (reviewResult as PromiseFulfilledResult<any>).value;
    expectNoDeadlock(proofResult.ok ? null : proofResult.error);
    expectNoDeadlock((switchResult as PromiseFulfilledResult<any>).value.error);
    expect(proofResult.ok).toBe(true);
    expect((switchResult as PromiseFulfilledResult<any>).value.error).toBeNull();

    // WHY BOTH SERIALIZATIONS CONVERGE TO R2:
    // R3's auto-promotion only fires when no other approved primary exists at
    // R3's approval moment. R1 is primary in either interleaving when the
    // review runs (if set_primary(R2) ran first, R2 is the new primary; if the
    // review ran first, R1 was still primary), so R3 is approved with
    // is_primary = false. The explicit switch then demotes the current primary
    // (R1 or R2-ordering dependent) and promotes R2. Final state: R2 primary.

    const tokens = await listCreatorTokens(creator1.id);
    const r3Final = tokens.find((t) => t.id === r3.id);
    expect(r3Final?.status).toBe('approved');
    expect(r3Final?.is_primary).toBe(false);

    const primaries = tokens.filter((t) => t.is_primary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0].id).toBe(r2.id);

    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(r2.mint_address);
    expect(p.token_ticker).toBe(r2.ticker);
    expect(p.token_submission_status).toBe('none');
    expect(p.token_mint_address_pending).toBeNull();
    expect(p.token_ticker_pending).toBeNull();
  });
});
