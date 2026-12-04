import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const RUN_FLAG = "RUN_CREATOR_TOKEN_MINT_CONCURRENCY_INTEGRATION";
const MIGRATION_VERSION = "20261127120000";
const APPROVED_INDEX = "creator_tokens_one_approved_per_mint";
const ACCOUNT_MINT_CONSTRAINT = "creator_tokens_one_mint_per_user";
const PRIMARY_INDEX = "creator_tokens_one_primary_per_user";
const CONNECTION_TIMEOUT_MS = 5_000;
const QUERY_TIMEOUT_MS = 25_000;
const STATEMENT_TIMEOUT_MS = 20_000;
const LOCK_TIMEOUT_MS = 15_000;
const LOCK_OBSERVATION_TIMEOUT_MS = 8_000;
const LOCK_POLL_INTERVAL_MS = 20;
const describeLocalIntegration = process.env[RUN_FLAG] === "1" ? describe : describe.skip;
let localConnectionString: string;

type TokenStatus = "pending" | "approved" | "rejected";
type PostgresError = Error & { code?: string; constraint?: string };
type QueryOutcome = { ok: true } | { ok: false; error: unknown };

interface DatabaseConnection {
  client: Client;
  connected: boolean;
  transactionOpen: boolean;
  pid: number | null;
}

interface ScenarioContext {
  control: DatabaseConnection;
  claimants: [DatabaseConnection, DatabaseConnection];
  userIds: [string, string];
  tokenIds: [string, string];
  mint: string;
  trackPendingStatement: (statement: Promise<QueryOutcome>) => void;
}

interface ScenarioFixture extends ScenarioContext {
  connections: DatabaseConnection[];
  cleanupErrors: Array<{ step: string; error: unknown }>;
  pendingStatement?: Promise<QueryOutcome>;
}

interface TokenRow {
  id: string;
  user_id: string;
  mint_address: string;
  status: TokenStatus;
  is_primary: boolean;
}

const readSupabaseStatus = (): string => {
  try {
    const command = process.platform === "win32"
      ? process.env.ComSpec ?? process.env.COMSPEC ?? "cmd.exe"
      : "npx";
    const args = process.platform === "win32"
      ? ["/d", "/s", "/c", "npx.cmd --no-install supabase status --output env"]
      : ["--no-install", "supabase", "status", "--output", "env"];
    return execFileSync(command, args, {
      encoding: "utf8",
      timeout: 15_000,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new Error("Could not read local Supabase CLI status; start the local stack before running this suite.");
  }
};

const parseDatabaseUrl = (statusOutput: string): { connectionString: string; url: URL } => {
  const dbUrlLine = statusOutput.split(/\r?\n/).find((line) => line.startsWith("DB_URL="));
  const connectionString = dbUrlLine?.slice("DB_URL=".length).trim().replace(/^["']|["']$/g, "");
  if (!connectionString) throw new Error("Supabase CLI status did not provide a local DB_URL.");

  try {
    return { connectionString, url: new URL(connectionString) };
  } catch {
    throw new Error("Supabase CLI returned an invalid local database URL.");
  }
};

const isLocalDatabaseUrl = (parsedUrl: URL): boolean => {
  const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return ["postgres:", "postgresql:"].includes(parsedUrl.protocol) &&
    ["127.0.0.1", "localhost", "::1"].includes(hostname) &&
    parsedUrl.pathname === "/postgres";
};

const getLocalDatabaseUrl = (): string => {
  const parsed = parseDatabaseUrl(readSupabaseStatus());
  if (!isLocalDatabaseUrl(parsed.url)) {
    throw new Error("This local database suite only connects to the loopback Supabase database.");
  }
  return parsed.connectionString;
};

const createConnection = (connectionString: string, applicationName: string): DatabaseConnection => ({
  client: new Client({
    application_name: applicationName,
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    query_timeout: QUERY_TIMEOUT_MS,
  }),
  connected: false,
  transactionOpen: false,
  pid: null,
});

const connect = async (connection: DatabaseConnection): Promise<void> => {
  await connection.client.connect();
  connection.connected = true;
  await connection.client.query(`SET statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
  await connection.client.query(`SET lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
  const backend = await connection.client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
  connection.pid = backend.rows[0]?.pid ?? null;
  if (connection.pid === null) throw new Error("Could not identify a PostgreSQL backend for the integration connection.");
};

const begin = async (connection: DatabaseConnection): Promise<void> => {
  await connection.client.query("BEGIN");
  connection.transactionOpen = true;
  await connection.client.query(`SET LOCAL statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
  await connection.client.query(`SET LOCAL lock_timeout = '${LOCK_TIMEOUT_MS}ms'`);
};

const commit = async (connection: DatabaseConnection): Promise<void> => {
  await connection.client.query("COMMIT");
  connection.transactionOpen = false;
};

const rollback = async (connection: DatabaseConnection): Promise<void> => {
  if (!connection.transactionOpen) return;
  await connection.client.query("ROLLBACK");
  connection.transactionOpen = false;
};

const captureCleanup = async (
  errors: Array<{ step: string; error: unknown }>,
  step: string,
  action: () => Promise<unknown>,
): Promise<void> => {
  try {
    await action();
  } catch (error) {
    errors.push({ step, error });
  }
};

const createScenarioFixture = (label: string): ScenarioFixture => {
  const control = createConnection(localConnectionString, `task159-${label}-control`);
  const claimants: [DatabaseConnection, DatabaseConnection] = [
    createConnection(localConnectionString, `task159-${label}-claimant-a`),
    createConnection(localConnectionString, `task159-${label}-claimant-b`),
  ];
  const fixture: ScenarioFixture = {
    control,
    claimants,
    connections: [control, ...claimants],
    userIds: [randomUUID(), randomUUID()],
    tokenIds: [randomUUID(), randomUUID()],
    mint: `task159-${label}-${randomUUID()}`,
    cleanupErrors: [],
    trackPendingStatement: (statement) => {
      fixture.pendingStatement = statement;
    },
  };
  return fixture;
};

const seedScenarioFixtures = async (fixture: ScenarioFixture, seedPendingRows: boolean): Promise<void> => {
  for (const connection of fixture.connections) await connect(connection);
  await begin(fixture.control);
  for (const userId of fixture.userIds) {
    await fixture.control.client.query("INSERT INTO auth.users (id, email) VALUES ($1, $2)", [
      userId,
      `task159-${randomUUID()}@integration.test`,
    ]);
  }
  if (seedPendingRows) await seedPendingTokenRows(fixture);
  await commit(fixture.control);
};

const seedPendingTokenRows = async (fixture: ScenarioFixture): Promise<void> => {
  for (let index = 0; index < fixture.userIds.length; index += 1) {
    await fixture.control.client.query(
      `INSERT INTO public.creator_tokens (
         id, user_id, mint_address, ticker, name, status, is_primary
       ) VALUES ($1, $2, $3, 'T159', 'Task 159 concurrency fixture', 'pending', false)`,
      [fixture.tokenIds[index], fixture.userIds[index], fixture.mint],
    );
  }
};

const cleanupScenario = async (fixture: ScenarioFixture): Promise<void> => {
  // Release claimant A first so a competing statement cannot remain blocked.
  await captureCleanup(fixture.cleanupErrors, "rollback claimant A", () => rollback(fixture.claimants[0]));
  await captureCleanup(fixture.cleanupErrors, "rollback setup/control transaction", () => rollback(fixture.control));
  if (fixture.pendingStatement) {
    await captureCleanup(fixture.cleanupErrors, "settle competing PostgreSQL statement", async () => {
      await fixture.pendingStatement;
    });
  }
  await captureCleanup(fixture.cleanupErrors, "rollback claimant B", () => rollback(fixture.claimants[1]));
  await cleanupScenarioRows(fixture);
  await closeScenarioConnections(fixture);
};

const cleanupScenarioRows = async (fixture: ScenarioFixture): Promise<void> => {
  if (!fixture.control.connected) return;
  await captureCleanup(fixture.cleanupErrors, "begin fixture cleanup transaction", () => begin(fixture.control));
  if (!fixture.control.transactionOpen) return;
  await captureCleanup(fixture.cleanupErrors, "delete creator-token fixtures and auth users", async () => {
    await fixture.control.client.query("DELETE FROM public.creator_tokens WHERE id = ANY($1::uuid[])", [fixture.tokenIds]);
    await fixture.control.client.query("DELETE FROM auth.users WHERE id = ANY($1::uuid[])", [fixture.userIds]);
    await commit(fixture.control);
  });
  await captureCleanup(fixture.cleanupErrors, "rollback incomplete fixture cleanup", () => rollback(fixture.control));
};

const closeScenarioConnections = async (fixture: ScenarioFixture): Promise<void> => {
  await Promise.all(fixture.connections.map(async (connection, index) => {
    if (!connection.connected) return;
    await captureCleanup(fixture.cleanupErrors, `close PostgreSQL connection ${index + 1}`, async () => {
      await connection.client.end();
      connection.connected = false;
    });
  }));
};

const reportScenarioCleanup = (label: string, errors: Array<{ step: string; error: unknown }>): void => {
  if (!errors.length) return;
  const details = errors.map(({ step, error }) => `${step}: ${String(error)}`).join("; ");
  throw new Error(`Task #159 integration cleanup failed after ${label}: ${details}`);
};

const withScenario = async (
  label: string,
  seedPendingRows: boolean,
  action: (context: ScenarioContext) => Promise<void>,
): Promise<void> => {
  const fixture = createScenarioFixture(label);
  let testError: unknown;
  let testFailed = false;

  try {
    await seedScenarioFixtures(fixture, seedPendingRows);
    await action(fixture);
  } catch (error) {
    testFailed = true;
    testError = error;
  } finally {
    await cleanupScenario(fixture);
  }

  if (fixture.cleanupErrors.length > 0 && testFailed) {
    console.error(`Task #159 integration cleanup failed after ${label}`, fixture.cleanupErrors);
  } else {
    reportScenarioCleanup(label, fixture.cleanupErrors);
  }
  if (testFailed) throw testError;
};

const expectTask158Migration = async (client: Client): Promise<void> => {
  const migration = await client.query<{ applied: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM supabase_migrations.schema_migrations
        WHERE version = $1
     ) AS applied`,
    [MIGRATION_VERSION],
  );
  if (!migration.rows[0]?.applied) {
    throw new Error(`Local Supabase is missing migration ${MIGRATION_VERSION}; apply local migrations first.`);
  }
};

const loadApprovedMintIndex = async (client: Client) => client.query<{
    unique_index: boolean;
    valid_index: boolean;
    predicate: string | null;
  }>(
    `SELECT i.indisunique AS unique_index,
            i.indisvalid AS valid_index,
            pg_get_expr(i.indpred, i.indrelid) AS predicate
       FROM pg_index AS i
       JOIN pg_class AS index_class ON index_class.oid = i.indexrelid
      WHERE i.indrelid = 'public.creator_tokens'::regclass
        AND index_class.relname = $1`,
    [APPROVED_INDEX],
  );

const loadAccountMintConstraint = async (client: Client) => client.query<{
    validated: boolean;
    definition: string;
  }>(
    `SELECT convalidated AS validated,
            pg_get_constraintdef(oid) AS definition
       FROM pg_constraint
      WHERE conrelid = 'public.creator_tokens'::regclass
        AND conname = $1
        AND contype = 'u'`,
    [ACCOUNT_MINT_CONSTRAINT],
  );

const loadPrimaryTokenIndex = async (client: Client) => client.query<{ unique_index: boolean; valid_index: boolean }>(
    `SELECT i.indisunique AS unique_index, i.indisvalid AS valid_index
       FROM pg_index AS i
       JOIN pg_class AS index_class ON index_class.oid = i.indexrelid
      WHERE i.indrelid = 'public.creator_tokens'::regclass
        AND index_class.relname = $1`,
    [PRIMARY_INDEX],
  );

const hasObsoleteGlobalMintConstraint = async (client: Client) => client.query<{ present: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM pg_constraint
        WHERE conrelid = 'public.creator_tokens'::regclass
          AND conname = 'creator_tokens_mint_address_key'
          AND contype = 'u'
     ) AS present`,
  );

const expectApprovedMintIndex = (row: Awaited<ReturnType<typeof loadApprovedMintIndex>>["rows"][number] | undefined): void => {
  if (!row?.unique_index || !row.valid_index || !row.predicate?.includes("status = 'approved'")) {
    throw new Error("The local creator_tokens uniqueness schema does not match the Task #158 migration.");
  }
};

const expectAccountMintConstraint = (row: Awaited<ReturnType<typeof loadAccountMintConstraint>>["rows"][number] | undefined): void => {
  if (!row?.validated || !row.definition.includes("(user_id, mint_address)")) {
    throw new Error("The local creator_tokens uniqueness schema does not match the Task #158 migration.");
  }
};

const expectPrimaryTokenIndex = (row: Awaited<ReturnType<typeof loadPrimaryTokenIndex>>["rows"][number] | undefined): void => {
  if (!row?.unique_index || !row.valid_index) {
    throw new Error("The local creator_tokens uniqueness schema does not match the Task #158 migration.");
  }
};

const expectNoObsoleteGlobalMintConstraint = (present: boolean | undefined): void => {
  if (present) throw new Error("The local creator_tokens uniqueness schema does not match the Task #158 migration.");
};

const expectTask158Schema = async (client: Client): Promise<void> => {
  await expectTask158Migration(client);
  const approved = await loadApprovedMintIndex(client);
  const account = await loadAccountMintConstraint(client);
  const primary = await loadPrimaryTokenIndex(client);
  const obsoleteGlobal = await hasObsoleteGlobalMintConstraint(client);
  expectApprovedMintIndex(approved.rows[0]);
  expectAccountMintConstraint(account.rows[0]);
  expectPrimaryTokenIndex(primary.rows[0]);
  expectNoObsoleteGlobalMintConstraint(obsoleteGlobal.rows[0]?.present);
};

const startStatement = (
  connection: DatabaseConnection,
  sql: string,
  values: unknown[],
): Promise<QueryOutcome> => connection.client.query(sql, values).then(
  () => ({ ok: true as const }),
  (error: unknown) => ({ ok: false as const, error }),
);

const waitForBlockedStatement = async (
  observer: Client,
  waitingPid: number,
  blockingPid: number,
  statementType: "insert" | "update",
): Promise<void> => {
  const deadline = Date.now() + LOCK_OBSERVATION_TIMEOUT_MS;
  let lastObservation = "no backend row";

  while (Date.now() < deadline) {
    const result = await observer.query<{
      state: string | null;
      wait_event_type: string | null;
      query: string | null;
      blocked_by_holder: boolean;
    }>(
      `SELECT a.state,
              a.wait_event_type,
              a.query,
              $2::integer = ANY(pg_blocking_pids(a.pid)) AS blocked_by_holder
         FROM pg_stat_activity AS a
        WHERE a.pid = $1::integer`,
      [waitingPid, blockingPid],
    );
    const activity = result.rows[0];
    lastObservation = activity
      ? `state=${activity.state}, wait=${activity.wait_event_type}, blocked=${activity.blocked_by_holder}, query=${activity.query}`
      : lastObservation;
    const query = activity?.query?.trim().toLowerCase() ?? "";

    if (
      activity?.state === "active" &&
      activity.wait_event_type === "Lock" &&
      activity.blocked_by_holder &&
      query.startsWith(statementType) &&
      query.includes("creator_tokens")
    ) {
      return;
    }

    // Poll for an observable PostgreSQL lock wait; the coordination depends
    // on pg_stat_activity/pg_blocking_pids, not on a guessed delay.
    await new Promise<void>((resolve) => setTimeout(resolve, LOCK_POLL_INTERVAL_MS));
  }

  throw new Error(
    `Did not observe the competing ${statementType.toUpperCase()} waiting on claimant A within ${LOCK_OBSERVATION_TIMEOUT_MS}ms; last observation: ${lastObservation}`,
  );
};

const expectApprovedIndexConflict = (outcome: QueryOutcome): void => {
  if (!("error" in outcome)) throw new Error("Expected the competing approved claim statement to fail.");
  const error = outcome.error as PostgresError;
  expect(error.code).toBe("23505");
  expect(error.constraint).toBe(APPROVED_INDEX);
};

const insertApprovedClaim = async (connection: DatabaseConnection, fixture: ScenarioContext, claimantIndex: number): Promise<void> => {
  await connection.client.query(
    `INSERT INTO public.creator_tokens (
       id, user_id, mint_address, ticker, name, status, is_primary
     ) VALUES ($1, $2, $3, 'T159', 'Task 159 concurrency fixture', 'approved', false)`,
    [fixture.tokenIds[claimantIndex], fixture.userIds[claimantIndex], fixture.mint],
  );
};

const prepareApprovedInsertRace = async (
  fixture: ScenarioContext,
): Promise<{ competingInsert: Promise<QueryOutcome> }> => {
  const [holder, competitor] = fixture.claimants;
  await begin(holder);
  await begin(competitor);
  await insertApprovedClaim(holder, fixture, 0);

  const competingInsert = startStatement(
    competitor,
    `INSERT INTO public.creator_tokens (
       id, user_id, mint_address, ticker, name, status, is_primary
     ) VALUES ($1, $2, $3, 'T159', 'Task 159 concurrency fixture', 'approved', false)`,
    [fixture.tokenIds[1], fixture.userIds[1], fixture.mint],
  );
  fixture.trackPendingStatement(competingInsert);
  await waitForBlockedStatement(fixture.control.client, competitor.pid!, holder.pid!, "insert");
  return { competingInsert };
};

const selectMintRows = async (client: Client, mint: string): Promise<TokenRow[]> => {
  const result = await client.query<TokenRow>(
    `SELECT id, user_id, mint_address, status, is_primary
       FROM public.creator_tokens
      WHERE mint_address = $1
      ORDER BY id`,
    [mint],
  );
  return result.rows;
};

describeLocalIntegration("creator-token approved mint concurrency database regressions", () => {
  let schemaClient: Client | null = null;

  beforeAll(async () => {
    localConnectionString = getLocalDatabaseUrl();
    schemaClient = new Client({
      connectionString: localConnectionString,
      connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
      query_timeout: QUERY_TIMEOUT_MS,
    });
    await schemaClient.connect();
    try {
      await schemaClient.query(`SET statement_timeout = '${STATEMENT_TIMEOUT_MS}ms'`);
      await expectTask158Schema(schemaClient);
    } finally {
      await schemaClient.end();
      schemaClient = null;
    }
  }, 20_000);

  afterAll(async () => {
    if (schemaClient) await schemaClient.end();
  });

  it("allows only one of two concurrent approved inserts for a mint", async () => {
    await withScenario("approved-insert", false, async (context) => {
      const [holder, competitor] = context.claimants;
      const { competingInsert } = await prepareApprovedInsertRace(context);

      await commit(holder);
      const outcome = await competingInsert;
      expectApprovedIndexConflict(outcome);
      await rollback(competitor);

      const rows = await selectMintRows(context.control.client, context.mint);
      expect(rows).toEqual([{
        id: context.tokenIds[0],
        user_id: context.userIds[0],
        mint_address: context.mint,
        status: "approved",
        is_primary: false,
      }]);
    });
  }, 60_000);

  it("allows only one concurrent pending row to be approved and preserves both IDs", async () => {
    await withScenario("pending-approval", true, async (context) => {
      const [holder, competitor] = context.claimants;
      await begin(holder);
      await begin(competitor);

      await holder.client.query(
        "UPDATE public.creator_tokens SET status = 'approved' WHERE id = $1",
        [context.tokenIds[0]],
      );

      const competingApproval = startStatement(
        competitor,
        "UPDATE public.creator_tokens SET status = 'approved' WHERE id = $1",
        [context.tokenIds[1]],
      );
      context.trackPendingStatement(competingApproval);

      await waitForBlockedStatement(
        context.control.client,
        competitor.pid!,
        holder.pid!,
        "update",
      );

      await commit(holder);
      const outcome = await competingApproval;
      expectApprovedIndexConflict(outcome);
      await rollback(competitor);

      const rows = await selectMintRows(context.control.client, context.mint);
      expect(rows).toHaveLength(2);
      expect(rows.map(({ id }) => id).sort()).toEqual([...context.tokenIds].sort());
      expect(rows.find(({ id }) => id === context.tokenIds[0])).toMatchObject({
        user_id: context.userIds[0],
        status: "approved",
        is_primary: false,
      });
      expect(rows.find(({ id }) => id === context.tokenIds[1])).toMatchObject({
        user_id: context.userIds[1],
        status: "pending",
        is_primary: false,
      });
      expect(rows.filter(({ status }) => status === "approved")).toHaveLength(1);
    });
  }, 60_000);

  it("lets the competing approved insert succeed when the holder rolls back", async () => {
    await withScenario("approved-insert-rollback", false, async (context) => {
      const [holder, competitor] = context.claimants;
      const { competingInsert } = await prepareApprovedInsertRace(context);

      await rollback(holder);
      const outcome = await competingInsert;
      expect(outcome.ok).toBe(true);
      await commit(competitor);

      const rows = await selectMintRows(context.control.client, context.mint);
      expect(rows).toEqual([{
        id: context.tokenIds[1],
        user_id: context.userIds[1],
        mint_address: context.mint,
        status: "approved",
        is_primary: false,
      }]);
    });
  }, 60_000);
});
