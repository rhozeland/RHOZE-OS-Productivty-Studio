import { describe, it, beforeAll, afterAll, expect } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import { randomBytes } from 'crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Environment check
const RUN_INTEGRATION = process.env.RUN_CREATOR_TOKEN_2B_MIGRATION_INTEGRATION === '1';
const SUPABASE_TEST_URL = process.env.SUPABASE_TEST_URL;
const SUPABASE_TEST_ANON_KEY = process.env.SUPABASE_TEST_ANON_KEY;
const SUPABASE_TEST_SERVICE_ROLE_KEY = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const SUPABASE_TEST_DB_URL = process.env.SUPABASE_TEST_DB_URL;

if (!RUN_INTEGRATION || !SUPABASE_TEST_URL || !SUPABASE_TEST_ANON_KEY || !SUPABASE_TEST_SERVICE_ROLE_KEY || !SUPABASE_TEST_DB_URL) {
    describe.skip('Creator Token 2B Migration Integration Tests', () => {
        it('skipped due to missing environment variables', () => {});
    });
} else {
    describe('Creator Token 2B Migration Integration Tests', () => {
        const supabaseAdmin = createClient(SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY, {
            db: { schema: 'public' },
        });
        const pgPool = new Pool({ connectionString: SUPABASE_TEST_DB_URL });
        const testTag = `test-${Date.now()}`;
        // ALL pending profiles rows on every run — so every mint is used at most
        // Duplicate mint addresses are allowed across different creators while
        // pending/rejected. Only approved mint ownership is globally exclusive.
        // Each test uses dedicated users/mints to avoid cross-test contamination.
        // once across the whole suite and every test that seeds a pending profile
        // gets its own dedicated creator user (no cross-test contamination).
        const mints: string[] = [];
        const creators: { id: string; email: string }[] = [];
        const adminEmail = `${testTag}-admin@example.com`;
        let adminId: string | null = null;

        // Helper to generate a base58-safe mint (43 chars, no RHOZE suffix)
        const genMint = (): string => {
            const bytes = randomBytes(43);
            const base58Chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
            let mint = '';
            for (let i = 0; i < bytes.length; i++) {
                mint += base58Chars[bytes[i] % base58Chars.length];
            }
            return mint;
        };

        // Generate a fresh mint and register it for afterAll cleanup
        const newMint = (): string => {
            const mint = genMint();
            mints.push(mint);
            return mint;
        };

        // Helper to create a user with optional admin role
        const mkUser = async (label: string, isAdmin = false) => {
            const email = `${testTag}-${label}@example.com`;
            const { data: { user }, error } = await supabaseAdmin.auth.admin.createUser({
                email,
                password: 'password',
                email_confirm: true,
            });
            if (error) throw error;
            if (!user) throw new Error('User creation failed');

            // Assign admin role via pg only when explicitly requested
            if (isAdmin) {
                await pgPool.query(
                    `INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin') ON CONFLICT (user_id, role) DO NOTHING`,
                    [user.id]
                );
            }

            // Ensure profile exists and fix username
           await pgPool.query(
  `
  INSERT INTO public.profiles (user_id, username)
  VALUES ($1, $2)
  ON CONFLICT (user_id)
  DO UPDATE SET username = EXCLUDED.username
  `,
  [user.id, `user_${label}`]
);

            return { id: user.id, email };
        };

        // Helper for time comparison with millisecond tolerance
        const withinMs = (a: unknown, b: unknown, ms = 60_000) => {
            return Math.abs(new Date(a as string | Date).getTime() - new Date(b as string | Date).getTime()) < ms;
        };

        // Seed a legacy pending profile row (token_submitted_at defaults to NULL)
        const seedPendingProfile = async (
            userId: string,
            mint: string | null,
            ticker: string | null,
            status = 'pending',
            submittedAt: Date | null = null,
        ) => {
            const result = await pgPool.query(
                `UPDATE public.profiles SET
                 token_mint_address_pending = $1,
                 token_ticker_pending = $2,
                 token_submission_status = $3,
                 token_submitted_at = $4
                 WHERE user_id = $5`,
                [mint, ticker, status, submittedAt, userId]
            );
            if (result.rowCount !== 1) {
                throw new Error(`seedPendingProfile updated ${result.rowCount} rows for user ${userId} (expected 1)`);
            }
        };

        // Run the migration via the parameterized signature and return its summary row
        const runMigration = async (dryRun = false) => {
            const { rows } = await pgPool.query(
                `SELECT * FROM public.migrate_legacy_pending_tokens($1)`,
                [dryRun]
            );
            return rows;
        };

        // Sign in as the dedicated admin and return an anon-key client bearing
        // the admin JWT (review_creator_token is admin-only).
        const signInAdmin = async () => {
            const { data: { session }, error: authError } = await supabaseAdmin.auth.signInWithPassword({
                email: adminEmail,
                password: 'password',
            });
            if (authError) throw authError;
            return createClient(SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, {
                global: { headers: { Authorization: `Bearer ${session?.access_token}` } },
            });
        };

        beforeAll(async () => {
            // Generate more mints than tests so no mint is ever reused
            for (let i = 0; i < 20; i++) {
                newMint();
            }

            // One dedicated admin (review_creator_token requires an admin JWT)
            const admin = await mkUser('admin', true);
            adminId = admin.id;

            // Dedicated creator users — one (or more) per test that seeds a profile
            for (let i = 0; i < 24; i++) {
                creators.push(await mkUser(`creator${i}`));
            }

            // Ensure the migration function exists
            const { rows } = await pgPool.query(
                `SELECT 1 FROM pg_proc WHERE proname = 'migrate_legacy_pending_tokens'`
            );
            if (rows.length === 0) {
                // Apply the migration SQL
                const migrationSQL = readFileSync(join(process.cwd(), 'supabase', 'migrations', '20261202120000_migrate_legacy_pending_tokens.sql'), 'utf8');
                await pgPool.query(migrationSQL);
                // Notify pgrst to reload schema
                await pgPool.query(`NOTIFY pgrst, 'reload schema'`);
            }
        }, 60_000);

        afterAll(async () => {
            try {
                const allUserIds = [...creators.map((c) => c.id), ...(adminId ? [adminId] : [])];

                // Delete creator_tokens rows for ALL mints used by the suite
                if (mints.length > 0) {
                    await pgPool.query(
                        `DELETE FROM public.creator_tokens WHERE mint_address = ANY($1)`,
                        [mints]
                    );
                }

                // Reset ALL test users' profiles token_* columns (pending AND mirrored)
                for (const userId of allUserIds) {
                    await pgPool.query(
                        `UPDATE public.profiles SET
                         token_mint_address = NULL,
                         token_ticker = NULL,
                         token_mint_address_pending = NULL,
                         token_ticker_pending = NULL,
                         token_submission_status = 'none',
                         token_submitted_at = NULL,
                         token_reviewed_at = NULL,
                         token_review_note = NULL
                         WHERE user_id = $1`,
                        [userId]
                    );
                }

                // Delete all auth users (creators + admin)
                for (const userId of allUserIds) {
                    await supabaseAdmin.auth.admin.deleteUser(userId);
                }
            } finally {
                await pgPool.end();
            }
        }, 60_000);

        it('normal migration: legacy pending profile → creator_tokens row with correct fields', async () => {
            const user = creators[0];
            const mint = mints[0];
            const ticker = 'TEST';
            const submittedAt = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, ticker, 'pending', submittedAt);

            // Run migration
            await runMigration();

            // Verify creator_tokens row
            const { rows: tokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(tokenRows.length).toBe(1);
            const token = tokenRows[0];
            expect(token.user_id).toBe(user.id);
            expect(token.mint_address).toBe(mint);
            expect(token.ticker).toBe(ticker);
            expect(token.name).toBeNull();
            expect(token.status).toBe('pending');
            expect(token.source).toBe('backfill');
            expect(token.is_primary).toBe(false);
            expect(token.approved_at).toBeNull();
            expect(token.approved_by).toBeNull();
            expect(token.reject_reason).toBeNull();
            expect(withinMs(token.created_at, submittedAt, 1000)).toBe(true);
            expect(withinMs(token.updated_at, submittedAt, 1000)).toBe(true);
        });

        it('ownership: migrated row user_id equals legacy profile user_id', async () => {
            const user1 = creators[1];
            const user2 = creators[2];
            const mint1 = mints[1];
            const mint2 = mints[2];

            // Seed pending rows for both users
            await seedPendingProfile(user1.id, mint1, 'TEST1');
            await seedPendingProfile(user2.id, mint2, 'TEST2');

            // Run migration
            await runMigration();

            // Verify ownership
            const { rows: tokenRows } = await pgPool.query(
                `SELECT user_id, mint_address FROM public.creator_tokens WHERE mint_address IN ($1, $2)`,
                [mint1, mint2]
            );
            expect(tokenRows.length).toBe(2);
            const token1 = tokenRows.find((t: any) => t.mint_address === mint1);
            const token2 = tokenRows.find((t: any) => t.mint_address === mint2);
            expect(token1.user_id).toBe(user1.id);
            expect(token2.user_id).toBe(user2.id);
        });

        it('pending status: migrated row status is exactly "pending" and not primary', async () => {
            const user = creators[3];
            const mint = mints[3];

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, 'TEST');

            // Run migration
            await runMigration();

            // Verify status and is_primary
            const { rows } = await pgPool.query(
                `SELECT status, is_primary FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(rows.length).toBe(1);
            expect(rows[0].status).toBe('pending');
            expect(rows[0].is_primary).toBe(false);
        });

        it('existing creator_tokens record: already_migrated counted, no duplicate', async () => {
            const user = creators[4];
            const mint = mints[4];

            // Insert an existing pending creator_tokens row
            await pgPool.query(
                `INSERT INTO public.creator_tokens (
                    user_id, mint_address, ticker, name, is_primary, status, source, created_at, updated_at
                ) VALUES (
                    $1, $2, 'TEST', NULL, false, 'pending', 'submission', now(), now()
                )`,
                [user.id, mint]
            );

            // Seed legacy pending row for the same user+mint
            await seedPendingProfile(user.id, mint, 'TEST');

            // Run migration
            const summary = (await runMigration())[0];

            // Verify already_migrated count and no duplicate
            expect(Number(summary.already_migrated)).toBeGreaterThanOrEqual(1);

            const { rows: tokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(tokenRows.length).toBe(1);
        });

        it('idempotency: second run reports migrated=0, already_migrated=N, row count unchanged', async () => {
            const user = creators[5];
            const mint = mints[5];

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, 'TEST');

            // First run
            await runMigration();
            const { rows: firstCount } = await pgPool.query(
                `SELECT COUNT(*) FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );

            // Second run
            const summary = (await runMigration())[0];

            // Verify idempotency
            expect(Number(summary.migrated)).toBe(0);

            expect(Number(summary.already_migrated)).toBeGreaterThanOrEqual(1);
            const { rows: secondCount } = await pgPool.query(
                `SELECT COUNT(*) FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(secondCount[0].count).toBe(firstCount[0].count);
        });

        it('approved/rejected legacy data not migrated', async () => {
            const user = creators[6];
            const approvedMint = mints[6];
            const rejectedMint = mints[7];

            // Seed approved and rejected rows (final profile state: rejected)
            await seedPendingProfile(user.id, approvedMint, 'TEST', 'approved');
            await seedPendingProfile(user.id, rejectedMint, 'TEST', 'rejected');

            // Run migration
            await runMigration();

            // Verify no rows created for approved/rejected
            const { rows: tokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address IN ($1, $2)`,
                [approvedMint, rejectedMint]
            );
            expect(tokenRows.length).toBe(0);
        });

        it('historical metadata: token_submitted_at NULL → created_at/updated_at fall back to now()', async () => {
            const user = creators[7];
            const mint = mints[8];

            // Seed legacy pending row with NULL submitted_at
            await seedPendingProfile(user.id, mint, 'TEST', 'pending', null);

            // Run migration
            await runMigration();

            // Verify fallback to now()
            const { rows } = await pgPool.query(
                `SELECT created_at, updated_at FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(rows.length).toBe(1);
            const now = new Date();
            expect(withinMs(rows[0].created_at, now, 60000)).toBe(true);
            expect(withinMs(rows[0].updated_at, now, 60000)).toBe(true);
        });

        it('invalid data: bad base58 mint, RHOZE-suffix mint, empty/NULL ticker, >10-char ticker → all invalid, no rows', async () => {
            // One dedicated creator per invalid config so each lands in the
            // migration's eligible set (a profile row only holds one pending state).
            const badBase58User = creators[8];
            const rhozeSuffixUser = creators[9];
            const emptyTickerUser = creators[10];
            const longTickerUser = creators[11];
            const badBase58Mint = 'INVALID_BASE58_MINT_123';
            const rhozeSuffixMint = newMint() + 'RHOZE';
            const emptyTickerMint = mints[9];
            const longTickerMint = newMint();

            // Seed invalid rows
            await seedPendingProfile(badBase58User.id, badBase58Mint, 'TEST');
            await seedPendingProfile(rhozeSuffixUser.id, rhozeSuffixMint, 'TEST');
            await seedPendingProfile(emptyTickerUser.id, emptyTickerMint, null);
            await seedPendingProfile(longTickerUser.id, longTickerMint, 'VERY_LONG_TICKER');

            // Run migration
            const summary = (await runMigration())[0];

            // Verify invalid count and no rows created
            expect(Number(summary.invalid)).toBeGreaterThanOrEqual(4);

            const { rows: tokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address IN ($1, $2, $3, $4)`,
                [badBase58Mint, rhozeSuffixMint, emptyTickerMint, longTickerMint]
            );
            expect(tokenRows.length).toBe(0);
        });

        it('main-token safety: existing approved+primary row untouched, pending row migrates with is_primary=false', async () => {
            const user = creators[12];
            const existingPrimaryMint = mints[10];
            const pendingMint = mints[11];

            // Insert an existing approved+primary row (mirror trigger sets the profile columns)
            await pgPool.query(
                `INSERT INTO public.creator_tokens (
                    user_id, mint_address, ticker, name, is_primary, status, source, created_at, updated_at, approved_at, approved_by
                ) VALUES (
                    $1, $2, 'EXIST', NULL, true, 'approved', 'submission', now(), now(), now(), $3
                )`,
                [user.id, existingPrimaryMint, user.id]
            );

            // Seed legacy pending row with different mint
            await seedPendingProfile(user.id, pendingMint, 'PEND');

            // Run migration
            await runMigration();

            // Verify existing primary untouched
            const { rows: primaryRows } = await pgPool.query(
                `SELECT is_primary, status, approved_at FROM public.creator_tokens WHERE mint_address = $1`,
                [existingPrimaryMint]
            );
            expect(primaryRows.length).toBe(1);
            expect(primaryRows[0].is_primary).toBe(true);
            expect(primaryRows[0].status).toBe('approved');
            expect(primaryRows[0].approved_at).not.toBeNull();

            // Verify pending row migrated with is_primary=false
            const { rows: pendingRows } = await pgPool.query(
                `SELECT is_primary, status FROM public.creator_tokens WHERE mint_address = $1`,
                [pendingMint]
            );
            expect(pendingRows.length).toBe(1);
            expect(pendingRows[0].is_primary).toBe(false);
            expect(pendingRows[0].status).toBe('pending');

            // Verify profile mirror columns still show the old primary
            const { rows: profileRows } = await pgPool.query(
                `SELECT token_mint_address, token_ticker FROM public.profiles WHERE user_id = $1`,
                [user.id]
            );
            expect(profileRows[0].token_mint_address).toBe(existingPrimaryMint);
            expect(profileRows[0].token_ticker).toBe('EXIST');
        });

        it('profile synchronization safety: profile untouched after migration', async () => {
            const user = creators[13];
            const mint = mints[12];
            const ticker = 'TEST';
            const submittedAt = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, ticker, 'pending', submittedAt);

            // Run migration
            await runMigration();

            // Verify profile untouched
            const { rows } = await pgPool.query(
                `SELECT
                 token_submission_status,
                 token_mint_address_pending,
                 token_ticker_pending,
                 token_submitted_at,
                 token_mint_address,
                 token_ticker
                 FROM public.profiles WHERE user_id = $1`,
                [user.id]
            );
            expect(rows[0].token_submission_status).toBe('pending');
            expect(rows[0].token_mint_address_pending).toBe(mint);
            expect(rows[0].token_ticker_pending).toBe(ticker);
            expect(withinMs(rows[0].token_submitted_at, submittedAt, 1000)).toBe(true);
            // token_mint_address should NOT be overwritten by the pending mint
            expect(rows[0].token_mint_address).not.toBe(mint);
        });
        it('same mint cannot migrate when it is already approved for another creator', async () => {
    const owner = creators[14];
    const claimant = creators[15];
    const mint = mints[13];

    // Owner already has this mint approved.
    await pgPool.query(
        `INSERT INTO public.creator_tokens (
            user_id,
            mint_address,
            ticker,
            name,
            is_primary,
            status,
            source,
            created_at,
            updated_at,
            approved_at,
            approved_by
        ) VALUES (
            $1, $2, 'TEST', NULL, false, 'approved',
            'submission', now(), now(), now(), $1
        )`,
        [owner.id, mint]
    );

    // Another creator has a legacy pending submission for the same mint.
    await seedPendingProfile(claimant.id, mint, 'TEST');

    const summary = (await runMigration())[0];

    // The approved owner makes this a conflict.
    expect(Number(summary.conflicts)).toBeGreaterThanOrEqual(1);

    // Claimant must not receive a creator_tokens row for this mint.
    const { rows: claimantRows } = await pgPool.query(
        `SELECT id
         FROM public.creator_tokens
         WHERE mint_address = $1
           AND user_id = $2`,
        [mint, claimant.id]
    );

    expect(claimantRows.length).toBe(0);

    // The approved owner's record remains intact.
    const { rows: approvedRows } = await pgPool.query(
        `SELECT user_id, status
         FROM public.creator_tokens
         WHERE mint_address = $1
           AND status = 'approved'`,
        [mint]
    );

    expect(approvedRows.length).toBe(1);
    expect(approvedRows[0].user_id).toBe(owner.id);
});

      it('same mint may exist for different creators while pending', async () => {
        const owner = creators[20];
        const claimant = creators[21];
        const mint = newMint();

        // Owner already has this mint pending.
        await pgPool.query(
            `INSERT INTO public.creator_tokens (
                user_id,
                mint_address,
                ticker,
                name,
                is_primary,
                status,
                source,
                created_at,
                updated_at
            ) VALUES (
                $1, $2, 'TEST', NULL, false, 'pending', 'submission', now(), now()
            )`,
            [owner.id, mint]
        );

        // Another creator has a legacy pending submission for the same mint.
        await seedPendingProfile(claimant.id, mint, 'TEST');

        // Run 2B migration.
        const summary = (await runMigration())[0];

        // Same mint is allowed because neither record is approved.
        expect(Number(summary.migrated)).toBeGreaterThanOrEqual(1);

        const { rows: tokenRows } = await pgPool.query(
            `SELECT user_id, mint_address, status
            FROM public.creator_tokens
            WHERE mint_address = $1
            ORDER BY user_id`,
            [mint]
        );

        // Both creators should now have their own pending row for the same mint.
        expect(tokenRows.length).toBe(2);

        expect(tokenRows.some(
            (row: any) =>
                row.user_id === owner.id &&
                row.status === 'pending'
        )).toBe(true);

        expect(tokenRows.some(
            (row: any) =>
                row.user_id === claimant.id &&
                row.status === 'pending'
        )).toBe(true);
    });

    it('same mint may exist for different creators when existing row is rejected', async () => {
        const owner = creators[22];
        const claimant = creators[23];
        const mint = newMint();

        // Another creator previously submitted this mint and was rejected.
        await pgPool.query(
            `INSERT INTO public.creator_tokens (
                user_id,
                mint_address,
                ticker,
                name,
                is_primary,
                status,
                source,
                created_at,
                updated_at,
                reject_reason
            ) VALUES (
                $1, $2, 'TEST', NULL, false, 'rejected',
                'submission', now(), now(), 'test rejection'
            )`,
            [owner.id, mint]
        );

        // Claimant has a legacy pending submission for the same mint.
        await seedPendingProfile(claimant.id, mint, 'TEST');

        const summary = (await runMigration())[0];

        expect(Number(summary.migrated)).toBeGreaterThanOrEqual(1);

        const { rows } = await pgPool.query(
            `SELECT user_id, status
            FROM public.creator_tokens
            WHERE mint_address = $1`,
            [mint]
        );

        expect(rows.length).toBe(2);

        expect(
            rows.some(
                (row: any) =>
                    row.user_id === owner.id &&
                    row.status === 'rejected'
            )
        ).toBe(true);

        expect(
            rows.some(
                (row: any) =>
                    row.user_id === claimant.id &&
                    row.status === 'pending'
            )
        ).toBe(true);
    });


        it('conflict: creator already has another open pending creator_tokens row → conflict counted, skip', async () => {
            const user = creators[16];
            const existingPendingMint = mints[14];
            const newPendingMint = mints[15];

            // Insert an existing pending row
            await pgPool.query(
                `INSERT INTO public.creator_tokens (
                    user_id, mint_address, ticker, name, is_primary, status, source, created_at, updated_at
                ) VALUES (
                    $1, $2, 'TEST', NULL, false, 'pending', 'submission', now(), now()
                )`,
                [user.id, existingPendingMint]
            );

            // Seed legacy pending row with different mint
            await seedPendingProfile(user.id, newPendingMint, 'TEST');

            // Run migration
            const summary = (await runMigration())[0];

            // Verify conflict count and no insert for the new pending mint
            expect(Number(summary.conflicts)).toBeGreaterThanOrEqual(1);

            const { rows: tokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address = $1`,
                [newPendingMint]
            );
            expect(tokenRows.length).toBe(0);
        });

        it('2A compatibility: migrated row can be approved via review_creator_token (admin JWT)', async () => {
            const user = creators[17];
            const mint = mints[16];
            const ticker = 'TEST';

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, ticker);

            // Run migration
            await runMigration();

            // Get the token ID
            const { rows: tokenRows } = await pgPool.query(
                `SELECT id, updated_at::text AS updated_at FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            const tokenId = tokenRows[0].id;

            // Approve the token using the ADMIN's JWT
            const supabaseClient = await signInAdmin();

            const { error: approveError } = await supabaseClient
                .rpc('review_creator_token', {
                    _token_id: tokenId,
                    _decision: 'approved',
                    _reason: null,
                    _expected_mint: mint,
                    _expected_ticker: ticker,
                    _expected_updated_at: tokenRows[0].updated_at,
                });
            if (approveError) throw approveError;

            // Verify approval
            const { rows: approvedRows } = await pgPool.query(
                `SELECT status, is_primary, approved_at FROM public.creator_tokens WHERE id = $1`,
                [tokenId]
            );
            expect(approvedRows[0].status).toBe('approved');
            expect(approvedRows[0].is_primary).toBe(true);
            expect(approvedRows[0].approved_at).not.toBeNull();

            // Verify profile mirror updated
            const { rows: profileRows } = await pgPool.query(
                `SELECT token_mint_address, token_ticker FROM public.profiles WHERE user_id = $1`,
                [user.id]
            );
            expect(profileRows[0].token_mint_address).toBe(mint);
            expect(profileRows[0].token_ticker).toBe(ticker);
        });

        it('2A compatibility: migrated row can be rejected via review_creator_token (admin JWT)', async () => {
            const user = creators[18];
            const mint = mints[17];
            const ticker = 'TESTREJ';

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, ticker);

            // Run migration
            await runMigration();

            // Get the token ID
            const { rows: tokenRows } = await pgPool.query(
                `SELECT id, updated_at::text AS updated_at FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            const tokenId = tokenRows[0].id;

            // Reject the token using the ADMIN's JWT
            const supabaseClient = await signInAdmin();

            const { error: rejectError } = await supabaseClient
                .rpc('review_creator_token', {
                    _token_id: tokenId,
                    _decision: 'rejected',
                    _reason: 'test reject',
                    _expected_mint: mint,
                    _expected_ticker: ticker,
                    _expected_updated_at: tokenRows[0].updated_at,
                });
            if (rejectError) throw rejectError;

            // Verify rejection
            const { rows: rejectedRows } = await pgPool.query(
                `SELECT status, is_primary, reject_reason FROM public.creator_tokens WHERE id = $1`,
                [tokenId]
            );
            expect(rejectedRows[0].status).toBe('rejected');
            expect(rejectedRows[0].is_primary).toBe(false);
            expect(rejectedRows[0].reject_reason).toBe('test reject');

            // Verify profile mirror was NOT updated
            const { rows: profileRows } = await pgPool.query(
                `SELECT token_mint_address, token_ticker FROM public.profiles WHERE user_id = $1`,
                [user.id]
            );
            expect(profileRows[0].token_mint_address).not.toBe(mint);
            expect(profileRows[0].token_ticker).not.toBe(ticker);
        });

        it('profile reconciliation: fills only empty associations and preserves conflicting legacy values', async () => {
            const blankUser = creators[20];
            const conflictingUser = creators[21];
            const pendingLegacyUser = creators[22];
            const canonicalMint = newMint();
            const pendingMint = newMint();
            const legacyMint = newMint();
            const client = await pgPool.connect();

            try {
                await client.query('BEGIN');
                await client.query(
                    `INSERT INTO public.creator_tokens
                       (user_id, mint_address, ticker, is_primary, status, source, approved_at)
                     VALUES ($1, $2, 'CAN', true, 'approved', 'submission', now()),
                            ($3, $4, 'PRI', true, 'approved', 'submission', now()),
                            ($5, $6, 'PEND', false, 'pending', 'submission', NULL)`,
                    [blankUser.id, canonicalMint, conflictingUser.id, `${canonicalMint}B`, pendingLegacyUser.id, pendingMint],
                );
                await client.query(
                    `UPDATE public.profiles
                        SET token_mint_address = NULL, token_ticker = NULL
                      WHERE user_id = $1`,
                    [blankUser.id],
                );
                await client.query(
                    `UPDATE public.profiles
                        SET token_mint_address = $2,
                            token_ticker = 'LEG',
                            token_submission_status = 'approved',
                            token_reviewed_at = '2025-12-31T23:59:59.000Z',
                            token_review_note = 'Automatically approved after wallet signature verification.'
                      WHERE user_id = $1`,
                    [conflictingUser.id, legacyMint],
                );
                await client.query(
                    `UPDATE public.profiles
                        SET token_mint_address = $2, token_ticker = 'PEND'
                      WHERE user_id = $1`,
                    [pendingLegacyUser.id, pendingMint],
                );

                const migrationSql = readFileSync(
                    join(process.cwd(), 'supabase', 'migrations', '20261203120200_reconcile_token_profile_mirror_guards.sql'),
                    'utf8',
                );
                const reconciliationStart = migrationSql.indexOf('-- Populate only profiles with no token association at all.');
                const updateStart = migrationSql.indexOf('UPDATE public.profiles p', reconciliationStart);
                const updateEnd = migrationSql.indexOf(';', updateStart) + 1;
                const diagnosticsStart = migrationSql.indexOf('DO $$', updateEnd);
                const diagnosticsEnd = migrationSql.indexOf('$$;', diagnosticsStart) + 3;
                expect(reconciliationStart).toBeGreaterThanOrEqual(0);
                expect(updateStart).toBeGreaterThan(reconciliationStart);
                expect(updateEnd).toBeGreaterThan(updateStart);
                expect(diagnosticsStart).toBeGreaterThan(updateEnd);
                expect(diagnosticsEnd).toBeGreaterThan(diagnosticsStart);
                await client.query(
                    migrationSql.slice(updateStart, updateEnd) + migrationSql.slice(diagnosticsStart, diagnosticsEnd),
                );

                const { rows } = await client.query(
                    `SELECT user_id, token_mint_address, token_ticker,
                            token_submission_status, token_reviewed_at, token_review_note
                       FROM public.profiles
                      WHERE user_id = ANY($1::uuid[])
                      ORDER BY user_id`,
                    [[blankUser.id, conflictingUser.id, pendingLegacyUser.id]],
                );
                const blankProfile = rows.find((row: any) => row.user_id === blankUser.id);
                const conflictingProfile = rows.find((row: any) => row.user_id === conflictingUser.id);
                const pendingLegacyProfile = rows.find((row: any) => row.user_id === pendingLegacyUser.id);
                expect(blankProfile).toMatchObject({ token_mint_address: canonicalMint, token_ticker: 'CAN' });
                expect(conflictingProfile).toMatchObject({
                    token_mint_address: legacyMint,
                    token_ticker: 'LEG',
                    token_submission_status: 'approved',
                    token_review_note: 'Automatically approved after wallet signature verification.',
                });
                expect(Date.parse(conflictingProfile.token_reviewed_at)).toBe(Date.parse('2025-12-31T23:59:59.000Z'));
                expect(pendingLegacyProfile).toMatchObject({ token_mint_address: pendingMint, token_ticker: 'PEND' });
            } finally {
                await client.query('ROLLBACK');
                client.release();
            }
        });

        it('dry-run mode: p_dry_run=true inserts nothing, summary counts it, subsequent real run migrates', async () => {
            const user = creators[19];
            const mint = mints[18];

            // Seed legacy pending row
            await seedPendingProfile(user.id, mint, 'TEST');

            // Dry-run
            const dryRunSummary = (await runMigration(true))[0];

            // The dry run must report at least this profile as would-be migrated
            expect(Number(dryRunSummary.migrated)).toBeGreaterThanOrEqual(1);

            // Verify no insert
            const { rows: tokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(tokenRows.length).toBe(0);

            // Real run
            await runMigration();

            // Verify insert
            const { rows: realTokenRows } = await pgPool.query(
                `SELECT * FROM public.creator_tokens WHERE mint_address = $1`,
                [mint]
            );
            expect(realTokenRows.length).toBe(1);
        });
    });
}
