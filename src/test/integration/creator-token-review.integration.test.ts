import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';

// US169 / Task #188 Increment 2A - canonical admin review/approval for creator_tokens.
// Env-gated integration test for the dedicated Supabase test database.
// Connection credentials are supplied through environment variables.
// The migration is applied to the test DB out of band; this suite assumes the function exists.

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
  process.env.RUN_CREATOR_TOKEN_REVIEW_INTEGRATION === '1' &&
  SUPABASE_TEST_URL &&
  SUPABASE_TEST_ANON_KEY &&
  SUPABASE_TEST_SERVICE_ROLE_KEY &&
  SUPABASE_TEST_DB_URL
);

const describeIntegration = ENABLED ? describe : describe.skip;

describeIntegration('Creator token review (US169 Task #188 Increment 2A)', () => {
  let supabase: ReturnType<typeof createClient>;
  let serviceSupabase: ReturnType<typeof createClient>;
  let pgPool: InstanceType<typeof Pool>;
  let admin: { id: string };
  let creator1: { id: string };
  let creator2: { id: string };
  let creator1TokenIdA: string;
  let creator1TokenIdB: string;
  let creator2TokenId: string;
  const tag = `qa169${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 6)}`;

  beforeAll(async () => {
    supabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY);
    serviceSupabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY);
    pgPool = new Pool({ connectionString: SUPABASE_TEST_DB_URL });

    const mkUser = async (label: string, isAdmin = false) => {
      const { data, error } = await serviceSupabase.auth.admin.createUser({
        email: `${tag}_${label}@example.com`,
        password: 'password123',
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
    creator2 = await mkUser('b');

    // Profile rows are auto-created by the handle_new_user trigger; make usernames compliant.
    for (const [label, user] of [['a', creator1], ['b', creator2]] as const) {
      const { error } = await serviceSupabase
        .from('profiles')
        .update({ username: `qa169_${label}${tag.slice(-8)}` })
        .eq('user_id', user.id);
      if (error) throw error;
    }

    // Seed pending creator_tokens rows via service role
    const mkToken = async (userId: string, mint: string, ticker: string) => {
      const { data, error } = await serviceSupabase
        .from('creator_tokens')
        .insert({ user_id: userId, mint_address: mint, ticker, status: 'pending', source: 'submission' })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    };

    creator1TokenIdA = await mkToken(creator1.id, `0x123-${tag}`, 'TST1');
    creator1TokenIdB = await mkToken(creator1.id, `0x456-${tag}`, 'TST2');
    creator2TokenId = await mkToken(creator2.id, `0x789-${tag}`, 'TST3');

    // Helper to wait until PostgREST schema cache has picked up the function.
    const waitForRpcInSchemaCache = async (funcName: string, maxAttempts = 50, delayMs = 100): Promise<void> => {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        await pgPool.query(`NOTIFY pgrst, 'reload schema';`);
        const { error } = await serviceSupabase.rpc(funcName, { _token_id: '00000000-0000-0000-0000-000000000000', _decision: 'approved' });
        const notInSchemaCache =
          error !== null &&
          ('code' in error
            ? error.code === 'PGRST202' || String(error.message ?? '').includes('Could not find the function')
            : true);
        if (!notInSchemaCache) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      throw new Error(`PostgREST schema cache did not pick up ${funcName} within 5s`);
    };

    await waitForRpcInSchemaCache('review_creator_token');
  });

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
        if (creator1?.id) await serviceSupabase.from('creator_tokens').delete().eq('user_id', creator1.id);
      } catch (e: any) {
        errors.push(`creator1 tokens cleanup failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (creator2?.id) await serviceSupabase.from('creator_tokens').delete().eq('user_id', creator2.id);
      } catch (e: any) {
        errors.push(`creator2 tokens cleanup failed: ${e?.message ?? String(e)}`);
      }
      try {
        for (const id of [creator1?.id, creator2?.id].filter(Boolean) as string[]) {
          await resetProfile(id);
        }
      } catch (e: any) {
        errors.push(`profiles reset failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (creator1) await serviceSupabase.auth.admin.deleteUser(creator1.id);
      } catch (e: any) {
        errors.push(`deleteUser(creator1) failed: ${e?.message ?? String(e)}`);
      }
      try {
        if (creator2) await serviceSupabase.auth.admin.deleteUser(creator2.id);
      } catch (e: any) {
        errors.push(`deleteUser(creator2) failed: ${e?.message ?? String(e)}`);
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

  const resetTokens = async () => {
    // Guard: skip if beforeAll failed and ids are not set
    if (!creator1TokenIdA) return;
    
    // Restore original seed mint_address and ticker values for each token.
    // Test 5 mutates creator1TokenIdA's mint/ticker via creator-client RLS edit,
    // so we must reset them to ensure order-independence.
    await pgPool.query(
      `UPDATE public.creator_tokens SET mint_address = $2, ticker = $3 WHERE id = $1`,
      [creator1TokenIdA, `0x123-${tag}`, 'TST1'],
    );
    await pgPool.query(
      `UPDATE public.creator_tokens SET mint_address = $2, ticker = $3 WHERE id = $1`,
      [creator1TokenIdB, `0x456-${tag}`, 'TST2'],
    );
    await pgPool.query(
      `UPDATE public.creator_tokens SET mint_address = $2, ticker = $3 WHERE id = $1`,
      [creator2TokenId, `0x789-${tag}`, 'TST3'],
    );
    
    // Reset ALL seeded token rows back to pristine pending state
    // This ensures tests are order-independent (RPC only reviews pending rows)
    await pgPool.query(
      `
      UPDATE public.creator_tokens
         SET status = 'pending', is_primary = false, approved_at = NULL,
             approved_by = NULL, reject_reason = NULL, updated_at = now()
       WHERE id IN ($1, $2, $3)
      `,
      [creator1TokenIdA, creator1TokenIdB, creator2TokenId],
    );
  };

  beforeEach(async () => {
    // Reset both creators' profile token state between tests (service-role write bypasses the guard).
    await resetProfile(creator1.id);
    await resetProfile(creator2.id);
    // Demote any primary token for BOTH creators via service role.
    for (const id of [creator1.id, creator2.id]) {
      const { error } = await serviceSupabase
        .from('creator_tokens')
        .update({ is_primary: false })
        .eq('user_id', id)
        .eq('is_primary', true);
      if (error) throw error;
    }
    // Reset token approval state to ensure tests are order-independent
    // (RPC only reviews pending rows, so earlier approvals would break later tests)
    await resetTokens();
  });

  const signIn = async (email: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password: 'password123' });
    if (error) throw error;
  };

  const readProfile = async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select(`
      user_id,
      token_mint_address,
      token_ticker,
      token_mint_address_pending,
      token_ticker_pending,
      token_submission_status
    `).eq('user_id', userId).single();
    if (error) throw error;
    return data as Record<string, any>;
  };

  const fetchTokenRow = async (tokenId: string) => {
    const { data, error } = await serviceSupabase
      .from('creator_tokens')
      .select('id, user_id, mint_address, ticker, status, is_primary, updated_at')
      .eq('id', tokenId)
      .single();
    if (error) throw error;
    return data as Record<string, any>;
  };

  const adminRpc = async (params: {
    _token_id: string;
    _decision: 'approved' | 'rejected';
    _reason?: string | null;
    _expected_mint?: string | null;
    _expected_ticker?: string | null;
    _expected_updated_at?: string | null;
  }) => {
    await signIn(`${tag}_admin@example.com`);
    const { data, error } = await supabase.rpc('review_creator_token', params);
    return { data, error };
  };

  it('1: first approved token auto-promotes to primary and mirrors to profile', async () => {
    const row = await fetchTokenRow(creator1TokenIdA);
    const { data, error } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({
      status: 'approved',
      is_primary: true,
      approved_at: expect.any(String),
      approved_by: admin.id,
      reject_reason: null,
    });
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(`0x123-${tag}`);
    expect(p.token_ticker).toBe('TST1');
    expect(p.token_submission_status).toBe('none');
    expect(p.token_mint_address_pending).toBeNull();
    expect(p.token_ticker_pending).toBeNull();
  });

  it('2: approval with an existing approved primary does not replace it', async () => {
    // Approve A -> auto-primary
    let row = await fetchTokenRow(creator1TokenIdA);
    let { data, error } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({ status: 'approved', is_primary: true });
    let p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(`0x123-${tag}`);
    expect(p.token_ticker).toBe('TST1');

    // Approve B -> not primary
    row = await fetchTokenRow(creator1TokenIdB);
    const resp = await adminRpc({
      _token_id: creator1TokenIdB,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(resp.error).toBeNull();
    expect(resp.data).toMatchObject({ status: 'approved', is_primary: false });
    p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(`0x123-${tag}`);
    expect(p.token_ticker).toBe('TST1');

    // Unique-primary invariant: exactly one primary per user
    const { data: tokens, error: err } = await serviceSupabase
      .from('creator_tokens')
      .select('id, is_primary')
      .eq('user_id', creator1.id);
    expect(err).toBeNull();
    expect(tokens?.filter((t: any) => t.is_primary).length).toBe(1);
  });

  it('3: rejection records reason and never touches the mirror', async () => {
    const row = await fetchTokenRow(creator1TokenIdA);
    const { data, error } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'rejected',
      _reason: 'Not a real coin',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(error).toBeNull();
    expect(data).toMatchObject({
      status: 'rejected',
      reject_reason: 'Not a real coin',
      is_primary: false,
      approved_at: null,
      approved_by: null,
    });
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBeNull();
    expect(p.token_ticker).toBeNull();
  });

  it('4: non-admin cannot review', async () => {
    await signIn(`${tag}_a@example.com`);
    const row = await fetchTokenRow(creator1TokenIdA);
    const { data, error } = await supabase.rpc('review_creator_token', {
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(error).not.toBeNull();
    expect(error!.message).toContain('admin only');

    // Row still pending
    const { data: post1, error: err1 } = await serviceSupabase
      .from('creator_tokens')
      .select('status')
      .eq('id', creator1TokenIdA)
      .single();
    expect(err1).toBeNull();
    expect(post1?.status).toBe('pending');

    // Anon (unauthenticated) client call must fail
    const anon = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY);
    const { error: anonError } = await anon.rpc('review_creator_token', {
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(anonError).not.toBeNull();
  });

  it('5: stale review is rejected (TOCTOU binding)', async () => {
    const row = await fetchTokenRow(creator1TokenIdA);
    // Creator edits their own pending row (allowed by RLS)
    await signIn(`${tag}_a@example.com`);
    const { error: editErr } = await supabase
      .from('creator_tokens')
      .update({ mint_address: `0x999-${tag}`, ticker: 'TST9' })
      .eq('id', creator1TokenIdA)
      .eq('status', 'pending');
    expect(editErr).toBeNull();

    // Admin approves with STALE expected values -> fails
    const { data, error } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(error).not.toBeNull();
    expect(error!.message).toContain('token_changed');

    // Row still pending with NEW mint
    const { data: post2, error: err2 } = await serviceSupabase
      .from('creator_tokens')
      .select('status, mint_address')
      .eq('id', creator1TokenIdA)
      .single();
    expect(err2).toBeNull();
    expect(post2?.status).toBe('pending');
    expect(post2?.mint_address).toBe(`0x999-${tag}`);

    // Approve with fresh expected values -> succeeds
    const fresh = await fetchTokenRow(creator1TokenIdA);
    const { data: freshData, error: freshErr } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: fresh.mint_address,
      _expected_ticker: fresh.ticker,
      _expected_updated_at: fresh.updated_at,
    });
    expect(freshErr).toBeNull();
    expect(freshData).toMatchObject({ status: 'approved' });

    // Omitting expected values entirely (old 3-arg call shape) fails with 'token_changed'
    await signIn(`${tag}_admin@example.com`);
    const { data: oldData, error: oldErr } = await supabase.rpc('review_creator_token', {
      _token_id: creator2TokenId,
      _decision: 'approved',
    });
    expect(oldErr).not.toBeNull();
    expect(oldErr!.message).toContain('token_changed');
    const { data: post3, error: err3 } = await serviceSupabase
      .from('creator_tokens')
      .select('status')
      .eq('id', creator2TokenId)
      .single();
    expect(err3).toBeNull();
    expect(post3?.status).toBe('pending');
  });

  it('6: double review: second call fails with token_already_resolved', async () => {
    const row = await fetchTokenRow(creator1TokenIdA);
    const { error: err1 } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(err1).toBeNull();

    const { error: err2 } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });
    expect(err2).not.toBeNull();
    expect(err2!.message).toContain('token_already_resolved');

    // Status remains approved
    const { data: post, error: err } = await serviceSupabase
      .from('creator_tokens')
      .select('status')
      .eq('id', creator1TokenIdA)
      .single();
    expect(err).toBeNull();
    expect(post?.status).toBe('approved');

    // Concurrent double-approve: exactly one winner and one 'token_already_resolved' loser
    await signIn(`${tag}_admin@example.com`);
    const fresh = await fetchTokenRow(creator1TokenIdB);
    const promises = [
      supabase.rpc('review_creator_token', {
        _token_id: creator1TokenIdB,
        _decision: 'approved',
        _expected_mint: fresh.mint_address,
        _expected_ticker: fresh.ticker,
        _expected_updated_at: fresh.updated_at,
      }),
      supabase.rpc('review_creator_token', {
        _token_id: creator1TokenIdB,
        _decision: 'approved',
        _expected_mint: fresh.mint_address,
        _expected_ticker: fresh.ticker,
        _expected_updated_at: fresh.updated_at,
      }),
    ];
    const results = await Promise.allSettled(promises);
    const winners = results.filter((r) => r.status === 'fulfilled' && (r as PromiseFulfilledResult<any>).value.error === null);
    const losers = results.filter((r) => r.status === 'rejected' || (r as PromiseFulfilledResult<any>).value.error !== null);
    expect(winners.length).toBe(1);
    expect(losers.length).toBe(1);
    const loser = losers[0] as PromiseRejectedResult | PromiseFulfilledResult<{ error: any }>;
    const loserError = 'error' in loser ? loser.error : loser.value.error;
    if (loserError instanceof Error) {
      expect(loserError.message).toContain('token_already_resolved');
    } else {
      expect(loserError?.message).toContain('token_already_resolved');
    }
  });

    it('7: rejecting a primary token does not leave an invalid mirror', async () => {
    // Approve A -> auto-primary, profile mirror = A
    let row = await fetchTokenRow(creator1TokenIdA);

    let { error } = await adminRpc({
      _token_id: creator1TokenIdA,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });

    expect(error).toBeNull();

    let p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(`0x123-${tag}`);

    // Approve B -> approved, but does not replace A as primary
    row = await fetchTokenRow(creator1TokenIdB);

    const resp = await adminRpc({
      _token_id: creator1TokenIdB,
      _decision: 'approved',
      _expected_mint: row.mint_address,
      _expected_ticker: row.ticker,
      _expected_updated_at: row.updated_at,
    });

    expect(resp.error).toBeNull();
    expect(resp.data).toMatchObject({
      status: 'approved',
      is_primary: false,
    });

    // Demote/reject A through the trusted test setup path.
    await pgPool.query(
      `
      UPDATE public.creator_tokens
      SET status = 'rejected',
          is_primary = false
      WHERE id = $1
      `,
      [creator1TokenIdA],
    );

    // Mirror trigger should clear A from the profile.
    p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBeNull();
    expect(p.token_ticker).toBeNull();

    // Create a pending token to verify the review RPC forces
    // rejected tokens to remain non-primary.
    const pendingMint = `0xabc-${tag}`;
    const pendingTicker = 'TST4';

    const seedResult = await pgPool.query(
      `
      INSERT INTO public.creator_tokens (
        user_id,
        mint_address,
        ticker,
        status,
        source,
        is_primary
      )
      VALUES ($1, $2, $3, 'pending', 'submission', false)
      RETURNING id, updated_at
      `,
      [creator1.id, pendingMint, pendingTicker],
    );

    const pendingId = seedResult.rows[0].id as string;
    const pendingRow = await fetchTokenRow(pendingId);

    try {
      const { data: rej, error: rejErr } = await adminRpc({
        _token_id: pendingId,
        _decision: 'rejected',
        _reason: 'Invalid',
       _expected_mint: pendingRow.mint_address,
_expected_ticker: pendingRow.ticker,
_expected_updated_at: pendingRow.updated_at,
      });

      expect(rejErr).toBeNull();

      expect(rej).toMatchObject({
        status: 'rejected',
        is_primary: false,
      });

      // Creator2's profile mirror remains untouched.
      const p2 = await readProfile(creator2.id);
      expect(p2.token_mint_address).toBeNull();
      expect(p2.token_ticker).toBeNull();
    } finally {
      await pgPool.query(
        `DELETE FROM public.creator_tokens WHERE id = $1`,
        [pendingId],
      );
    }
  });

  it('8: approving a simulated-source pending token never auto-promotes to primary', async () => {
    // Seed a pending 'simulated' token via pgPool (source CHECK constraint in
    // migration 20261116033310 allows 'submission','backfill','simulated','external').
    // Creator1 has no other primary at this point (beforeEach already demotes).
    const simMint = `0xsim-${tag}`;
    const simTicker = 'SIM';
    const simSeed = await pgPool.query(
      `
      INSERT INTO public.creator_tokens (user_id, mint_address, ticker, status, source, is_primary)
      VALUES ($1, $2, $3, 'pending', 'simulated', false)
      RETURNING id, updated_at
      `,
      [creator1.id, simMint, simTicker],
    );
    const simId = simSeed.rows[0].id as string;
    const simRow = await fetchTokenRow(simId);

    try {
      const { data, error } = await adminRpc({
        _token_id: simId,
        _decision: 'approved',
        _expected_mint: simRow.mint_address,
        _expected_ticker: simRow.ticker,
        _expected_updated_at: simRow.updated_at,
      });
      expect(error).toBeNull();
      expect(data).toMatchObject({
        status: 'approved',
        is_primary: false,
        approved_by: admin.id,
      });

      // Mirror trigger must NOT fire for simulated source: profile mirror stays empty.
      const p = await readProfile(creator1.id);
      expect(p.token_mint_address).toBeNull();
      expect(p.token_ticker).toBeNull();
      expect(p.token_submission_status).toBe('none');

      // Approving a 'submission' row afterwards DOES auto-promote: the simulated
      // approval consumed neither the primary slot nor broke the unique-index path.
      const rowA = await fetchTokenRow(creator1TokenIdA);
      const { data: dataA, error: errA } = await adminRpc({
        _token_id: creator1TokenIdA,
        _decision: 'approved',
        _expected_mint: rowA.mint_address,
        _expected_ticker: rowA.ticker,
        _expected_updated_at: rowA.updated_at,
      });
      expect(errA).toBeNull();
      expect(dataA).toMatchObject({ status: 'approved', is_primary: true });

      const pA = await readProfile(creator1.id);
      expect(pA.token_mint_address).toBe(`0x123-${tag}`);
      expect(pA.token_ticker).toBe('TST1');
      expect(pA.token_submission_status).toBe('none');
    } finally {
      // Clean up the seeded simulated row so tests remain order-independent.
      await pgPool.query(
        `DELETE FROM public.creator_tokens WHERE id = $1`,
        [simId],
      );
      await resetProfile(creator1.id);
      for (const id of [creator1.id, creator2.id]) {
        await serviceSupabase
          .from('creator_tokens')
          .update({ is_primary: false })
          .eq('user_id', id)
          .eq('is_primary', true);
      }
      await resetTokens();
    }
  });
});