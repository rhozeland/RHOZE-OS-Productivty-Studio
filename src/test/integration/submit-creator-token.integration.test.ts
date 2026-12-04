import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';

// Task #188 Increment 2A - submit_creator_token RPC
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
  process.env.RUN_SUBMIT_CREATOR_TOKEN_INTEGRATION === '1' &&
  SUPABASE_TEST_URL &&
  SUPABASE_TEST_ANON_KEY &&
  SUPABASE_TEST_SERVICE_ROLE_KEY &&
  SUPABASE_TEST_DB_URL
);

const describeIntegration = ENABLED ? describe : describe.skip;

describeIntegration('Submit creator token RPC (Task #188 Increment 2A)', () => {
  let supabase: ReturnType<typeof createClient>;
  let serviceSupabase: ReturnType<typeof createClient>;
  let pgPool: InstanceType<typeof Pool>;
  let creator1: { id: string };
  let creator2: { id: string };
  
  // Generate a base58-safe tag (no 0, O, I, l)
  const base58Chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const tag = 'qa188' + Array.from({ length: 12 }, () => 
    base58Chars[Math.floor(Math.random() * base58Chars.length)]
  ).join('');
  
  // Helper to generate valid base58-like test mints (exactly 43-44 chars)
  const generateTestMint = (suffix: string = '', opts: { skipBase58Guard?: boolean } = {}): string => {
    // Ensure suffix is at the end and total length is 43-44 chars
    const base = `1${tag}`;
    const targetLength = 43;
    const paddingLength = Math.max(0, targetLength - base.length - suffix.length);
    const padding = base58Chars.repeat(20).slice(0, paddingLength);
    const mint = `${base}${padding}${suffix}`;
    if (!opts.skipBase58Guard && !/^[1-9A-HJ-NP-Za-km-z]{32,64}$/.test(mint)) {
      throw new Error(`test bug: generated mint is not base58-safe: ${mint}`);
    }
    return mint;
  };

  // Helper to wait for PostgREST schema cache to pick up the RPC
  const waitForRpcInSchemaCache = async (funcName: string, args: Record<string, any>, maxAttempts = 50, delayMs = 100): Promise<void> => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Notify pgrst to refresh its cache
      await pgPool.query(`NOTIFY pgrst, 'reload schema';`);
      
      // Probe the RPC with the actual argument shape
      const { error } = await serviceSupabase.rpc(funcName, args);
      
      // The function is "visible" when the request reached the database
      // PGRST202 / "Could not find the function" means the cache hasn't refreshed yet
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

  beforeAll(async () => {
    supabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY);
    serviceSupabase = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY);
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

    // Wait for PostgREST to see the submit_creator_token RPC before running tests
    await waitForRpcInSchemaCache('submit_creator_token', {
      p_mint_address: 'probe',
      p_ticker: 'PROBE'
    });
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
      if (errors.length > 0) {
        throw new Error(errors.join('; '));
      }
    } finally {
      await pgPool?.end();
    }
  });

  beforeEach(async () => {
    // Reset both creators' profile token state between tests
    await resetProfile(creator1.id);
    await resetProfile(creator2.id);
    // Clean up any existing tokens for both creators
   await pgPool.query(
  `DELETE FROM public.creator_tokens WHERE user_id = ANY($1::uuid[])`,
  [[creator1.id, creator2.id]],
);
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

  it('T1: happy path insert - authenticated creator submits valid mint/ticker/name', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const mint = generateTestMint('T1');
    const ticker = 'test1';
    const name = 'Test Token 1';
    
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: ticker,
      p_name: name
    });
    
    expect(error).toBeNull();
    expect(data).toBeDefined();
    expect(data.user_id).toBe(creator1.id);
    expect(data.mint_address).toBe(mint);
    expect(data.ticker).toBe(ticker.toUpperCase()); // normalized
    expect(data.name).toBe(name);
    expect(data.status).toBe('pending');
    expect(data.source).toBe('submission');
    expect(data.is_primary).toBe(false);
    expect(data.reject_reason).toBeNull();
    expect(data.approved_at).toBeNull();
    expect(data.approved_by).toBeNull();
    
    // Verify via service role
    const { data: serviceData, error: serviceError } = await serviceSupabase
      .from('creator_tokens')
      .select('*')
      .eq('user_id', creator1.id)
      .single();
    
    expect(serviceError).toBeNull();
    expect(serviceData).toMatchObject({
      user_id: creator1.id,
      mint_address: mint,
      ticker: ticker.toUpperCase(),
      name: name,
      status: 'pending',
      source: 'submission',
      is_primary: false
    });
  });

  it('T2: unauthenticated (anon client) call fails with permission error', async () => {
    // Sign out to ensure anon context
    await supabase.auth.signOut();
    
    const mint = generateTestMint('T2');
    
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: 'TEST2',
      p_name: 'Test Token 2'
    });
    
    // EXECUTE is revoked from anon, so PostgREST returns permission-denied or PGRST202
    // The in-function auth check is defense-in-depth, unobservable via anon PostgREST
    expect(error).toBeDefined();
    expect(
      error?.code === 'PGRST202' ||
      error?.code === '42501' ||
      error?.message?.includes('permission denied') ||
      error?.message?.includes('Could not find the function')
    ).toBe(true);
    expect(data).toBeNull();
    
    // Verify no row was created
    const { data: checkData, error: checkError } = await serviceSupabase
      .from('creator_tokens')
      .select('*')
      .eq('mint_address', mint)
      .maybeSingle();
    
    expect(checkError).toBeNull();
    expect(checkData).toBeNull();
  });

  it('T3: invalid mint rejected (e.g. not-a-mint, 31 chars, or contains 0/O/I/l)', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const invalidMints = [
      'not-a-mint',
      '1'.repeat(31), // too short
      '1234567890ABCDEFGHJKLMNPQRSTUVWXYZ', // contains 0
      '123456789ABCDEFGHJKLMNPQRSTUVWXYZO', // contains O
      '123456789ABCDEFGHJKLMNPQRSTUVWXYZI', // contains I
      '123456789ABCDEFGHJKLMNPQRSTUVWXYZl', // contains l
    ];
    
    for (const invalidMint of invalidMints) {
      const { data, error } = await supabase.rpc('submit_creator_token', {
        p_mint_address: invalidMint,
        p_ticker: 'TEST3',
        p_name: 'Test Token 3'
      });
      
      expect(error).toBeDefined();
      expect(error?.message).toContain('invalid mint address');
      expect(error?.code).toBe('22023');
      expect(data).toBeNull();
    }
    
    // Verify no rows were created
    const { count, error: countError } = await serviceSupabase
      .from('creator_tokens')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', creator1.id);
    
    expect(countError).toBeNull();
    expect(count).toBe(0);
  });

  it('T4: simulated mint rejected - valid base58 length ending in RHOZE', async () => {
    await signIn(`${tag}_a@example.com`);

    // Length-valid but intentionally NOT base58-safe (contains 'O' in 'RHOZE'):
    // proves the RPC's simulated-mint suffix check fires before the regex check.
    const simulatedMint = generateTestMint('RHOZE', { skipBase58Guard: true });
    expect(simulatedMint).toMatch(/^.{32,64}$/);
    
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: simulatedMint,
      p_ticker: 'SIM1',
      p_name: 'Simulated Token'
    });
    
    expect(error).toBeDefined();
    expect(error?.message).toContain('simulated launchpad mints cannot be submitted');
    expect(error?.code).toBe('22023');
    expect(data).toBeNull();
    
    // Verify no row was created
    const { data: checkData, error: checkError } = await serviceSupabase
      .from('creator_tokens')
      .select('*')
      .eq('mint_address', simulatedMint)
      .maybeSingle();
    
    expect(checkError).toBeNull();
    expect(checkData).toBeNull();
  });

  it('T5: invalid ticker rejected (empty after normalization / >10 chars)', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const invalidTickers = [
      '', // empty
      '   ', // whitespace only
      'a'.repeat(11), // too long
      '!@#$%$#@!', // normalizes to empty (all special chars)
    ];
    const safeSuffixes = ['T5a', 'T5b', 'T5c', 'T5d'];

    for (let i = 0; i < invalidTickers.length; i++) {
      const invalidTicker = invalidTickers[i];
      const { data, error } = await supabase.rpc('submit_creator_token', {
        p_mint_address: generateTestMint(safeSuffixes[i]),
        p_ticker: invalidTicker,
        p_name: 'Test Token 5'
      });
      
      expect(error).toBeDefined();
      expect(error?.message).toContain('invalid ticker');
      expect(error?.code).toBe('22023');
      expect(data).toBeNull();
    }
    
    // Verify no rows were created
    const { count, error: countError } = await serviceSupabase
      .from('creator_tokens')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', creator1.id);
    
    expect(countError).toBeNull();
    expect(count).toBe(0);
  });

it('T6: same mint may be submitted by different creators while pending', async () => {
  const mint = generateTestMint('T6');

  // Creator 1 already has this mint pending.
  const { error: seedError } = await serviceSupabase
    .from('creator_tokens')
    .insert({
      user_id: creator1.id,
      mint_address: mint,
      ticker: 'TST6A',
      status: 'pending',
      source: 'submission'
    });

  expect(seedError).toBeNull();

  // Creator 2 submits the same mint.
  // This is allowed because Creator 1's token is not approved.
  await supabase.auth.signOut();
  await signIn(`${tag}_b@example.com`);

  const { data, error } = await supabase.rpc('submit_creator_token', {
    p_mint_address: mint,
    p_ticker: 'TST6B',
    p_name: 'Test Token 6B'
  });

  // Submission should succeed.
  expect(error).toBeNull();
  expect(data).toBeDefined();

  expect(data).toMatchObject({
    user_id: creator2.id,
    mint_address: mint,
    ticker: 'TST6B',
    name: 'Test Token 6B',
    status: 'pending',
    source: 'submission',
    is_primary: false
  });

  

  // Verify both creators now have the same mint pending.
 const { rows: tokenRows } = await pgPool.query(
  `
  SELECT user_id, mint_address, ticker, status
  FROM public.creator_tokens
  WHERE mint_address = $1
  ORDER BY user_id
  `,
  [mint]
);

expect(tokenRows).toHaveLength(2);

  expect(
    tokenRows?.some(
      (row) =>
        row.user_id === creator1.id &&
        row.mint_address === mint &&
        row.status === 'pending'
    )
  ).toBe(true);

  expect(
    tokenRows?.some(
      (row) =>
        row.user_id === creator2.id &&
        row.mint_address === mint &&
        row.status === 'pending'
    )
  ).toBe(true);
});

  it('T7: resubmission of caller\'s own rejected row', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const mint = generateTestMint('T7');
    
    // Seed a rejected row for creator 1
    const seedResult = await pgPool.query(
  `
  INSERT INTO public.creator_tokens (
    user_id,
    mint_address,
    ticker,
    name,
    status,
    reject_reason,
    source,
    is_primary
  )
  VALUES ($1, $2, $3, $4, 'rejected', $5, 'submission', false)
  RETURNING id
  `,
  [
    creator1.id,
    mint,
    'OLD7',
    'Old Name',
    'Previous rejection',
  ],
);

const originalId = seedResult.rows[0].id as string;
    
    // Resubmit with same mint but updated data
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: 'new7',
      p_name: 'New Name'
    });
    
    expect(error).toBeNull();
    expect(data).toBeDefined();
    expect(data.id).toBe(originalId); // same row id
    expect(data.mint_address).toBe(mint);
    expect(data.ticker).toBe('NEW7'); // normalized
    expect(data.name).toBe('New Name');
    expect(data.status).toBe('pending');
    expect(data.reject_reason).toBeNull(); // cleared
    expect(data.approved_at).toBeNull();
    expect(data.approved_by).toBeNull();
    expect(data.is_primary).toBe(false);
    expect(data.source).toBe('submission');
  });

  it('T8: resubmission of caller\'s own pending row with different mint overwrites that row', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const mintA = generateTestMint('T8A');
    const mintB = generateTestMint('T8B');
    
    // Seed a pending row with mint A
    const { data: seedData, error: seedError } = await serviceSupabase
      .from('creator_tokens')
      .insert({
        user_id: creator1.id,
        mint_address: mintA,
        ticker: 'TST8A',
        status: 'pending',
        source: 'submission'
      })
      .select('*')
      .single();
    
    expect(seedError).toBeNull();
    const originalId = seedData.id;
    
    // Submit with different mint B
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mintB,
      p_ticker: 'TST8B',
      p_name: 'Test Token 8B'
    });
    
    expect(error).toBeNull();
    expect(data).toBeDefined();
    expect(data.id).toBe(originalId); // same row id (reused)
    expect(data.mint_address).toBe(mintB); // updated to new mint
    expect(data.ticker).toBe('TST8B');
    expect(data.name).toBe('Test Token 8B');
    expect(data.status).toBe('pending');
    
    // Verify only one pending row exists for creator 1
    const { count, error: countError } = await serviceSupabase
      .from('creator_tokens')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', creator1.id)
      .eq('status', 'pending');
    
    expect(countError).toBeNull();
    expect(count).toBe(1);
  });

  it('T9: caller\'s own approved mint -> error and profiles table untouched', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const mint = generateTestMint('T9');
    
    // Seed an approved row for creator 1
   await pgPool.query(
  `
  INSERT INTO public.creator_tokens (
    user_id,
    mint_address,
    ticker,
    status,
    source,
    is_primary,
    approved_at,
    approved_by
  )
  VALUES ($1, $2, $3, 'approved', 'submission', false, now(), $4)
  `,
  [
    creator1.id,
    mint,
    'APPROVED',
    creator1.id,
  ],
);
    
    // Try to resubmit the approved mint
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: 'NEW9',
      p_name: 'New Name'
    });
    
    expect(error).toBeDefined();
    expect(error?.message).toContain('token already approved');
    expect(error?.code).toBe('22023');
    expect(data).toBeNull();
    
    // Verify profiles table is untouched (no direct writes)
    const profile = await readProfile(creator1.id);
    expect(profile.token_mint_address).toBeNull();
    expect(profile.token_ticker).toBeNull();
    expect(profile.token_mint_address_pending).toBeNull();
    expect(profile.token_ticker_pending).toBeNull();
    expect(profile.token_submission_status).toBe('none');
  });

  it('T10: caller has both pending and rejected rows, submits rejected mint -> error', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const mintA = generateTestMint('T1A');
    const mintB = generateTestMint('T1B');
    
    // Seed a pending row (mint A) and a rejected row (mint B)
   await pgPool.query(
  `
  INSERT INTO public.creator_tokens
    (user_id, mint_address, ticker, status, source, is_primary, reject_reason)
  VALUES
    ($1, $2, 'PEND10', 'pending', 'submission', false, NULL),
    ($1, $3, 'REJ10', 'rejected', 'submission', false, 'Previous rejection')
  `,
  [creator1.id, mintA, mintB],
);
    
    
    // Submit mint B (the rejected one)
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mintB,
      p_ticker: 'NEW10',
      p_name: 'New Name 10'
    });
    
    // Should fail with duplicate open submission error
    expect(error).toBeDefined();
    expect(error?.message).toContain('duplicate open submission');
    expect(error?.code).toBe('22023');
    expect(data).toBeNull();
    
    // Verify mint B row is still rejected and mint A is still pending
    const { data: tokens, error: tokensError } = await serviceSupabase
      .from('creator_tokens')
      .select('*')
      .eq('user_id', creator1.id)
      .order('mint_address', { ascending: true });
    
    expect(tokensError).toBeNull();
    expect(tokens).toHaveLength(2);
    expect(tokens[0].mint_address).toBe(mintA);
    expect(tokens[0].status).toBe('pending');
    expect(tokens[1].mint_address).toBe(mintB);
    expect(tokens[1].status).toBe('rejected');
  });

  it('T11: name > 120 chars rejected with invalid name error', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const longName = 'a'.repeat(121);
    const mint = generateTestMint('T11');
    
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: 'TEST11',
      p_name: longName
    });
    
    expect(error).toBeDefined();
    expect(error?.message).toContain('invalid name');
    expect(error?.code).toBe('22023');
    expect(data).toBeNull();
    
    // Verify no row was created
    const { data: checkData, error: checkError } = await serviceSupabase
      .from('creator_tokens')
      .select('*')
      .eq('mint_address', mint)
      .maybeSingle();
    
    expect(checkError).toBeNull();
    expect(checkData).toBeNull();
  });

  it('T12: resubmit caller\'s own PENDING row with same mint updates the row', async () => {
    await signIn(`${tag}_a@example.com`);
    
    const mint = generateTestMint('T12');
    
    // Seed a pending row
    const { data: seedData, error: seedError } = await serviceSupabase
      .from('creator_tokens')
      .insert({
        user_id: creator1.id,
        mint_address: mint,
        ticker: 'OLD12',
        name: 'Old Name',
        status: 'pending',
        source: 'submission'
      })
      .select('*')
      .single();
    
    expect(seedError).toBeNull();
    const originalId = seedData.id;
    
    // Resubmit with same mint but updated data
    const { data, error } = await supabase.rpc('submit_creator_token', {
      p_mint_address: mint,
      p_ticker: 'new12',
      p_name: 'New Name 12'
    });
    
    expect(error).toBeNull();
    expect(data).toBeDefined();
    expect(data.id).toBe(originalId); // same row id
    expect(data.mint_address).toBe(mint);
    expect(data.ticker).toBe('NEW12'); // normalized
    expect(data.name).toBe('New Name 12');
    expect(data.status).toBe('pending');
    
    // Verify exactly one pending row exists for creator 1
    const { count, error: countError } = await serviceSupabase
      .from('creator_tokens')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', creator1.id)
      .eq('status', 'pending');
    
    expect(countError).toBeNull();
    expect(count).toBe(1);
  });

  it('T13: identical same-account retry is idempotent and creates no duplicate token row', async () => {
    await signIn(`${tag}_a@example.com`);

    const mint = generateTestMint('T13');
    const submission = {
      p_mint_address: mint,
      p_ticker: 'RETRY13',
      p_name: 'Idempotent retry token',
    };

    const first = await supabase.rpc('submit_creator_token', submission);
    const retry = await supabase.rpc('submit_creator_token', submission);

    expect(first.error).toBeNull();
    expect(retry.error).toBeNull();
    expect(retry.data.id).toBe(first.data.id);
    expect(retry.data).toMatchObject({
      user_id: creator1.id,
      mint_address: mint,
      ticker: 'RETRY13',
      name: 'Idempotent retry token',
      status: 'pending',
    });

    const { data: rows, error: rowsError } = await serviceSupabase
      .from('creator_tokens')
      .select('id')
      .eq('user_id', creator1.id)
      .eq('mint_address', mint);

    expect(rowsError).toBeNull();
    expect(rows).toEqual([{ id: first.data.id }]);
  });
});
