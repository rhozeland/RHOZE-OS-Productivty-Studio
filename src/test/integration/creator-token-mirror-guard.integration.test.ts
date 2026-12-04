import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import {
  createVerifiedCreatorWalletFixture,
  type VerifiedCreatorWalletFixture,
} from './helpers/creator-token-proof-fixture';

// Task #188 Increment 1 - canonical mirror exemption on enforce_token_approval.
// Env-gated integration test for the dedicated Supabase test database.
// Connection credentials are supplied through environment variables.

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
  process.env.RUN_TOKEN_MIRROR_GUARD_INTEGRATION === '1' &&
  SUPABASE_TEST_URL &&
  SUPABASE_TEST_ANON_KEY &&
  SUPABASE_TEST_SERVICE_ROLE_KEY &&
  SUPABASE_TEST_DB_URL
);

const describeIntegration = ENABLED ? describe : describe.skip;

describeIntegration('Creator token mirror guard (Task #188 Increment 1)', () => {
  let supabase: ReturnType<typeof createClient>;
  let serviceSupabase: ReturnType<typeof createClient>;
  let pgPool: InstanceType<typeof Pool>;
  let creator1: { id: string };
  let creator2: { id: string };
  let creator1TokenId: string;
  let creator2TokenId: string;
  let creator1WalletProof: VerifiedCreatorWalletFixture;
  let creator2WalletProof: VerifiedCreatorWalletFixture;
  const tag = `qa188${Date.now().toString(36).slice(-6)}${Math.random().toString(36).slice(2, 6)}`;

  beforeAll(async () => {
    supabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    serviceSupabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    pgPool = new Pool({ connectionString: SUPABASE_TEST_DB_URL });

    const mkUser = async (label: string) => {
      const { data, error } = await serviceSupabase.auth.admin.createUser({
        email: `${tag}_${label}@example.com`,
        password: 'password123',
        email_confirm: true,
      });
      if (error) throw error;
      if (!data?.user) throw new Error(`createUser returned no user for ${label}`);

      return data.user;
    };
    creator1 = await mkUser('a');
    creator2 = await mkUser('b');

    // Profile rows are auto-created by the handle_new_user trigger; make usernames compliant.
    for (const [label, user] of [['a', creator1], ['b', creator2]] as const) {
      const { error } = await serviceSupabase
        .from('profiles')
        .update({ username: `qa188_${label}${tag.slice(-8)}` })
        .eq('user_id', user.id);
      if (error) throw error;
    }

    creator1WalletProof = await createVerifiedCreatorWalletFixture({
      serviceClient: serviceSupabase,
      pgPool,
      userId: creator1.id,
    });
    creator2WalletProof = await createVerifiedCreatorWalletFixture({
      serviceClient: serviceSupabase,
      pgPool,
      userId: creator2.id,
    });

    // Seed one pending creator_token per creator (service role bypasses RLS).
    const mkToken = async (userId: string, mint: string, ticker: string) => {
      const { data, error } = await serviceSupabase
        .from('creator_tokens')
        .insert({ user_id: userId, mint_address: mint, ticker, status: 'pending', source: 'submission' })
        .select('id')
        .single();
      if (error) throw error;
      return data.id as string;
    };
    creator1TokenId = await mkToken(creator1.id, `0x123-${tag}`, 'TST1');
    creator2TokenId = await mkToken(creator2.id, `0x456-${tag}`, 'TST2');

    // Test-only SECURITY DEFINER helpers. Invoked via PostgREST as the signed-in
    // creator so enforce_token_approval sees a NON-admin JWT and
    // session_user='authenticator' - the exact context Increment 2's RPC will use.
    await pgPool.query(`
      CREATE OR REPLACE FUNCTION public.__test188_demote_primary(p_user uuid)
      RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
        UPDATE public.creator_tokens SET is_primary = false
         WHERE user_id = p_user AND user_id = auth.uid() AND is_primary = true AND status = 'approved';
      $$;
    `);
    await pgPool.query(`
      CREATE OR REPLACE FUNCTION public.__test188_delete_primary(p_token uuid)
      RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
        DELETE FROM public.creator_tokens
         WHERE id = p_token AND user_id = auth.uid() AND is_primary = true AND status = 'approved';
      $$;
    `);
    await pgPool.query(`
      CREATE OR REPLACE FUNCTION public.__test188_marker_only_profile_approval(p_token uuid)
      RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
      BEGIN
        PERFORM set_config('rhoze.token_mirror_clear_user', auth.uid()::text, true);
        PERFORM set_config('rhoze.token_mirror_clear_mint', 'forged-marker', true);
        UPDATE public.profiles
           SET token_submission_status = 'approved'
         WHERE user_id = auth.uid()
           AND user_id = p_token;
      END;
      $$;
    `);
    await pgPool.query(`
      CREATE OR REPLACE FUNCTION public.__test188_nested_profile_write(p_user uuid, p_mint text, p_ticker text)
      RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
        UPDATE public.profiles SET token_mint_address = p_mint, token_ticker = p_ticker
         WHERE user_id = p_user AND user_id = auth.uid();
      $$;
    `);
    await pgPool.query(`
      REVOKE ALL ON FUNCTION public.__test188_demote_primary(uuid) FROM public;
      GRANT EXECUTE ON FUNCTION public.__test188_demote_primary(uuid) TO authenticated;
      REVOKE ALL ON FUNCTION public.__test188_delete_primary(uuid) FROM public;
      GRANT EXECUTE ON FUNCTION public.__test188_delete_primary(uuid) TO authenticated;
      REVOKE ALL ON FUNCTION public.__test188_marker_only_profile_approval(uuid) FROM public;
      GRANT EXECUTE ON FUNCTION public.__test188_marker_only_profile_approval(uuid) TO authenticated;
      REVOKE ALL ON FUNCTION public.__test188_nested_profile_write(uuid, text, text) FROM public;
      GRANT EXECUTE ON FUNCTION public.__test188_nested_profile_write(uuid, text, text) TO authenticated;
    `);

    // Helper to wait until PostgREST schema cache has picked up the function.
    const waitForRpcInSchemaCache = async (funcName: string, maxAttempts = 50, delayMs = 100): Promise<void> => {
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        // Notify pgrst on each iteration to ensure it refreshes its cache.
        await pgPool.query(`NOTIFY pgrst, 'reload schema';`);
        const { error } = await serviceSupabase.rpc(funcName, { p_token: '00000000-0000-0000-0000-000000000000' });
        // The function is "visible" only when the request reached the database:
        // - error === null: the probe UPDATE matched zero rows (success), or
        // - the error carries a Postgres-level code other than PGRST202 (e.g. 42501
        //   permission denied, which still proves the function is in the schema cache).
        // PGRST202 / "Could not find the function" means the cache hasn't refreshed yet.
        // Errors without a `code` (transport failures, e.g. PostgREST not up yet) are
        // treated as not-visible so the poll keeps retrying instead of exiting early.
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

    // Wait for PostgREST to see the test functions before running tests.
    await waitForRpcInSchemaCache('__test188_delete_primary');
    await waitForRpcInSchemaCache('__test188_marker_only_profile_approval');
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
        await creator1WalletProof?.cleanup();
        await creator2WalletProof?.cleanup();
      } catch (e: any) {
        errors.push(`wallet proof cleanup failed: ${e?.message ?? String(e)}`);
      }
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
      if (errors.length > 0) {
        throw new Error(errors.join('; '));
      }
    } finally {
      await pgPool?.query('DROP FUNCTION IF EXISTS public.__test188_demote_primary(uuid);');
      await pgPool?.query('DROP FUNCTION IF EXISTS public.__test188_delete_primary(uuid);');
      await pgPool?.query('DROP FUNCTION IF EXISTS public.__test188_marker_only_profile_approval(uuid);');
      await pgPool?.query('DROP FUNCTION IF EXISTS public.__test188_nested_profile_write(uuid, text, text);');
      await pgPool?.end();
    }
  });

  beforeEach(async () => {
    // Reset both creators' profile token state between tests (service-role write bypasses the guard).
    await resetProfile(creator1.id);
    await resetProfile(creator2.id);
    // Reset the fixture rows through the privileged PostgreSQL setup connection.
    // The proof fixture re-approves them through Task156 for each test that needs approval.
    await pgPool.query(
      `UPDATE public.creator_tokens
          SET status = 'pending',
              is_primary = false,
              approved_at = NULL,
              approved_by = NULL,
              reject_reason = NULL,
              verification_challenge_id = NULL,
              verified_creator_wallet = NULL,
              wallet_verified_at = NULL,
              updated_at = now()
        WHERE id = ANY($1::uuid[])`,
      [[creator1TokenId, creator2TokenId]],
    );
  });

  afterEach(async () => {
    await creator1WalletProof?.cleanupChallenges();
    await creator2WalletProof?.cleanupChallenges();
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
  token_submission_status,
  token_submitted_at,
  token_reviewed_at,
  token_review_note
`).eq('user_id', userId).single();
    if (error) throw error;
    return data as Record<string, any>;
  };

  it('T1: direct creator profile edit remains routed to pending (no bypass)', async () => {
    await signIn(`${tag}_a@example.com`);
    const { error } = await supabase.from('profiles').update({
      token_mint_address: '0x789', token_ticker: 'TST3',
    }).eq('user_id', creator1.id);
    if (error) throw error;
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBeNull();
    expect(p.token_ticker).toBeNull();
    expect(p.token_mint_address_pending).toBe('0x789');
    expect(p.token_ticker_pending).toBe('TST3');
    expect(p.token_submission_status).toBe('pending');
  });

  it('T2: canonical nested mirror write succeeds under a non-admin JWT (the Increment 1 fix)', async () => {
    await signIn(`${tag}_a@example.com`);
    const { approval } = await creator1WalletProof.approve(creator1TokenId);
    expect(approval).toMatchObject({ creator_token_id: creator1TokenId, is_primary: true });
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(`0x123-${tag}`);
    expect(p.token_ticker).toBe('TST1');
    expect(p.token_submission_status).toBe('none');
    expect(p.token_mint_address_pending).toBeNull();
    expect(p.token_ticker_pending).toBeNull();
  });

  it('T3: nested SECURITY DEFINER write with NON-canonical values is NOT exempt (values must match primary)', async () => {
    await signIn(`${tag}_a@example.com`);
    const { approval } = await creator1WalletProof.approve(creator1TokenId);
    expect(approval.is_primary).toBe(true);
    const { error } = await supabase.rpc('__test188_nested_profile_write', {
      p_user: creator1.id, p_mint: '0x999', p_ticker: 'TST9',
    });
    if (error) throw error;
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBe(`0x123-${tag}`);
    expect(p.token_ticker).toBe('TST1');
    expect(p.token_mint_address_pending).toBe('0x999');
    expect(p.token_ticker_pending).toBe('TST9');
    expect(p.token_submission_status).toBe('pending');
  });

  it('T4: secondary (approved, non-primary) token values do NOT get the exemption', async () => {
    await signIn(`${tag}_a@example.com`);
    const { approval: primaryApproval } = await creator1WalletProof.approve(creator1TokenId);
    expect(primaryApproval.is_primary).toBe(true);
   const result = await pgPool.query(
  `
  INSERT INTO public.creator_tokens
    (user_id, mint_address, ticker, status, is_primary, source)
  VALUES ($1, $2, $3, 'pending', false, 'submission')
  RETURNING id
  `,
  [creator1.id, `0xabc-${tag}`, 'TST4'],
);

const secondaryId = result.rows[0].id as string;
    try {
      const { approval: secondaryApproval } = await creator1WalletProof.approve(secondaryId);
      expect(secondaryApproval.is_primary).toBe(false);
      const rpc = await supabase.rpc('__test188_nested_profile_write', {
        p_user: creator1.id, p_mint: `0xabc-${tag}`, p_ticker: 'TST4',
      });
      if (rpc.error) throw rpc.error;
      const p = await readProfile(creator1.id);
      expect(p.token_mint_address).toBe(`0x123-${tag}`);
      expect(p.token_ticker).toBe('TST1');
      expect(p.token_mint_address_pending).toBe(`0xabc-${tag}`);
      expect(p.token_ticker_pending).toBe('TST4');
      expect(p.token_submission_status).toBe('pending');
    } finally {
      await serviceSupabase.from('creator_tokens').delete().eq('id', secondaryId);
    }
  });

  it('T5: primary rows that are not approved (pending/rejected) do NOT get the exemption', async () => {
    await signIn(`${tag}_a@example.com`);

await pgPool.query(
  `
  UPDATE public.creator_tokens
  SET is_primary = false
  WHERE user_id = $1
    AND is_primary = true
  `,
  [creator1.id],
);

   const mk = async (mint: string, ticker: string, status: string) => {
  const result = await pgPool.query(
    `
    INSERT INTO public.creator_tokens
      (user_id, mint_address, ticker, status, source, is_primary)
    VALUES ($1, $2, $3, $4, 'submission', true)
    RETURNING id
    `,
    [creator1.id, mint, ticker, status],
  );

  return result.rows[0].id as string;
};
    let pendingId: string | null = null;
    let rejectedId: string | null = null;
    try {
      pendingId = await mk(`0xdef-${tag}`, 'TST5', 'pending');
      const rpc1 = await supabase.rpc('__test188_nested_profile_write', {
        p_user: creator1.id, p_mint: `0xdef-${tag}`, p_ticker: 'TST5',
      });
      if (rpc1.error) throw rpc1.error;
      let p = await readProfile(creator1.id);
      expect(p.token_mint_address).toBeNull();
      expect(p.token_mint_address_pending).toBe(`0xdef-${tag}`);
      expect(p.token_submission_status).toBe('pending');

      // clear pending state, then try the rejected token's values
      await resetProfile(creator1.id);
await pgPool.query(
  `DELETE FROM public.creator_tokens WHERE id = $1`,
  [pendingId],
);      pendingId = null;

      rejectedId = await mk(`0xfee-${tag}`, 'TST6', 'rejected');
      const rpc2 = await supabase.rpc('__test188_nested_profile_write', {
        p_user: creator1.id, p_mint: `0xfee-${tag}`, p_ticker: 'TST6',
      });
      if (rpc2.error) throw rpc2.error;
      p = await readProfile(creator1.id);
      expect(p.token_mint_address).toBeNull();
      expect(p.token_mint_address_pending).toBe(`0xfee-${tag}`);
      expect(p.token_submission_status).toBe('pending');
    } finally {
      for (const id of [pendingId, rejectedId].filter(Boolean) as string[]) {
        try {
await pgPool.query(
  `DELETE FROM public.creator_tokens WHERE id = $1`,
  [id],
);        } catch {
          // ignore per-delete errors; we're in finally
        }
      }
    }
  });

  it('T6: a transaction-local marker alone cannot authorize profile approval writes', async () => {
    await signIn(`${tag}_a@example.com`);
    const { error } = await supabase.rpc('__test188_marker_only_profile_approval', { p_token: creator1.id });
    expect(error?.code).toBe('42501');
    const p = await readProfile(creator1.id);
    expect(p.token_submission_status).toBe('none');
  });

  it('T7: demotion clears only the live mirror and preserves pending and review metadata', async () => {
    await signIn(`${tag}_a@example.com`);
    const { approval } = await creator1WalletProof.approve(creator1TokenId);
    expect(approval.is_primary).toBe(true);
    const pSet = await readProfile(creator1.id);
    expect(pSet.token_mint_address).toBe(`0x123-${tag}`);
    expect(pSet.token_submission_status).toBe('none');
    const submittedAt = '2026-01-02T03:04:05.000Z';
    const reviewedAt = '2025-12-31T23:59:59.000Z';
    const reviewNote = 'unrelated prior review context';
    await pgPool.query(
      `
      UPDATE public.profiles
         SET token_mint_address_pending = $2,
             token_ticker_pending = 'PEND',
             token_submission_status = 'pending',
             token_submitted_at = $3,
             token_reviewed_at = $4,
             token_review_note = $5
       WHERE user_id = $1
      `,
      [creator1.id, `0xpending-${tag}`, submittedAt, reviewedAt, reviewNote],
    );
    const { error: demoteErr } = await supabase.rpc('__test188_demote_primary', { p_user: creator1.id });
    if (demoteErr) throw demoteErr;
    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBeNull();
    expect(p.token_ticker).toBeNull();
    expect(p.token_mint_address_pending).toBe(`0xpending-${tag}`);
    expect(p.token_ticker_pending).toBe('PEND');
    expect(p.token_submission_status).toBe('pending');
    expect(Date.parse(p.token_submitted_at)).toBe(Date.parse(submittedAt));
    expect(Date.parse(p.token_reviewed_at)).toBe(Date.parse(reviewedAt));
    expect(p.token_review_note).toBe(reviewNote);
  });

 it('T8: trusted database update still mirrors approved primary token', async () => {
    const { approval } = await creator2WalletProof.approve(creator2TokenId);
    expect(approval.is_primary).toBe(true);

    const { rows } = await pgPool.query(
      `
      SELECT
        token_mint_address,
        token_ticker,
        token_submission_status,
        token_mint_address_pending
      FROM public.profiles
      WHERE user_id = $1
      `,
      [creator2.id],
    );

    expect(rows).toHaveLength(1);

    const p = rows[0];

    expect(p.token_mint_address).toBe(`0x456-${tag}`);
    expect(p.token_ticker).toBe('TST2');
    expect(p.token_submission_status).toBe('none');
    expect(p.token_mint_address_pending).toBeNull();
  });

  it('T9: deleting a stale approved primary does not clear a newer profile association', async () => {
    await signIn(`${tag}_a@example.com`);
    const staleMint = `0xdelete-${tag}`;
    const newerMint = `0xnewer-${tag}`;
    const inserted = await pgPool.query(
      `
      INSERT INTO public.creator_tokens
        (user_id, mint_address, ticker, status, is_primary, source)
      VALUES ($1, $2, 'OLD', 'pending', false, 'submission')
      RETURNING id
      `,
      [creator1.id, staleMint],
    );
    const staleTokenId = inserted.rows[0].id as string;

    try {
      const { approval } = await creator1WalletProof.approve(staleTokenId);
      expect(approval.is_primary).toBe(true);
      await pgPool.query(
        `UPDATE public.profiles SET token_mint_address = $2, token_ticker = 'NEW' WHERE user_id = $1`,
        [creator1.id, newerMint],
      );

      const { error: deleteError } = await supabase.rpc('__test188_delete_primary', { p_token: staleTokenId });
      if (deleteError) throw deleteError;

      const p = await readProfile(creator1.id);
      expect(p.token_mint_address).toBe(newerMint);
      expect(p.token_ticker).toBe('NEW');
    } finally {
      await pgPool.query(`DELETE FROM public.creator_tokens WHERE id = $1`, [staleTokenId]);
    }
  });

  it('T10: deleting the last approved primary preserves unrelated pending profile metadata', async () => {
    await signIn(`${tag}_a@example.com`);
    const { approval } = await creator1WalletProof.approve(creator1TokenId);
    expect(approval.is_primary).toBe(true);

    const submittedAt = '2026-02-03T04:05:06.000Z';
    const reviewedAt = '2026-01-31T23:59:59.000Z';
    const reviewNote = 'retained reviewer context';
    await pgPool.query(
      `
      UPDATE public.profiles
         SET token_mint_address_pending = $2,
             token_ticker_pending = 'WAIT',
             token_submission_status = 'pending',
             token_submitted_at = $3,
             token_reviewed_at = $4,
             token_review_note = $5
       WHERE user_id = $1
      `,
      [creator1.id, `0xwaiting-${tag}`, submittedAt, reviewedAt, reviewNote],
    );

    const { error: deleteError } = await supabase.rpc('__test188_delete_primary', { p_token: creator1TokenId });
    if (deleteError) throw deleteError;

    const p = await readProfile(creator1.id);
    expect(p.token_mint_address).toBeNull();
    expect(p.token_ticker).toBeNull();
    expect(p.token_mint_address_pending).toBe(`0xwaiting-${tag}`);
    expect(p.token_ticker_pending).toBe('WAIT');
    expect(p.token_submission_status).toBe('pending');
    expect(Date.parse(p.token_submitted_at)).toBe(Date.parse(submittedAt));
    expect(Date.parse(p.token_reviewed_at)).toBe(Date.parse(reviewedAt));
    expect(p.token_review_note).toBe(reviewNote);
  });
});
