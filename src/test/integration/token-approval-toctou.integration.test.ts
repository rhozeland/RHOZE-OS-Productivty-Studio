import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Client } from 'pg';
import { getSupabaseTestConfig } from './supabase-test-config';

type TestDbRow = Record<string, unknown>;
interface ProfileRow extends Record<string, unknown> {
  id: number;
  user_id: string;
  token_mint_address: string | null;
  token_ticker: string | null;
  token_mint_address_pending: string | null;
  token_ticker_pending: string | null;
  token_submission_status: 'none' | 'pending' | 'approved' | 'rejected';
  token_submitted_at: string | null;
  token_reviewed_at: string | null;
  token_review_note: string | null;
}
type TestDbTable<Row extends TestDbRow = TestDbRow> = {
  Row: Row;
  Insert: TestDbRow;
  Update: TestDbRow;
  Relationships: [];
};
type ToctouDatabase = {
  public: {
    Tables: Record<string, TestDbTable> & {
      profiles: TestDbTable<ProfileRow>;
      projects: TestDbTable<{ id: string }>;
    };
    Views: Record<string, Pick<TestDbTable, 'Row' | 'Relationships'>>;
    Functions: Record<string, { Args: Record<string, unknown>; Returns: unknown }>;
  };
};
type ToctouClient = SupabaseClient<ToctouDatabase>;

/**
 * Token approval integration tests cover stale-review races, protected fields,
 * and direct-database trust boundaries. They are disabled by default and may
 * target loopback local Supabase or the explicitly allowlisted test project.
 */
const RUN_TAG = `toctou-${Date.now()}`;
const RUN_FLAG = 'RUN_TOKEN_TOCTOU_INTEGRATION';
const testConfig = getSupabaseTestConfig(RUN_FLAG);
const SUPABASE_TEST_URL = testConfig.url;
const SUPABASE_TEST_ANON_KEY = testConfig.anonKey;
const SUPABASE_TEST_SERVICE_ROLE_KEY = testConfig.serviceRoleKey;
const SUPABASE_TEST_DB_URL = process.env.SUPABASE_TEST_DB_URL;
const EXPECTED_TEST_PROJECT_ID = 'rodqmawdrsafmwjeuqjz';
const TEST_ENVIRONMENT = process.env.SUPABASE_TEST_ENVIRONMENT;
const EXPECTED_TEST_API_HOST = `${EXPECTED_TEST_PROJECT_ID}.supabase.co`;
const EXPECTED_TEST_DB_HOST = `db.${EXPECTED_TEST_PROJECT_ID}.supabase.co`;

const isSupabasePoolerHost = (hostname: string) =>
  hostname.toLowerCase().endsWith('.pooler.supabase.com');

const isAllowlistedDedicatedDb = (dbUrl: URL) => {
  const hostname = dbUrl.hostname.toLowerCase();
  const projectQualifiedUsername = decodeURIComponent(dbUrl.username)
    .endsWith(`.${EXPECTED_TEST_PROJECT_ID}`);

  return hostname === EXPECTED_TEST_DB_HOST ||
    (isSupabasePoolerHost(hostname) && projectQualifiedUsername);
};

console.log({
  supabaseUrlLoaded: Boolean(SUPABASE_TEST_URL),
  publishableKeyLoaded: Boolean(SUPABASE_TEST_ANON_KEY),
  serviceRoleLoaded: Boolean(SUPABASE_TEST_SERVICE_ROLE_KEY),
  dbUrlLoaded: Boolean(SUPABASE_TEST_DB_URL),
  integrationEnabled: testConfig.enabled,
});

if (
  testConfig.enabled &&
  TEST_ENVIRONMENT === 'dedicated' &&
  new URL(SUPABASE_TEST_URL).hostname.toLowerCase() !== EXPECTED_TEST_API_HOST
) {
  throw new Error(
    `SAFETY CHECK FAILED: dedicated TOCTOU tests may only target ${EXPECTED_TEST_PROJECT_ID}.`,
  );
}

// Direct-database tests must connect to the same safe target as the Supabase
// API. Local targets are loopback-only; dedicated targets use the allowlisted
// project and its direct database URL.
if (testConfig.enabled && SUPABASE_TEST_DB_URL) {
  let dbUrl: URL;
  try {
    dbUrl = new URL(SUPABASE_TEST_DB_URL);
  } catch {
    throw new Error('SAFETY CHECK FAILED: SUPABASE_TEST_DB_URL must be a valid PostgreSQL URL.');
  }

  const dbHost = dbUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isPostgresUrl = ['postgres:', 'postgresql:'].includes(dbUrl.protocol) && dbUrl.pathname === '/postgres';
  const isLoopbackDb = ['localhost', '127.0.0.1', '::1'].includes(dbHost);
  const allowlistedDedicatedDb = isAllowlistedDedicatedDb(dbUrl);

  if (!isPostgresUrl) {
    throw new Error('SAFETY CHECK FAILED: SUPABASE_TEST_DB_URL must use PostgreSQL and the postgres database.');
  }
  if (TEST_ENVIRONMENT === 'local' && !isLoopbackDb) {
    throw new Error('SAFETY CHECK FAILED: local SUPABASE_TEST_DB_URL must use a loopback host.');
  }
  if (TEST_ENVIRONMENT === 'dedicated' && !allowlistedDedicatedDb) {
    throw new Error(
      `SAFETY CHECK FAILED: dedicated SUPABASE_TEST_DB_URL must point at ${EXPECTED_TEST_PROJECT_ID}.`,
    );
  }
}

const describeIntegration = testConfig.enabled ? describe : describe.skip;

// Boundary tests that use a raw postgres connection run only when
// SUPABASE_TEST_DB_URL is provided; all other tests are unaffected.
const itDb = SUPABASE_TEST_DB_URL ? it : it.skip;

describeIntegration('Creator Token Approval Security Integration Tests', () => {
  // Placeholder credentials keep module collection from throwing when the
  // suite is skipped (no env vars set) — the clients are never used unless
  // every gate above passed.
  // This test exercises hand-written RPC and table shapes that are not part
  // of a generated Database type in this repository.
  const serviceRoleClient: ToctouClient = createClient<ToctouDatabase>(
    SUPABASE_TEST_URL || 'https://placeholder.supabase.co',
    SUPABASE_TEST_SERVICE_ROLE_KEY || 'placeholder-service-role-key',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `toctou-service-${RUN_TAG}`,
      },
    }
  );
  let creatorClient: ToctouClient;
  let adminClient: ToctouClient;
  let creatorUserId: string;
  let adminUserId: string;
  // Projects seeded for the coin_launched fan-out assertions (deleted in afterAll)
  const seededProjectIds: string[] = [];

  // Shared helpers
  async function submitToken(mint: string | null, ticker: string | null): Promise<{
    mint: string | null;
    ticker: string | null;
    submittedAt: string;
    status: ProfileRow['token_submission_status'];
  }> {
    const { data, error } = await creatorClient
      .from('profiles')
      .update({
        token_mint_address: mint,
        token_ticker: ticker,
      })
      .eq('user_id', creatorUserId)
      .select('token_mint_address, token_ticker, token_mint_address_pending, token_ticker_pending, token_submission_status, token_submitted_at')
      .single();

    if (error) throw new Error(`Failed to submit token: ${error.message}`);

    return {
      mint: data.token_mint_address_pending,
      ticker: data.token_ticker_pending,
      submittedAt: data.token_submitted_at!,
      status: data.token_submission_status,
    };
  }

  async function getProfileRow(): Promise<ProfileRow> {
    const { data, error } = await serviceRoleClient
      .from('profiles')
      .select('*')
      .eq('user_id', creatorUserId)
      .single();

    if (error) throw new Error(`Failed to fetch profile: ${error.message}`);
    return data as ProfileRow;
  }

  async function callReview(args: {
    _user_id: string;
    _approve: boolean;
    _note: string | null;
    _expected_mint?: string | null;
    _expected_ticker?: string | null;
    _expected_submitted_at?: string | null;
  }) {
    const result = await adminClient.rpc('review_token_submission', args);
    return result;
  }

  async function seedFanNotificationContext(): Promise<string> {
    // Insert a public project owned by the creator
    const { data: project, error: projectError } = await serviceRoleClient
      .from('projects')
      .insert({
        user_id: creatorUserId,
        title: `Test Project ${RUN_TAG}`,
        status: 'active',
        is_public: true,
        total_budget: 0,
        is_estimate: true,
        currency: 'CAD',
      })
      .select('id')
      .single();

    if (projectError) throw new Error(`Failed to create project: ${projectError.message}`);

    // Add a cheer from the admin user
    const { error: cheerError } = await serviceRoleClient
      .from('project_cheers')
      .insert({
        project_id: project.id,
        user_id: adminUserId,
      });

    if (cheerError) throw new Error(`Failed to create cheer: ${cheerError.message}`);

    seededProjectIds.push(project.id);

    return project.id;
  }

  async function countCoinLaunchedNotifications(): Promise<number> {
    const { count, error } = await serviceRoleClient
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', adminUserId)
      .eq('type', 'coin_launched')
      .eq('link', `/profiles/${creatorUserId}`);

    if (error) throw new Error(`Failed to count notifications: ${error.message}`);
    return count || 0;
  }

  function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function isTransportError(e: unknown): boolean {
    const msg = String(e);
    return msg.includes('fetch failed') || msg.includes('ETIMEDOUT') || msg.includes('network');
  }

  async function resetToCleanSlate() {
    const { error } = await serviceRoleClient
      .from('profiles')
      .update({
        token_submission_status: 'none',
        token_mint_address: null,
        token_ticker: null,
        token_mint_address_pending: null,
        token_ticker_pending: null,
        token_submitted_at: null,
        token_reviewed_at: null,
        token_review_note: null,
      })
      .eq('user_id', creatorUserId);

    if (error) throw new Error(`Failed to reset state: ${error.message}`);
  }

beforeAll(async () => {

  // Create throwaway auth users
  const creatorEmail = `toctou-creator-${RUN_TAG}@test.local`;
  const adminEmail = `toctou-admin-${RUN_TAG}@test.local`;

  // Create creator
  const { data: creatorUser, error: creatorError } =
    await serviceRoleClient.auth.admin.createUser({
      email: creatorEmail,
      password: 'test-password',
      email_confirm: true,
    });

  if (creatorError) {
    throw new Error(
      `Failed to create creator user: ${creatorError.message}`
    );
  }

  if (!creatorUser.user) {
    throw new Error('Creator user was not returned');
  }

  creatorUserId = creatorUser.user.id;

  // Create admin
  const { data: adminUser, error: adminError } =
    await serviceRoleClient.auth.admin.createUser({
      email: adminEmail,
      password: 'test-password',
      email_confirm: true,
    });

  if (adminError) {
    throw new Error(
      `Failed to create admin user: ${adminError.message}`
    );
  }

  if (!adminUser.user) {
    throw new Error('Admin user was not returned');
  }

  adminUserId = adminUser.user.id;

  // Update auto-created profiles

  const RUN_NUM = Date.now().toString().slice(-8);

  const { error: creatorProfileError } = await serviceRoleClient
    .from('profiles')
    .update({
      username: `toctou_c_${RUN_NUM}`,
      display_name: 'TOCTOU Test Creator',
    })
    .eq('user_id', creatorUserId);


  if (creatorProfileError) {
    throw new Error(
      `Failed to update creator profile: ${creatorProfileError.message}`
    );
  }


  const { error: adminProfileError } = await serviceRoleClient
    .from('profiles')
    .update({
      username: `toctou_a_${RUN_NUM}`,
      display_name: 'TOCTOU Test Admin',
    })
    .eq('user_id', adminUserId);


  if (adminProfileError) {
    throw new Error(
      `Failed to update admin profile: ${adminProfileError.message}`
    );
  }

  // Assign admin role
  const { error: roleError } = await serviceRoleClient
    .from('user_roles')
    .insert([
      {
        user_id: adminUserId,
        role: 'admin',
      },
    ]);

  if (roleError) {
    throw new Error(
      `Failed to assign admin role: ${roleError.message}`
    );
  }

  creatorClient = createClient<ToctouDatabase>(
    SUPABASE_TEST_URL!,
    SUPABASE_TEST_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  const { error: creatorSignInError } =
    await creatorClient.auth.signInWithPassword({
      email: creatorEmail,
      password: 'test-password',
    });

  if (creatorSignInError) {
    throw new Error(
      `Failed to sign in creator: ${creatorSignInError.message}`
    );
  }

  adminClient = createClient<ToctouDatabase>(
    SUPABASE_TEST_URL!,
    SUPABASE_TEST_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  const { error: adminSignInError } =
    await adminClient.auth.signInWithPassword({
      email: adminEmail,
      password: 'test-password',
    });

  if (adminSignInError) {
    throw new Error(
      `Failed to sign in admin: ${adminSignInError.message}`
    );
  }

});

  afterAll(async () => {
    // Cleanup: delete notifications for both users (no FK cascade)
    try {
      if (creatorUserId) {
        const { error } = await serviceRoleClient
          .from('notifications')
          .delete()
          .eq('user_id', creatorUserId);
        if (error) console.error('Failed to delete creator notifications:', error);
      }
      if (adminUserId) {
        const { error } = await serviceRoleClient
          .from('notifications')
          .delete()
          .eq('user_id', adminUserId);
        if (error) console.error('Failed to delete admin notifications:', error);
      }
    } catch (error) {
      console.error('Notification cleanup failed:', error);
    }

    // Cleanup: delete seeded projects (cascades to project_cheers)
    try {
      for (const projectId of seededProjectIds) {
        const { error } = await serviceRoleClient
          .from('projects')
          .delete()
          .eq('id', projectId);
        if (error) console.error('Failed to delete seeded project:', error);
      }
    } catch (error) {
      console.error('Project cleanup failed:', error);
    }

    // Cleanup: delete auth users (cascades to profiles and user_roles)
    try {
      if (creatorUserId) {
        await serviceRoleClient.auth.admin.deleteUser(creatorUserId).catch(e => console.error('Failed to delete creator user:', e));
      }
      if (adminUserId) {
        await serviceRoleClient.auth.admin.deleteUser(adminUserId).catch(e => console.error('Failed to delete admin user:', e));
      }
    } catch (error) {
      console.error('Cleanup failed:', error);
    }
  });

it('creator token submission waits for admin approval', async () => { 
    const mintA = `TEST-MINT-AAAA-${RUN_TAG}`;
    const tickerA = `TA-${RUN_TAG}`;

    const { data, error } = await creatorClient
      .from('profiles')
      .update({
        token_mint_address: mintA,
        token_ticker: tickerA,
      })
      .eq('user_id', creatorUserId)
      .select('token_mint_address, token_ticker, token_mint_address_pending, token_ticker_pending, token_submission_status, token_submitted_at')
      .single();

    if (error) throw new Error(`Failed to submit token: ${error.message}`);
    expect(data.token_mint_address).toBeNull(); // Trigger reverts live columns
    expect(data.token_ticker).toBeNull();
    expect(data.token_mint_address_pending).toBe(mintA); // Trigger stashes into pending
    expect(data.token_ticker_pending).toBe(tickerA);
    expect(data.token_submission_status).toBe('pending'); // Trigger sets status
    expect(data.token_submitted_at).not.toBeNull(); // Trigger sets timestamp
  });

  it('creator can replace a token while it is pending', async () => {
    const mintB = `TEST-MINT-BBBB-${RUN_TAG}`;
    const tickerB = `TB-${RUN_TAG}`;

    // First submission
    const { error: firstError } = await creatorClient
      .from('profiles')
      .update({
        token_mint_address: mintB,
        token_ticker: tickerB,
      })
      .eq('user_id', creatorUserId);
    if (firstError) throw new Error(`Failed to submit token: ${firstError.message}`);

    const { data: firstData, error: firstDataError } = await creatorClient
      .from('profiles')
      .select('token_submitted_at')
      .eq('user_id', creatorUserId)
      .single();
    if (firstDataError) throw new Error(`Failed to fetch first submission data: ${firstDataError.message}`);

    // Space the two submissions apart on the wall clock: now() has
    // microsecond precision, so back-to-back writes could land on the
    // same timestamp and make the "bumped" assertion flaky.
    await sleep(25);

    // Second submission
    const { data, error } = await creatorClient
      .from('profiles')
      .update({
        token_mint_address: mintB,
        token_ticker: tickerB,
      })
      .eq('user_id', creatorUserId)
      .select('token_mint_address_pending, token_ticker_pending, token_submission_status, token_submitted_at')
      .single();

    if (error) throw new Error(`Failed to submit token: ${error.message}`);
    expect(data.token_mint_address_pending).toBe(mintB);
    expect(data.token_ticker_pending).toBe(tickerB);
    expect(data.token_submission_status).toBe('pending');
    expect(new Date(data.token_submitted_at!).getTime()).toBeGreaterThan(
      new Date(firstData!.token_submitted_at!).getTime()
  );
});
  it('creator cannot modify protected token review fields', async () => {
  // TASK #109 FIX:
  // Authenticated non-admin creators cannot directly modify protected
  // token approval-state fields. Unauthorized changes are now explicitly
  // rejected by enforce_token_approval (migration 20261108000000).

  await resetToCleanSlate();

  // Create a legitimate pending submission first.
  const captured = await submitToken(
    `TEST-MINT-PROTECTED-${RUN_TAG}`,
    `TP-${RUN_TAG}`,
  );

  // Attempt to directly self-approve.
  const { data, error } = await creatorClient
    .from('profiles')
    .update({
      token_submission_status: 'approved',
    })
    .eq('user_id', creatorUserId)
    .select('token_submission_status')
    .single();

  // Expect explicit rejection (ERRCODE 42501)
  expect(error).toBeDefined();
  expect(error!.message).toContain(  'token approval state cannot be modified directly');

  // Verify via service role that the status is still 'pending'
  const profileRow = await getProfileRow();
  expect(profileRow.token_submission_status).toBe('pending');
  expect(profileRow.token_mint_address_pending).toBe(captured.mint);

  // Attempt to directly replace the pending mint.
  const { data: pendingData, error: pendingError } = await creatorClient
    .from('profiles')
    .update({
      token_mint_address_pending: 'DIRECT-PENDING',
    })
    .eq('user_id', creatorUserId)
    .select('token_mint_address_pending')
    .single();

  // Expect explicit rejection (ERRCODE 42501)
  expect(pendingError).toBeDefined();
  expect(pendingError!.message).toContain(  'token approval state cannot be modified directly');

  // Verify via service role that the pending mint is unchanged
  const updatedProfileRow = await getProfileRow();
  expect(updatedProfileRow.token_mint_address_pending).toBe(captured.mint);

  await resetToCleanSlate();
});

it('admin cannot approve a token that changed after reviewn', async () => {
    // TASK #108 FIX: this documents the protection now in place via migration
    // 20261027034058. The RPC binds the approval to the exact pending values
    // the admin saw; if the creator swapped the submission in between, the
    // approve fails with 'submission_changed'.

    const mintA = `TEST-MINT-AAAA-${RUN_TAG}`;
    const mintB = `TEST-MINT-BBBB-${RUN_TAG}`;

    // (a) Creator submits Token A
    const { error: submitAError } = await creatorClient
      .from('profiles')
      .update({
        token_mint_address: mintA,
        token_ticker: `TA-${RUN_TAG}`,
      })
      .eq('user_id', creatorUserId);
    if (submitAError) throw new Error(`Failed to submit token A: ${submitAError.message}`);

    // (b) Admin fetches pending rows (simulating UI fetch)
   const { data: pendingRows, error: pendingRowsError } = await adminClient
  .from('profiles')
  .select(
    'token_mint_address_pending, token_ticker_pending, token_submitted_at'
  )
  .eq('token_submission_status', 'pending')
  .eq('user_id', creatorUserId)
  .single();
    if (pendingRowsError) throw new Error(`Failed to fetch pending rows: ${pendingRowsError.message}`);

    const capturedPendingMint = pendingRows!.token_mint_address_pending;
    const capturedPendingTicker = pendingRows!.token_ticker_pending;
    const capturedSubmittedAt = pendingRows!.token_submitted_at;

    expect(capturedPendingMint).toBe(mintA);
    expect(capturedPendingTicker).toBe(`TA-${RUN_TAG}`);
    expect(capturedSubmittedAt).not.toBeNull();

    // Snapshot the coin_launched fan-out count before the FAILED approve
    const notificationsBefore = await countCoinLaunchedNotifications();

    // (c) Creator swaps pending to Token B
    const { error: swapError } = await creatorClient
      .from('profiles')
      .update({
        token_mint_address: mintB,
        token_ticker: `TB-${RUN_TAG}`,
      })
      .eq('user_id', creatorUserId);
    if (swapError) throw new Error(`Failed to swap token: ${swapError.message}`);

    // (d) Admin approves WITHOUT refetching
   const { error: rpcError } = await adminClient.rpc(
  'review_token_submission',
  {
    _user_id: creatorUserId,
    _approve: true,
    _note: 'Approved',

    _expected_mint: capturedPendingMint,
    _expected_ticker: capturedPendingTicker,
    _expected_submitted_at: capturedSubmittedAt,
  }
);

expect(rpcError).not.toBeNull();
expect(rpcError?.message).toContain('submission_changed');

// (e) A failed approve must not resolve the submission or fan out notifications
    const notificationsAfter = await countCoinLaunchedNotifications();
    expect(notificationsAfter).toBe(notificationsBefore);

    // Assert approved token differs from what admin reviewed
    const { data: finalData, error: finalDataError } = await serviceRoleClient
      .from('profiles')
      .select('token_mint_address, token_ticker, token_mint_address_pending, token_ticker_pending, token_submission_status, token_review_note')
      .eq('user_id', creatorUserId)
      .single();
    if (finalDataError) throw new Error(`Failed to fetch final data: ${finalDataError.message}`);

  expect(finalData!.token_mint_address).not.toBe(mintB);

  expect(finalData!.token_mint_address_pending).toBe(mintB);

  expect(finalData!.token_ticker_pending).toBe(
    `TB-${RUN_TAG}`
  );

  expect(finalData!.token_submission_status).toBe(
    'pending'
  );

  expect(finalData!.token_review_note).toBeNull(); // no review note written on failure
});
  it('admin can approve an unchanged token submission', async () => {
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-STRICTA-${RUN_TAG}`, `TSA-${RUN_TAG}`);

    const { error } = await callReview({
      _user_id: creatorUserId,
      _approve: true,
      _note: 'Approved',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt, // raw ISO string from the fetch
    });

    expect(error).toBeNull();

    const profile = await getProfileRow();
    expect(profile.token_mint_address).toBe(captured.mint); // live promoted
    expect(profile.token_ticker).toBe(captured.ticker);
    expect(profile.token_mint_address_pending).toBeNull(); // pending cleared
    expect(profile.token_ticker_pending).toBeNull();
    expect(profile.token_submission_status).toBe('approved');
    expect(profile.token_reviewed_at).not.toBeNull();
    expect(profile.token_review_note).toBe('Approved');
  });

  it('admin cannot reject a token that changed after review', async () => {
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-STALEB-${RUN_TAG}`, `TSB-${RUN_TAG}`);

    // Creator swaps the pending submission after the admin captured Token A
    const swapped = await submitToken(`TEST-MINT-SWAPB-${RUN_TAG}`, `TSW-${RUN_TAG}`);

    const { error } = await callReview({
      _user_id: creatorUserId,
      _approve: false,
      _note: 'Stale reject',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    });

    expect(error).not.toBeNull();
    expect(error!.message).toContain('submission_changed');

    const profile = await getProfileRow();
    expect(profile.token_submission_status).toBe('pending'); // submission still pending
    expect(profile.token_mint_address_pending).toBe(swapped.mint); // pending untouched
    expect(profile.token_ticker_pending).toBe(swapped.ticker);
    expect(profile.token_review_note).toBeNull(); // no note written on failure
    expect(profile.token_mint_address).toBeNull(); // live columns untouched
    expect(profile.token_ticker).toBeNull();
  });

  it('admin can reject an unchanged token submission', async () => {
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-STRICTC-${RUN_TAG}`, `TSC-${RUN_TAG}`);

    const { error } = await callReview({
      _user_id: creatorUserId,
      _approve: false,
      _note: 'Rejected',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    });

    expect(error).toBeNull();

    const profile = await getProfileRow();
    expect(profile.token_submission_status).toBe('rejected');
    expect(profile.token_mint_address_pending).toBeNull(); // pending cleared
    expect(profile.token_ticker_pending).toBeNull();
    expect(profile.token_mint_address).toBeNull(); // reject leaves live columns alone
    expect(profile.token_ticker).toBeNull();
    expect(profile.token_reviewed_at).not.toBeNull();
    expect(profile.token_review_note).toBe('Rejected');
  });

  it('an already reviewed submission cannot be approved again', async () => {
    // Deterministic via FOR UPDATE serialization: the second caller blocks on
    // the profile row lock until the first approve commits, then sees
    // status <> 'pending' and raises submission_already_resolved.
    await resetToCleanSlate();

    // Clean notification baseline so the fan-out count is exact
    const { error: cleanupError } = await serviceRoleClient
      .from('notifications')
      .delete()
      .eq('user_id', adminUserId)
      .eq('type', 'coin_launched')
      .eq('link', `/profiles/${creatorUserId}`);
    if (cleanupError) throw new Error(`Failed to clean notifications: ${cleanupError.message}`);

    await seedFanNotificationContext();

    const captured = await submitToken(`TEST-MINT-DOUBLE-${RUN_TAG}`, `TSD-${RUN_TAG}`);

    const countBefore = await countCoinLaunchedNotifications();
    expect(countBefore).toBe(0);

    const reviewArgs = {
      _user_id: creatorUserId,
      _approve: true,
      _note: 'Approved once',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    };

    const first = await callReview(reviewArgs);
    expect(first.error).toBeNull();

    const countAfterFirst = await countCoinLaunchedNotifications();
    expect(countAfterFirst).toBe(1); // 0 -> 1 fan-out on success

    const second = await callReview(reviewArgs);
    expect(second.error).not.toBeNull();
    expect(second.error!.message).toContain('submission_already_resolved');

    // No second fan-out, and the submission is still approved
    expect(await countCoinLaunchedNotifications()).toBe(1);
    const profile = await getProfileRow();
    expect(profile.token_submission_status).toBe('approved');
  });

  it('missing expected values cannot bypass token validation', async () => {
    // (a) A pending submission WITH a mint must not match _expected_mint: null.
    // IS NOT DISTINCT FROM makes NULL equality strict, not a wildcard.
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-NULLW-${RUN_TAG}`, `TNW-${RUN_TAG}`);

    const { error } = await callReview({
      _user_id: creatorUserId,
      _approve: true,
      _note: null,
      _expected_mint: null, // wrong: the pending mint is not NULL
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    });

    expect(error).not.toBeNull();
    expect(error!.message).toContain('submission_changed');
    expect((await getProfileRow()).token_submission_status).toBe('pending');

    // (b) The NULL pending-mint state is reachable via the real trigger path,
    // not artificially: submitting a ticker-only change while the live mint
    // is NULL stashes pending_mint = NULL. Validation must still accept it
    // when the expected values match exactly (NULL == NULL).
    await resetToCleanSlate();
    const tickerOnly = await submitToken(null, 'TA-ONLY');
    expect(tickerOnly.mint).toBeNull();

    const { error: okError } = await callReview({
      _user_id: creatorUserId,
      _approve: true,
      _note: null,
      _expected_mint: tickerOnly.mint, // null
      _expected_ticker: tickerOnly.ticker,
      _expected_submitted_at: tickerOnly.submittedAt,
    });

    expect(okError).toBeNull();

    const profile = await getProfileRow();
    expect(profile.token_ticker).toBe('TA-ONLY'); // live ticker promoted
    expect(profile.token_mint_address).toBeNull(); // live mint stays NULL
    expect(profile.token_mint_address_pending).toBeNull();
    expect(profile.token_submission_status).toBe('approved');
  });

  it('approval fails when the token ticker does not match', async () => {
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-TICK-${RUN_TAG}`, `TT-${RUN_TAG}`);

    const { error } = await callReview({
      _user_id: creatorUserId,
      _approve: true,
      _note: null,
      _expected_mint: captured.mint, // correct
      _expected_ticker: 'WRONG', // stale
      _expected_submitted_at: captured.submittedAt, // correct
    });

    expect(error).not.toBeNull();
    expect(error!.message).toContain('submission_changed');
    expect((await getProfileRow()).token_submission_status).toBe('pending');
  });

  it('approval fails when the submission timestamp does not match', async () => {
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-TIME-${RUN_TAG}`, `TTM-${RUN_TAG}`);

    const { error } = await callReview({
      _user_id: creatorUserId,
      _approve: true,
      _note: null,
      _expected_mint: captured.mint, // correct
      _expected_ticker: captured.ticker, // correct
      _expected_submitted_at: new Date(Date.now() + 60_000).toISOString(), // stale
    });

    expect(error).not.toBeNull();
    expect(error!.message).toContain('submission_changed');
    expect((await getProfileRow()).token_submission_status).toBe('pending');
  });

  it('non-admin users cannot review token submissions', async () => {
    // SECURITY DEFINER still enforces has_role: the RPC rejects callers
    // without the admin role even with perfectly matching expected values.
    await resetToCleanSlate();
    const captured = await submitToken(`TEST-MINT-NONADM-${RUN_TAG}`, `TNA-${RUN_TAG}`);

    const { error } = await creatorClient.rpc('review_token_submission', {
      _user_id: creatorUserId,
      _approve: true,
      _note: 'Self-approve attempt',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    });

    expect(error).not.toBeNull();
    expect(error!.message).toContain('admin only');

    const profile = await getProfileRow();
    expect(profile.token_submission_status).toBe('pending'); // untouched
    expect(profile.token_mint_address_pending).toBe(captured.mint);
    expect(profile.token_ticker_pending).toBe(captured.ticker);
    expect(profile.token_review_note).toBeNull();
  });

  it('anonymous client cannot bypass the approval trigger', async () => {
    // Create a signed-out client with the anon key and NO sign-in
    const anonClient: ToctouClient = createClient<ToctouDatabase>(
      SUPABASE_TEST_URL!,
      SUPABASE_TEST_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    await resetToCleanSlate();
    const captured = await submitToken(
      `TEST-MINT-ANON-${RUN_TAG}`,
      `TA-${RUN_TAG}`,
    );

    // Anonymous client attempts to modify protected fields
    const { error: anonError, data: anonData } = await anonClient
      .from('profiles')
      .update({ token_submission_status: 'approved' })
      .eq('user_id', creatorUserId)
      .select('token_submission_status');

    // With the anon key, RLS ("Users can update own profile" policy) already
    // blocks matching rows, so PostgREST may return zero affected rows without
    // an error. The trigger's explicit claims check (migration 20261108000000)
    // is defense-in-depth: even if a future policy granted anon UPDATE access,
    // the trigger's trusted branch is no longer reachable for anon (claims
    // role='anon'), so the write would fail with 'token approval state cannot
    // be modified directly' rather than silently succeed.

    // Accept both outcomes (error present, or zero rows affected)
    // The key assertion is that the protected fields remain unchanged
    const profileRow = await getProfileRow();
    expect(profileRow.token_submission_status).toBe('pending');
    expect(profileRow.token_mint_address_pending).toBe(captured.mint);

    // If data is returned and non-empty, no row should show 'approved'
    if (anonData && anonData.length > 0) {
      expect(anonData.every(row => row.token_submission_status !== 'approved')).toBe(true);
    }

    await resetToCleanSlate();
  });
// *****************************************************************************
// Regression test for unconditional validation.
//
// A caller that omits the expected submission values must no longer fall back
// to the old unbound approval behavior. The review should fail with
// submission_changed.
// *****************************************************************************
it('token reviews are validated by default', async () => {
  await resetToCleanSlate();

  const capturedA = await submitToken(
    `TEST-MINT-LEGA-${RUN_TAG}`,
    `TLA-${RUN_TAG}`,
  );

  // Creator swaps to Token B after the hypothetical admin captured Token A.
  const capturedB = await submitToken(
    `TEST-MINT-LEGB-${RUN_TAG}`,
    `TLB-${RUN_TAG}`,
  );

  expect(capturedB.mint).not.toBe(capturedA.mint);

  // No expected values are supplied, so this unbound review must fail.
  const { error } = await adminClient.rpc('review_token_submission', {
    _user_id: creatorUserId,
    _approve: true,
    _note: 'Legacy approve',
  });

  expect(error).not.toBeNull();
  expect(error?.message).toContain('submission_changed');

  const profile = await getProfileRow();

  // Token B must remain pending and must NOT be promoted to live.
  expect(profile.token_submission_status).toBe('pending');
  expect(profile.token_mint_address).not.toBe(capturedB.mint);
  expect(profile.token_mint_address_pending).toBe(capturedB.mint);
});

  it('only one admin can approve the same submission', async () => {
    // Deterministic via FOR UPDATE serialization inside the RPC: the losing
    // caller sees status <> 'pending' and gets submission_already_resolved.
    // If this ever flakes from transport errors, move it to a DB-level test.
    await resetToCleanSlate();

    // Clean notification baseline so the fan-out count is exact
    const { error: cleanupError } = await serviceRoleClient
      .from('notifications')
      .delete()
      .eq('user_id', adminUserId)
      .eq('type', 'coin_launched')
      .eq('link', `/profiles/${creatorUserId}`);
    if (cleanupError) throw new Error(`Failed to clean notifications: ${cleanupError.message}`);

    await seedFanNotificationContext();

    const captured = await submitToken(`TEST-MINT-RACE-${RUN_TAG}`, `TRC-${RUN_TAG}`);

    const countBefore = await countCoinLaunchedNotifications();
    expect(countBefore).toBe(0);

    const reviewArgs = {
      _user_id: creatorUserId,
      _approve: true,
      _note: 'Race winner',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    };

    const settled = await Promise.allSettled([
      adminClient.rpc('review_token_submission', reviewArgs),
      adminClient.rpc('review_token_submission', reviewArgs),
    ]);

    const outcomes = settled.map((result) => {
      if (result.status === 'rejected') {
        // A rejected promise means a transport-level failure, not a security
        // assertion — rethrow so the failure is visible as infrastructure noise.
        if (isTransportError(result.reason)) {
          throw new Error(`TRANSPORT ERROR (not a security assertion failure): ${String(result.reason)}`);
        }
        return { error: { message: String(result.reason) } };
      }
      return {
        error: result.value.error ? { message: result.value.error.message } : null,
      };
    });

    const winners = outcomes.filter((o) => o.error === null);
    const losers = outcomes.filter((o) => o.error !== null);

    expect(winners.length).toBe(1);
    expect(losers.length).toBe(1);
    expect(losers[0]!.error!.message).toContain('submission_already_resolved');

    const profile = await getProfileRow();
    expect(profile.token_submission_status).toBe('approved');

    // Exactly one fan-out notification despite two approve attempts
    expect(await countCoinLaunchedNotifications()).toBe(1);
  });

  it('approval and rejection workflows work end to end', async () => {
    // Proves the expected-value-validated path handles the full approve-then-reject lifecycle
    // (live promotion, pending cleared, reviewed_at/note stored, reject never touches live columns).
    const mintC = `TEST-MINT-CCCC-${RUN_TAG}`;
    const tickerC = `TC-${RUN_TAG}`;

    // Fresh submission
    const captured = await submitToken(mintC, tickerC);

    // Admin approves
    const { error: approveError } = await callReview({
      _user_id: creatorUserId,
      _approve: true,
      _note: 'Approved',
      _expected_mint: captured.mint,
      _expected_ticker: captured.ticker,
      _expected_submitted_at: captured.submittedAt,
    });

    expect(approveError).toBeNull();

    const { data: finalRow } = await serviceRoleClient
      .from('profiles')
      .select('*')
      .eq('user_id', creatorUserId)
      .single();
    const finalData = finalRow as unknown as ProfileRow;

    expect(finalData.token_mint_address).toBe(mintC); // Live = submitted
    expect(finalData.token_submission_status).toBe('approved');
    expect(finalData.token_mint_address_pending).toBeNull(); // Pending cleared
    expect(finalData.token_reviewed_at).not.toBeNull(); // Review timestamp set

    // Reject path
    const capturedReject = await submitToken('REJECT-ME', 'RM');

    const { error: rejectError } = await callReview({
      _user_id: creatorUserId,
      _approve: false,
      _note: 'Rejected',
      _expected_mint: capturedReject.mint,
      _expected_ticker: capturedReject.ticker,
      _expected_submitted_at: capturedReject.submittedAt,
    });

    expect(rejectError).toBeNull();

    const { data: rejectRow } = await serviceRoleClient
      .from('profiles')
      .select('*')
      .eq('user_id', creatorUserId)
      .single();
    const rejectData = rejectRow as unknown as ProfileRow;

    expect(rejectData.token_submission_status).toBe('rejected');
    expect(rejectData.token_mint_address).toBe(mintC); // Reject must not touch live columns
    expect(rejectData.token_mint_address_pending).toBeNull(); // Pending cleared
    expect(rejectData.token_review_note).toBe('Rejected'); // Note stored
  });

  // *****************************************************************************
  // P1 Task #109 boundary tests (direct database sessions).
  //
  // Migration 20261108000000 no longer trusts "auth.uid() IS NULL AND no JWT
  // claims". Bypassing the protected-field checks now requires POSITIVE
  // authorization: an admin JWT, verified service_role claims delivered by
  // PostgREST (session_user = 'authenticator'), or an explicit maintenance
  // session (session_user 'postgres' / 'supabase_admin' only, exact matches).
  //
  // These tests need a direct postgres connection string in
  // SUPABASE_TEST_DB_URL and are skipped when it is not set.
  // *****************************************************************************

  async function createProbeRole(adminDb: Client, roleName: string, rolePassword: string) {
    await adminDb.query(`
      CREATE ROLE ${roleName} LOGIN PASSWORD '${rolePassword}';
      GRANT USAGE ON SCHEMA public TO ${roleName};
      GRANT SELECT (user_id, token_submission_status, token_mint_address_pending),
            UPDATE (token_submission_status)
        ON public.profiles TO ${roleName};
      CREATE POLICY ${roleName}_sel ON public.profiles
        FOR SELECT TO ${roleName} USING (true);
      CREATE POLICY ${roleName}_upd ON public.profiles
        FOR UPDATE TO ${roleName} USING (true) WITH CHECK (true);
    `);
  }

  async function assertProbeCanReachProfile(probeDb: Client) {
    const result = await probeDb.query(
      'SELECT user_id, token_submission_status FROM public.profiles WHERE user_id = $1',
      [creatorUserId],
    );
    if (result.rowCount !== 1) {
      throw new Error(
        `TEST SETUP FAILURE: probe role could not reach target profile; expected 1 row, got ${result.rowCount}.`,
      );
    }
    expect(result.rows[0].token_submission_status).toBe('pending');
  }

  async function expectProbeUpdateRejected(probeDb: Client) {
    let rejected = false;
    let rowCount: number | null = null;
    try {
      const result = await probeDb.query(
        'UPDATE public.profiles SET token_submission_status = $1 WHERE user_id = $2 RETURNING user_id',
        ['approved', creatorUserId],
      );
      rowCount = result.rowCount;
    } catch (error) {
      rejected = true;
      const pgError = error as { code?: string; message?: string };
      expect(pgError.code).toBe('42501');
      expect(pgError.message).toContain('token approval state cannot be modified directly');
    }

    if (!rejected && rowCount === 0) {
      throw new Error(
        'TEST SETUP FAILURE: UPDATE matched zero rows; enforce_token_approval was never exercised.',
      );
    }
    expect(rejected).toBe(true);
  }

  async function cleanupProbeRole(
    adminDb: Client,
    probeDb: Client | null,
    adminDbReady: boolean,
    roleName: string,
  ) {
    if (probeDb) await probeDb.end().catch(() => undefined);
    try {
      if (!adminDbReady) return;
      await adminDb.query(`DROP POLICY IF EXISTS ${roleName}_sel ON public.profiles`);
      await adminDb.query(`DROP POLICY IF EXISTS ${roleName}_upd ON public.profiles`);
      await adminDb.query(`
        REVOKE SELECT (user_id, token_submission_status, token_mint_address_pending),
               UPDATE (token_submission_status)
          ON public.profiles FROM ${roleName};
      `);
      await adminDb.query(`REVOKE USAGE ON SCHEMA public FROM ${roleName}`);
      await adminDb.query(`DROP ROLE IF EXISTS ${roleName}`);
    } finally {
      await adminDb.end().catch(() => undefined);
    }
  }

  itDb('direct no-JWT database session cannot bypass the approval trigger', async () => {
    // The probe role has column-level UPDATE privilege plus its own permissive
    // FOR UPDATE policy scoped ONLY to that role, so the row IS reached and
    // fired through enforce_token_approval — the 42501 below comes from the
    // trigger itself, not from RLS. The session has no request.jwt.claims and
    // session_user is the untrusted probe role, so the trigger must reject it.
    // Note: a permissive FOR SELECT policy is also required because an UPDATE
    // with a WHERE clause must satisfy SELECT RLS policies. Row reachability
    // is asserted explicitly below.
    await resetToCleanSlate();
    const captured = await submitToken(
      `TEST-MINT-DBPROBE-${RUN_TAG}`,
      `TDP-${RUN_TAG}`,
    );

    const roleName = 'tbp_' + RUN_TAG.replace(/[^a-zA-Z0-9]/g, '');
    const rolePassword = 'tbp-pw-' + RUN_TAG;
    // Defensive: both values are interpolated into SQL literals below.
    if (!/^[a-zA-Z0-9_]+$/.test(roleName) || !/^[a-zA-Z0-9-]+$/.test(rolePassword)) {
      throw new Error('unexpected character in probe role name or password');
    }

    const adminDb = new Client({ connectionString: SUPABASE_TEST_DB_URL });
    let probeDb: Client | null = null;
    let adminDbReady = false;

    try {
      await adminDb.connect();
      adminDbReady = true;
      await createProbeRole(adminDb, roleName, rolePassword);

      const probeUrl = new URL(SUPABASE_TEST_DB_URL);
      probeUrl.username = isSupabasePoolerHost(probeUrl.hostname)
        ? `${roleName}.${EXPECTED_TEST_PROJECT_ID}`
        : roleName;
      probeUrl.password = rolePassword;
      probeDb = new Client({ connectionString: probeUrl.toString() });
      await probeDb.connect();

      const identity = await probeDb.query('SELECT current_user, session_user');
      if (
        identity.rows[0].session_user !== roleName ||
        identity.rows[0].current_user !== roleName
      ) {
        throw new Error(
          `TEST SETUP FAILURE: DBPROBE connected as current_user=${identity.rows[0].current_user}, ` +
          `session_user=${identity.rows[0].session_user}; expected ${roleName}.`,
        );
      }
      await assertProbeCanReachProfile(probeDb);


      // The row is provably reachable; the BEFORE UPDATE trigger must now run
      // and reject the mutation with ERRCODE 42501.
      await expectProbeUpdateRejected(probeDb);

      // Protected state must be unchanged.
      const profileRow = await getProfileRow();
      expect(profileRow.token_submission_status).toBe('pending');
      expect(profileRow.token_mint_address_pending).toBe(captured.mint);
    } finally {
      await cleanupProbeRole(adminDb, probeDb, adminDbReady, roleName);
    }
  });

  itDb('trusted maintenance session can still write protected fields', async () => {
    // Positive bypass test: the postgres admin connection (session_user =
    // 'postgres') is an explicitly trusted maintenance context.
    // The service-role HTTP bypass is exercised on every test above via
    // resetToCleanSlate()/serviceRoleClient.
    await resetToCleanSlate();
    await submitToken(`TEST-MINT-DBMAINT-${RUN_TAG}`, `TDM-${RUN_TAG}`);

    const adminDb = new Client({ connectionString: SUPABASE_TEST_DB_URL });
    try {
      await adminDb.connect();
      await adminDb.query(
        `UPDATE public.profiles
         SET token_submission_status = 'none',
             token_mint_address_pending = NULL,
             token_ticker_pending = NULL,
             token_submitted_at = NULL,
             token_reviewed_at = NULL,
             token_review_note = NULL
         WHERE user_id = $1`,
        [creatorUserId],
      );

      const profileRow = await getProfileRow();
      expect(profileRow.token_submission_status).toBe('none');
      expect(profileRow.token_mint_address_pending).toBeNull();
      expect(profileRow.token_ticker_pending).toBeNull();
      expect(profileRow.token_submitted_at).toBeNull();
      expect(profileRow.token_reviewed_at).toBeNull();
      expect(profileRow.token_review_note).toBeNull();
    } finally {
      await adminDb.end().catch(() => undefined);
    }
  });
});
