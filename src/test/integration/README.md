# Integration tests

This folder contains opt-in tests for Supabase auth, RLS, database functions,
and selected production request handlers. Suites are skipped by default.

| Suite | Opt-in flag | External services |
|---|---|---|
| `flow-rls.integration.test.ts` | `RUN_FLOW_RLS_INTEGRATION=1` | Supabase only |
| `curator-invite.integration.test.ts` | `RUN_CURATOR_INVITE_INTEGRATION=1` | Supabase only |
| `external-mint-attachment.integration.test.ts` | `RUN_EXTERNAL_MINT_ATTACHMENT_INTEGRATION=1` | Supabase only; seeds persistence challenges |
| `external-mint-challenge-expiry-lock.integration.test.ts` | `RUN_EXTERNAL_MINT_CHALLENGE_LOCK_INTEGRATION=1` | Local Supabase only; tests the database trust boundary and opens two PostgreSQL sessions |
| `approved-token-attachment.integration.test.ts` | `RUN_APPROVED_TOKEN_ATTACHMENT_INTEGRATION=1` | Supabase only |
| `external-mint-attachment-workflow.integration.test.ts` | `RUN_EXTERNAL_MINT_ATTACHMENT_WORKFLOW_INTEGRATION=1` | Supabase plus mocked Solana RPC and pump.fun responses |
| `token-approval-toctou.integration.test.ts` | `RUN_TOKEN_TOCTOU_INTEGRATION=1` | Local or allowlisted dedicated Supabase; direct PostgreSQL URL enables additional database-boundary tests |

## Safe Supabase target

Mutating suites require an explicit `SUPABASE_TEST_URL`; they never use
`VITE_SUPABASE_URL` as the test target. They accept only a local Supabase
instance or a dedicated remote test project. They refuse to run against the
project ID in `supabase/config.toml`, `process.env.VITE_SUPABASE_URL`, or a
Supabase URL configured in Vite environment files (`.env`, `.env.local`,
`.env.[mode]`, or `.env.[mode].local`).

Required credentials:

| Variable | Value |
|---|---|
| `SUPABASE_TEST_URL` | Local or dedicated test project URL |
| `SUPABASE_TEST_ANON_KEY` | Test project's anon/publishable key |
| `SUPABASE_TEST_SERVICE_ROLE_KEY` | Test project's service-role key |

For local Supabase, set `SUPABASE_TEST_ENVIRONMENT=local`; the URL must resolve
to `localhost`, `127.0.0.1`, or `::1`.

For a dedicated remote test project, set
`SUPABASE_TEST_ENVIRONMENT=dedicated` and `SUPABASE_TEST_PROJECT_REF` to the
project ref in the test URL. The ref must not match an app-configured project.
Do not use production credentials or store test credentials in the repository.

The token approval TOCTOU suite accepts loopback local Supabase or the
allowlisted dedicated test project `rodqmawdrsafmwjeuqjz`. When
`SUPABASE_TEST_DB_URL` is set, it must point to the same safe target; local
database URLs must use a loopback host. For the dedicated project, the API URL
must use its exact Supabase hostname. The database URL must use either that
project's direct database hostname or a Supabase pooler hostname with the
project-qualified username. Probe connections use the database role name for
direct and local connections, and the project-qualified role name for pooler
connections. This suite never falls back to app `VITE_SUPABASE_*` values.

Each suite also requires its own `RUN_*` flag as a final opt-in. If credentials
or the flag are missing, the suite skips. If a suite is enabled with an
unsafe/mismatched target, Vitest fails before creating test data.

## External attachment workflow boundary

`external-mint-attachment-workflow.integration.test.ts` runs the production
Edge Function request handler with real Supabase auth, challenge rows, signature
verification, the `attach_verified_external_mint` database RPC, and final row
reads. Its Solana `getGenesisHash`/`getAccountInfo` and pump.fun metadata
responses are deterministic fixtures. This verifies the authenticated handler
and database workflow, but it is not verification against live Solana or
pump.fun services.

The lower-level `external-mint-attachment.integration.test.ts` exercises the
real database persistence function directly with service-role-seeded
challenges. It remains useful for database-only enforcement and replay tests;
the handler workflow suite covers the authenticated challenge-to-attach path.

## Run against local Supabase

Use Node.js 22 or later, npm, and a Docker-compatible container runtime. The
Supabase CLI is not an npm dependency in this repository; install it using the
[official CLI guide](https://supabase.com/docs/guides/local-development/cli/getting-started)
(for example, `brew install supabase/tap/supabase` on macOS). This repository
already contains `supabase/config.toml`, so do not run `supabase init`.

From the repository root, install dependencies and start the local stack. The
first start downloads the Supabase service images:

```sh
npm ci
supabase start
```

In Bash or Zsh, load the local connection values from the CLI and map them to
the test-only variables. `supabase status -o env` includes local API keys and
the direct database URL; these commands keep them in the shell rather than
writing them to a repository `.env` file. On Windows, use WSL or Git Bash, or
translate the `export` statements to PowerShell `$env:` assignments.

```sh
eval "$(supabase status -o env)"

export SUPABASE_TEST_URL="$API_URL"
export SUPABASE_TEST_ANON_KEY="$ANON_KEY"
export SUPABASE_TEST_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY"
export SUPABASE_TEST_ENVIRONMENT=local
export SUPABASE_TEST_DB_URL="$DB_URL"

export RUN_FLOW_RLS_INTEGRATION=1
export RUN_CURATOR_INVITE_INTEGRATION=1
export RUN_EXTERNAL_MINT_ATTACHMENT_INTEGRATION=1
export RUN_EXTERNAL_MINT_CHALLENGE_LOCK_INTEGRATION=1
export RUN_APPROVED_TOKEN_ATTACHMENT_INTEGRATION=1
export RUN_EXTERNAL_MINT_ATTACHMENT_WORKFLOW_INTEGRATION=1
export RUN_TOKEN_TOCTOU_INTEGRATION=1

npm test -- src/test/integration
```

The TOCTOU suite uses `SUPABASE_TEST_DB_URL` for its direct PostgreSQL
boundary tests. Local database URLs must be loopback-only. The challenge-lock
suite also reads the local database URL from `supabase status` and verifies
that it is loopback-only.

The tests create throwaway users and unique rows in the local database and
remove them in teardown. Never point these mutating suites at the app's
configured project or production. Do not store test credentials in a committed
`.env` file.

Node.js 20 may need a global WebSocket polyfill for Supabase client tests. Use
Node.js 22 or later to run the suite without that extra setup.
