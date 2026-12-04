import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import {
  createVerifiedCreatorWalletFixture,
  type VerifiedCreatorWalletFixture,
} from './helpers/creator-token-proof-fixture';

const RUN_FLAG = 'RUN_SET_PRIMARY_TOKEN_INTEGRATION';
const SUPABASE_TEST_URL = process.env.SUPABASE_TEST_URL ?? '';
const SUPABASE_TEST_ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY ?? '';
const SUPABASE_TEST_SERVICE_ROLE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? '';
const SUPABASE_TEST_DB_URL = process.env.SUPABASE_TEST_DB_URL ?? '';
const OPTED_IN = process.env[RUN_FLAG] === '1';
const isLoopbackEndpoint = (value: string, protocols: string[]) => {
    try {
        const endpoint = new URL(value);
        return protocols.includes(endpoint.protocol) &&
            ['localhost', '127.0.0.1', '::1'].includes(endpoint.hostname.replace(/^\[|\]$/g, '').toLowerCase());
    } catch {
        return false;
    }
};
if (OPTED_IN && (
    !isLoopbackEndpoint(SUPABASE_TEST_URL, ['http:', 'https:']) ||
    !isLoopbackEndpoint(SUPABASE_TEST_DB_URL, ['postgres:', 'postgresql:'])
)) {
    throw new Error(`${RUN_FLAG}=1 requires loopback local Supabase API and database targets.`);
}
const ENABLED = OPTED_IN && Boolean(
    SUPABASE_TEST_URL && SUPABASE_TEST_ANON_KEY && SUPABASE_TEST_SERVICE_ROLE_KEY && SUPABASE_TEST_DB_URL,
);
const describeIntegration = ENABLED ? describe : describe.skip;

describeIntegration('Set Primary Creator Token Integration Tests', () => {
    let adminClient: ReturnType<typeof createClient>;
    let pgPool: Pool;

    let creatorAClient: ReturnType<typeof createClient>;
    let creatorBClient: ReturnType<typeof createClient>;

    let creatorAId: string;
    let creatorBId: string;
    let creatorAWalletProof: VerifiedCreatorWalletFixture;
    let creatorBWalletProof: VerifiedCreatorWalletFixture;

    let tokenA1Id: string; // Approved 'submission' token, initially primary
    let tokenBId: string;  // Approved 'submission' token, initially not primary
    let tokenPendingId: string; // Pending token
    let tokenRejectedId: string; // Rejected token
    let tokenSimulatedId: string; // Approved but simulated token
    let tokenBackfillId: string; // Approved 'backfill' token for Creator B

    let creatorBTokenId: string; // Approved 'submission' token for Creator B

    const RUN_TAG = `set-primary-test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const password = `Tt!${crypto.randomUUID()}`;

    beforeAll(async () => {
        adminClient = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY, {
            db: { schema: 'public' },
        });
        pgPool = new Pool({ connectionString: SUPABASE_TEST_DB_URL });

        // Create Creator A
        const { data: creatorA, error: creatorAError } = await adminClient.auth.admin.createUser({
            email: `${RUN_TAG}_creator_a@example.com`,
            password,
            email_confirm: true,
        });
        if (creatorAError) throw creatorAError;
        creatorAId = creatorA.user.id;

        // Create Creator B
        const { data: creatorB, error: creatorBError } = await adminClient.auth.admin.createUser({
            email: `${RUN_TAG}_creator_b@example.com`,
            password,
            email_confirm: true,
        });
        if (creatorBError) throw creatorBError;
        creatorBId = creatorB.user.id;

        creatorAWalletProof = await createVerifiedCreatorWalletFixture({
            serviceClient: adminClient,
            pgPool,
            userId: creatorAId,
        });
        creatorBWalletProof = await createVerifiedCreatorWalletFixture({
            serviceClient: adminClient,
            pgPool,
            userId: creatorBId,
        });

        // Verify handle_new_user auto-created profiles
        const { data: profileA, error: profileAError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('user_id', creatorAId)
            .maybeSingle();
        if (profileAError || !profileA) throw new Error('Profile for Creator A not auto-created');

        const { data: profileB, error: profileBError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('user_id', creatorBId)
            .maybeSingle();
        if (profileBError || !profileB) throw new Error('Profile for Creator B not auto-created');

        // Sign in Creator A
        creatorAClient = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, {
            db: { schema: 'public' },
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: creatorASignIn, error: creatorASignInError } = await creatorAClient.auth.signInWithPassword({
            email: `${RUN_TAG}_creator_a@example.com`,
            password,
        });
        if (creatorASignInError) throw creatorASignInError;

        // Sign in Creator B
        creatorBClient = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, {
            db: { schema: 'public' },
            auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: creatorBSignIn, error: creatorBSignInError } = await creatorBClient.auth.signInWithPassword({
            email: `${RUN_TAG}_creator_b@example.com`,
            password,
        });
        if (creatorBSignInError) throw creatorBSignInError;

        const seedPendingToken = async (userId: string, mint: string, ticker: string, name: string, source = 'submission') => {
            const { data, error } = await adminClient
                .from('creator_tokens')
                .insert({ user_id: userId, mint_address: mint, ticker, name, status: 'pending', source, is_primary: false })
                .select('id')
                .single();
            if (error) throw error;
            return data.id as string;
        };

        // Eligible approved fixtures are created through the Task156 proof path.
        tokenA1Id = await seedPendingToken(creatorAId, `${RUN_TAG}_mint_a1`, 'A1', 'Token A1');
        await creatorAWalletProof.approve(tokenA1Id);
        tokenBId = await seedPendingToken(creatorAId, `${RUN_TAG}_mint_b`, 'B', 'Token B');
        await creatorAWalletProof.approve(tokenBId);

        tokenPendingId = await seedPendingToken(creatorAId, `${RUN_TAG}_mint_pending`, 'PEND', 'Token Pending');

        tokenRejectedId = await seedPendingToken(creatorAId, `${RUN_TAG}_mint_rejected`, 'REJ', 'Token Rejected');
        const { error: rejectFixtureError } = await adminClient
            .from('creator_tokens')
            .update({ status: 'rejected', reject_reason: 'pre-existing rejected selection fixture' })
            .eq('id', tokenRejectedId);
        if (rejectFixtureError) throw rejectFixtureError;

        // Model a pre-Task156 legacy simulated row. Historical approved rows
        // remain readable, but the source guard must still prevent selection.
        const simulatedSeed = await pgPool.query(
            `INSERT INTO public.creator_tokens
               (user_id, mint_address, ticker, name, status, source, is_primary)
             VALUES ($1, $2, 'SIM', 'Token Simulated', 'approved', 'simulated', false)
             RETURNING id`,
            [creatorAId, `${RUN_TAG}_mint_simulated`],
        );
        tokenSimulatedId = simulatedSeed.rows[0].id as string;

        tokenBackfillId = await seedPendingToken(creatorBId, `${RUN_TAG}_mint_backfill`, 'BF', 'Token Backfill', 'backfill');
        await creatorBWalletProof.approve(tokenBackfillId);

        creatorBTokenId = await seedPendingToken(creatorBId, `${RUN_TAG}_mint_creator_b`, 'CB', 'Token Creator B');
        await creatorBWalletProof.approve(creatorBTokenId);
    }, 60000);

    afterAll(async () => {
        // Cleanup: Delete all test data
        const cleanupErrors: Error[] = [];

        try {
            try { await creatorAWalletProof?.cleanup(); }
            catch (error) { cleanupErrors.push(error as Error); }
            try { await creatorBWalletProof?.cleanup(); }
            catch (error) { cleanupErrors.push(error as Error); }

        // Delete creator_tokens rows
        if (creatorAId && creatorBId) {
            const { error: tokensError } = await adminClient
                .from('creator_tokens')
                .delete()
                .or(`mint_address.like.%${RUN_TAG}%`);
            if (tokensError) cleanupErrors.push(tokensError);
        }

        // Delete profiles
        if (creatorAId || creatorBId) {
            const { error: profilesError } = await adminClient
                .from('profiles')
                .delete()
                .or(`user_id.eq.${creatorAId},user_id.eq.${creatorBId}`);
            if (profilesError) cleanupErrors.push(profilesError);
        }

        // Delete auth users
        if (creatorAId) {
            const { error: authError } = await adminClient.auth.admin.deleteUser(creatorAId);
            if (authError) cleanupErrors.push(authError);
        }

        if (creatorBId) {
            const { error: authErrorB } = await adminClient.auth.admin.deleteUser(creatorBId);
            if (authErrorB) cleanupErrors.push(authErrorB);
        }

            if (cleanupErrors.length > 0) {
                throw new Error(`Cleanup failed: ${cleanupErrors.map(e => e.message).join(', ')}`);
            }
        } finally {
            await pgPool.end();
        }
    }, 30000);

    it('T1: Switch primary token from A1 to B', async () => {
        const { error } = await creatorAClient.rpc('set_primary_creator_token', { p_token_id: tokenBId });
        expect(error).toBeNull();

        // Verify token B is now primary
        const { data: tokenB, error: tokenBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBId)
            .single();
        expect(tokenBError).toBeNull();
        expect(tokenB).toBeDefined();
        expect(tokenB.is_primary).toBe(true);
        expect(tokenB.status).toBe('approved');

        // Verify token A1 is no longer primary
        const { data: tokenA1, error: tokenA1Error } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenA1Id)
            .single();
        expect(tokenA1Error).toBeNull();
        expect(tokenA1).toBeDefined();
        expect(tokenA1.is_primary).toBe(false);

        // Verify no other tokens are primary for Creator A
        const { data: otherPrimaryTokens, error: otherPrimaryTokensError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('user_id', creatorAId)
            .eq('is_primary', true);
        expect(otherPrimaryTokensError).toBeNull();
        expect(otherPrimaryTokens).toHaveLength(1);
        expect(otherPrimaryTokens[0].id).toBe(tokenBId);

        // Verify profile mirror
        const { data: profile, error: profileError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('user_id', creatorAId)
            .single();
        expect(profileError).toBeNull();
        expect(profile).toBeDefined();
        expect(profile.token_mint_address).toBe(`${RUN_TAG}_mint_b`);
        expect(profile.token_ticker).toBe('B');
    });

    it('T2: Idempotency - re-select already primary token B', async () => {
        const { error } = await creatorAClient.rpc('set_primary_creator_token', { p_token_id: tokenBId });
        expect(error).toBeNull();

        // Verify token B is still primary
        const { data: tokenB, error: tokenBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBId)
            .single();
        expect(tokenBError).toBeNull();
        expect(tokenB).toBeDefined();
        expect(tokenB.is_primary).toBe(true);

        // Verify no other tokens are primary for Creator A
        const { data: otherPrimaryTokens, error: otherPrimaryTokensError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('user_id', creatorAId)
            .eq('is_primary', true);
        expect(otherPrimaryTokensError).toBeNull();
        expect(otherPrimaryTokens).toHaveLength(1);
        expect(otherPrimaryTokens[0].id).toBe(tokenBId);

        // Verify profile mirror is unchanged
        const { data: profile, error: profileError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('user_id', creatorAId)
            .single();
        expect(profileError).toBeNull();
        expect(profile).toBeDefined();
        expect(profile.token_mint_address).toBe(`${RUN_TAG}_mint_b`);
        expect(profile.token_ticker).toBe('B');
    });

    it('T3: Reject pending token', async () => {
        const { error } = await creatorAClient.rpc('set_primary_creator_token', { p_token_id: tokenPendingId });
        expect(error).toBeDefined();
        expect(error.message).toContain('Token must be approved');

        // Verify token B is still primary
        const { data: tokenB, error: tokenBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBId)
            .single();
        expect(tokenBError).toBeNull();
        expect(tokenB).toBeDefined();
        expect(tokenB.is_primary).toBe(true);

        // Verify pending token is still not primary
        const { data: tokenPending, error: tokenPendingError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenPendingId)
            .single();
        expect(tokenPendingError).toBeNull();
        expect(tokenPending).toBeDefined();
        expect(tokenPending.is_primary).toBe(false);
    });

    it('T4: Reject rejected token', async () => {
        const { error } = await creatorAClient.rpc('set_primary_creator_token', { p_token_id: tokenRejectedId });
        expect(error).toBeDefined();
        expect(error.message).toContain('Token must be approved');

        // Verify token B is still primary
        const { data: tokenB, error: tokenBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBId)
            .single();
        expect(tokenBError).toBeNull();
        expect(tokenB).toBeDefined();
        expect(tokenB.is_primary).toBe(true);

        // Verify rejected token is still not primary
        const { data: tokenRejected, error: tokenRejectedError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenRejectedId)
            .single();
        expect(tokenRejectedError).toBeNull();
        expect(tokenRejected).toBeDefined();
        expect(tokenRejected.is_primary).toBe(false);
    });

    it('T5: Reject simulated token', async () => {
        const { error } = await creatorAClient.rpc('set_primary_creator_token', { p_token_id: tokenSimulatedId });
        expect(error).toBeDefined();
        expect(error.message).toContain('Simulated or quarantined tokens cannot become primary');

        // Verify token B is still primary
        const { data: tokenB, error: tokenBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBId)
            .single();
        expect(tokenBError).toBeNull();
        expect(tokenB).toBeDefined();
        expect(tokenB.is_primary).toBe(true);

        // Verify simulated token is still not primary
        const { data: tokenSimulated, error: tokenSimulatedError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenSimulatedId)
            .single();
        expect(tokenSimulatedError).toBeNull();
        expect(tokenSimulated).toBeDefined();
        expect(tokenSimulated.is_primary).toBe(false);
    });

    it('T6: Reject another user\'s token', async () => {
        const { error } = await creatorBClient.rpc('set_primary_creator_token', { p_token_id: tokenBId });
        expect(error).toBeDefined();
        expect(error.message).toContain('Token not found or not owned');

        // Verify token B is still primary for Creator A
        const { data: tokenB, error: tokenBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBId)
            .single();
        expect(tokenBError).toBeNull();
        expect(tokenB).toBeDefined();
        expect(tokenB.is_primary).toBe(true);

        // Creator B's existing proof-approved primary remains unchanged; the
        // foreign selection attempt neither changes nor clears that association.
        const { data: creatorBPrimaryTokens, error: creatorBPrimaryTokensError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('user_id', creatorBId)
            .eq('is_primary', true);
        expect(creatorBPrimaryTokensError).toBeNull();
        expect(creatorBPrimaryTokens).toHaveLength(1);
        expect(creatorBPrimaryTokens[0].id).toBe(tokenBackfillId);

        const { data: creatorBProfile, error: creatorBProfileError } = await adminClient
            .from('profiles')
            .select('token_mint_address,token_ticker')
            .eq('user_id', creatorBId)
            .single();
        expect(creatorBProfileError).toBeNull();
        expect(creatorBProfile).toMatchObject({
            token_mint_address: `${RUN_TAG}_mint_backfill`,
            token_ticker: 'BF',
        });
    });

    it('T7: Final mirror assertion', async () => {
        // Verify profile mirror matches the primary token
        const { data: profile, error: profileError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('user_id', creatorAId)
            .single();
        expect(profileError).toBeNull();
        expect(profile).toBeDefined();
        expect(profile.token_mint_address).toBe(`${RUN_TAG}_mint_b`);
        expect(profile.token_ticker).toBe('B');
    });

    it('T8: Exactly-one-primary invariant', async () => {
        // Verify exactly one primary token for Creator A
        const { data: primaryTokens, error: primaryTokensError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('user_id', creatorAId)
            .eq('is_primary', true);
        expect(primaryTokensError).toBeNull();
        expect(primaryTokens).toHaveLength(1);
        expect(primaryTokens[0].id).toBe(tokenBId);
    });

    it('T9: Anon client calling the RPC', async () => {
        const anonClient = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, {
            db: { schema: 'public' },
        });
        const { error } = await anonClient.rpc('set_primary_creator_token', { p_token_id: tokenBId });
        expect(error).toBeDefined();
        expect(error.message).toContain('permission denied');
    });

    it('T10: Non-existent token UUID', async () => {
        const nonExistentTokenId = crypto.randomUUID();
        const { error } = await creatorAClient.rpc('set_primary_creator_token', { p_token_id: nonExistentTokenId });
        expect(error).toBeDefined();
        expect(error.message).toContain('Token not found or not owned');
    });

    it('T11: Promote a backfill token for Creator B', async () => {
        const { error } = await creatorBClient.rpc('set_primary_creator_token', { p_token_id: tokenBackfillId });
        expect(error).toBeNull();

        // Verify tokenBackfill is now primary
        const { data: tokenBackfill, error: tokenBackfillError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('id', tokenBackfillId)
            .single();
        expect(tokenBackfillError).toBeNull();
        expect(tokenBackfill).toBeDefined();
        expect(tokenBackfill.is_primary).toBe(true);
        expect(tokenBackfill.status).toBe('approved');

        // Verify exactly one primary token for Creator B
        const { data: primaryTokensB, error: primaryTokensBError } = await adminClient
            .from('creator_tokens')
            .select('*')
            .eq('user_id', creatorBId)
            .eq('is_primary', true);
        expect(primaryTokensBError).toBeNull();
        expect(primaryTokensB).toHaveLength(1);
        expect(primaryTokensB[0].id).toBe(tokenBackfillId);

        // Verify profile mirror
        const { data: profileB, error: profileBError } = await adminClient
            .from('profiles')
            .select('*')
            .eq('user_id', creatorBId)
            .single();
        expect(profileBError).toBeNull();
        expect(profileB).toBeDefined();
        expect(profileB.token_mint_address).toBe(`${RUN_TAG}_mint_backfill`);
        expect(profileB.token_ticker).toBe('BF');
    });
});
