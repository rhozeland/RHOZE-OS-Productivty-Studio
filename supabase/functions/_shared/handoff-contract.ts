/**
 * Shared Distribute contract between rhozeland.com and rhozeland.app.
 *
 * rhozeland.com signs a short-lived HS256 token. This file checks that
 * signature and turns the exported snapshot into a shape we can store.
 * It uses Web Crypto only, so both the edge function and unit tests can run it.
 */

export const HANDOFF_SCHEMA_VERSION = 1;
export const HANDOFF_ISS = "rhozeland.com";
export const HANDOFF_AUD = "rhozeos";

export type HandoffClaims = {
  iss: typeof HANDOFF_ISS;
  aud: typeof HANDOFF_AUD;
  sub: string;
  email: string;
  email_verified: true;
  handoff_id: string;
  snapshot_hash: string;
  schema_version: number;
  exp: number;
  jti: string;
  points_balance?: number;
};

export type HandoffRoadmapItem = {
  title: string;
  deliverable: string;
  due_on: string | null;
  status: string;
};

export type HandoffTeamMember = { name: string; role: string };

export type HandoffFile = { id: string; name: string; url: string; kind: string };

export type HandoffPayment = {
  label: string;
  status: string;
  paid_at: string | null;
  amount_cents: number;
  visibility: "owner";
  source: "square";
};

export type HandoffLedgerEntry = {
  id: string;
  amount: number;
  reason: string;
  occurred_at: string | null;
  balance_after: number | null;
};

/** What we persist after a successful export. Payments stay owner-only. */
export type NormalizedHandoff = {
  schema_version: number;
  source: "rhozeland";
  source_ref: string | null;
  project: {
    title: string;
    summary: string;
    creator_name: string;
    cover_url: string | null;
    categories: string[];
  };
  pitch: {
    goal_cad: number | null;
    deadline_at: string | null;
    backers_get: string;
  };
  roadmap: HandoffRoadmapItem[];
  team: HandoffTeamMember[];
  files: HandoffFile[];
  payments: HandoffPayment[];
  profile: {
    user_id: string;
    email: string;
    display_name: string;
    avatar_url: string | null;
    bio: string | null;
    headline: string | null;
    location: string | null;
    username: string | null;
    website: string | null;
  };
  rewards: {
    balance: number;
    ledger: HandoffLedgerEntry[];
  };
};

const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);

const httpsUrl = (value: unknown) => {
  const raw = text(value, 2000);
  return /^https:\/\//i.test(raw) ? raw : null;
};

const numOrNull = (value: unknown) => {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

function b64url(bytes: Uint8Array) {
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlJson(value: unknown) {
  return b64url(new TextEncoder().encode(JSON.stringify(value)));
}

function decodeB64url(segment: string) {
  const pad = segment.length % 4 === 0 ? "" : "=".repeat(4 - (segment.length % 4));
  const binary = atob(segment.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmac(input: { secret: string; data: string }) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(input.secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(input.data));
  return b64url(new Uint8Array(sig));
}

/** Test helper. Production signing stays on rhozeland.com. */
export async function signHandoff(input: { secret: string; claims: HandoffClaims }) {
  const { secret, claims } = input;
  const body = `${b64urlJson({ alg: "HS256", typ: "JWT" })}.${b64urlJson(claims)}`;
  return `${body}.${await hmac({ secret, data: body })}`;
}

function signaturesMatch(input: { expected: string; actual: string }) {
  if (input.expected.length !== input.actual.length) return false;
  let diff = 0;
  for (let i = 0; i < input.expected.length; i++) diff |= input.expected.charCodeAt(i) ^ input.actual.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks the Distribute token. A bad signature, wrong issuer, or expired
 * clock all look the same to the caller: the link is no longer usable.
 */
function hasPart(bits: string[], index: number) {
  return Boolean(bits[index]);
}

function tokenParts(token: string) {
  const bits = token.split(".");
  if (bits.length !== 3) return null;
  if (!hasPart(bits, 0)) return null;
  if (!hasPart(bits, 1)) return null;
  if (!hasPart(bits, 2)) return null;
  return { header: bits[0], payload: bits[1], signature: bits[2] };
}

function readClaims(payload: string): HandoffClaims | null {
  try {
    return JSON.parse(new TextDecoder().decode(decodeB64url(payload))) as HandoffClaims;
  } catch {
    return null;
  }
}

function issuerOk(json: HandoffClaims) {
  if (json.iss !== HANDOFF_ISS) return false;
  return json.aud === HANDOFF_AUD;
}

function identityPresent(json: HandoffClaims) {
  if (!json.sub) return false;
  if (!json.email) return false;
  if (!json.handoff_id) return false;
  if (!json.snapshot_hash) return false;
  return Boolean(json.jti);
}

function clockOk(json: HandoffClaims) {
  if (json.email_verified !== true) return false;
  if (json.schema_version !== HANDOFF_SCHEMA_VERSION) return false;
  if (typeof json.exp !== "number") return false;
  return json.exp * 1000 >= Date.now();
}

/**
 * Checks the Distribute token. A bad signature, wrong issuer, or expired
 * clock all look the same to the caller: the link is no longer usable.
 */
async function claimsFromToken(input: { secret: string; token: string }): Promise<HandoffClaims | null> {
  const parts = tokenParts(input.token);
  if (!parts) return null;
  const expected = await hmac({ secret: input.secret, data: `${parts.header}.${parts.payload}` });
  if (!signaturesMatch({ expected, actual: parts.signature })) return null;
  return readClaims(parts.payload);
}

function claimsAccepted(json: HandoffClaims) {
  if (!issuerOk(json)) return false;
  if (!identityPresent(json)) return false;
  return clockOk(json);
}

/**
 * Checks the Distribute token. A bad signature, wrong issuer, or expired
 * clock all look the same to the caller: the link is no longer usable.
 */
export async function verifyHandoff(input: { secret: string; token: string }): Promise<HandoffClaims | null> {
  if (!input.secret) return null;
  if (!input.token) return null;
  const json = await claimsFromToken(input);
  if (!json) return null;
  if (!claimsAccepted(json)) return null;
  return json;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asList(value: unknown, max: number) {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

const invalid = { ok: false as const, error: "validation" as const };

function packetShapeOk(body: Record<string, unknown>) {
  if (Number(body.schema_version) !== HANDOFF_SCHEMA_VERSION) return false;
  return body.source === "rhozeland";
}

function emailsAgree(input: { accountEmail: string; claimEmail: string }) {
  if (!input.accountEmail) return true;
  return input.accountEmail === input.claimEmail;
}

function usersAgree(input: { accountUser: string; subject: string }) {
  if (!input.accountUser) return true;
  return input.accountUser === input.subject;
}

function nonNegativeGoal(value: number | null) {
  if (value == null) return null;
  if (value < 0) return null;
  return value;
}

function mapLedgerRow(row: unknown, index: number): HandoffLedgerEntry {
  const item = asRecord(row);
  const amount = numOrNull(item.amount) ?? 0;
  return {
    id: text(item.id, 80) || `sync-${index + 1}`,
    amount,
    reason: text(item.reason || item.description, 240) || "Points from rhozeland.com",
    occurred_at: text(item.occurred_at || item.created_at, 40) || null,
    balance_after: numOrNull(item.balance_after),
  };
}

function withOpeningBalance(ledger: HandoffLedgerEntry[], balance: number) {
  if (ledger.length) return ledger;
  if (balance === 0) return ledger;
  return [{
    id: "synced-balance",
    amount: balance,
    reason: "Balance synced from rhozeland.com",
    occurred_at: new Date().toISOString(),
    balance_after: balance,
  }];
}

function readRoadmap(body: Record<string, unknown>): HandoffRoadmapItem[] {
  return asList(body.roadmap, 40).map((row) => {
    const item = asRecord(row);
    return {
      title: text(item.title, 160),
      deliverable: text(item.deliverable, 500),
      due_on: text(item.due_on, 40) || null,
      status: text(item.status, 40) || "pending",
    };
  }).filter((row) => row.title);
}

function readTeam(body: Record<string, unknown>): HandoffTeamMember[] {
  return asList(body.team, 30).map((row) => {
    const item = asRecord(row);
    return { name: text(item.name, 80), role: text(item.role, 80) };
  }).filter((row) => row.name);
}

function readFiles(body: Record<string, unknown>): HandoffFile[] {
  return asList(body.files, 40).map((row) => {
    const item = asRecord(row);
    return {
      id: text(item.id, 80),
      name: text(item.name, 160) || "File",
      url: text(item.url, 2000),
      kind: text(item.kind, 40),
    };
  }).filter((row) => row.url);
}

function readPayments(body: Record<string, unknown>): HandoffPayment[] {
  return asList(body.payments, 40).map((row) => {
    const item = asRecord(row);
    return {
      label: text(item.label, 80) || "Payment",
      status: text(item.status, 40),
      paid_at: text(item.paid_at, 40) || null,
      amount_cents: Math.max(0, Math.round(numOrNull(item.amount_cents) ?? 0)),
      visibility: "owner" as const,
      source: "square" as const,
    };
  });
}

function firstText(values: unknown[], max: number) {
  for (const value of values) {
    const trimmed = text(value, max);
    if (trimmed) return trimmed;
  }
  return "";
}

function optionalText(values: unknown[], max: number) {
  return firstText(values, max) || null;
}

function readProfile(input: {
  claims: HandoffClaims;
  account: Record<string, unknown>;
  profile: Record<string, unknown>;
  creatorName: string;
  claimEmail: string;
}) {
  const { claims, account, profile, creatorName, claimEmail } = input;
  return {
    user_id: claims.sub,
    email: claimEmail,
    display_name: firstText([profile.display_name, account.display_name, creatorName, claimEmail], 80),
    avatar_url: httpsUrl(firstText([profile.avatar_url, account.avatar_url], 2000)),
    bio: optionalText([profile.bio, account.bio], 1000),
    headline: optionalText([profile.headline, account.headline], 160),
    location: optionalText([profile.location, account.location], 120),
    username: optionalText([profile.username, account.username], 40),
    website: httpsUrl(firstText([profile.website, account.website], 2000)),
  };
}

/**
 * Turns the export body into the fields RhozeOS stores.
 * Missing profile or rewards still produce a link — the email on the token is enough.
 */
export function normalizeSnapshot(
  raw: unknown,
  claims: HandoffClaims,
): { ok: true; snapshot: NormalizedHandoff } | { ok: false; error: "validation" } {
  const body = asRecord(raw);
  if (!packetShapeOk(body)) return invalid;
  const project = asRecord(body.project);
  const title = text(project.title, 120);
  if (!title) return invalid;
  const account = asRecord(body.account);
  const profile = asRecord(body.profile);
  const claimEmail = claims.email.trim().toLowerCase();
  const accountEmail = text(account.email || profile.email, 320).toLowerCase();
  if (!emailsAgree({ accountEmail, claimEmail })) return invalid;
  const accountUser = text(account.user_id || profile.user_id, 80);
  if (!usersAgree({ accountUser, subject: claims.sub })) return invalid;
  return { ok: true, snapshot: buildSnapshot({ body, claims, claimEmail, title }) };
}

function buildSnapshot(input: {
  body: Record<string, unknown>;
  claims: HandoffClaims;
  claimEmail: string;
  title: string;
}): NormalizedHandoff {
  const { body, claims, claimEmail, title } = input;
  const project = asRecord(body.project);
  const pitch = asRecord(body.pitch);
  const account = asRecord(body.account);
  const profile = asRecord(body.profile);
  const rewards = asRecord(body.rewards);
  const creatorName = firstText([project.creator_name, profile.display_name, account.display_name], 80);
  const balance = Math.max(0, numOrNull(rewards.balance ?? account.points_balance ?? claims.points_balance) ?? 0);
  const ledger = withOpeningBalance(
    asList(rewards.ledger ?? account.ledger, 100).map(mapLedgerRow),
    balance,
  );
  return {
    schema_version: HANDOFF_SCHEMA_VERSION,
    source: "rhozeland",
    source_ref: text(body.source_ref, 80) || null,
    project: {
      title,
      summary: text(project.summary, 4000),
      creator_name: creatorName,
      cover_url: httpsUrl(project.cover_url),
      categories: asList(project.categories, 8).map((item) => text(item, 40)).filter(Boolean),
    },
    pitch: {
      goal_cad: nonNegativeGoal(numOrNull(pitch.goal_cad)),
      deadline_at: text(pitch.deadline_at, 40) || null,
      backers_get: text(pitch.backers_get, 2000),
    },
    roadmap: readRoadmap(body),
    team: readTeam(body),
    files: readFiles(body),
    payments: readPayments(body),
    profile: readProfile({ claims, account, profile, creatorName, claimEmail }),
    rewards: { balance, ledger },
  };
}

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type PublishInput = {
  goal_cad: number;
  deadline_at: string;
  backers_get: string;
  tiers: { name: string; price_cad: number; perks: string }[];
  tokenize: boolean;
  coin_mint: string;
  ticker: string;
};

type TierDraft = { name: string; priceCad: string; perks: string };
type TierResult =
  | { ok: true; skip: true }
  | { ok: true; skip: false; value: PublishInput["tiers"][number] }
  | { ok: false; message: string };

function parseGoal(goalCad: string) {
  const goal = Number(String(goalCad).replace(/,/g, "").trim());
  if (!Number.isFinite(goal)) return null;
  if (goal <= 0) return null;
  return goal;
}

function parseDeadline(deadline: string) {
  const trimmed = deadline.trim();
  if (!trimmed) return null;
  if (Number.isNaN(Date.parse(trimmed))) return null;
  return new Date(trimmed).toISOString();
}

function tierIsBlank(tier: TierDraft) {
  if (tier.name.trim()) return false;
  if (tier.priceCad.trim()) return false;
  return tier.perks.trim().length === 0;
}

function parseTier(tier: TierDraft): TierResult {
  const name = tier.name.trim();
  const priceRaw = tier.priceCad.trim();
  const perks = tier.perks.trim();
  if (tierIsBlank(tier)) return { ok: true, skip: true };
  if (!name) return { ok: false, message: "Every reward tier needs a name." };
  const price = Number(priceRaw.replace(/,/g, ""));
  if (!Number.isFinite(price)) return { ok: false, message: `Add a CAD price for “${name}”.` };
  if (price < 0) return { ok: false, message: `Add a CAD price for “${name}”.` };
  return { ok: true, skip: false, value: { name: name.slice(0, 80), price_cad: price, perks: perks.slice(0, 500) } };
}

function collectTiers(tiers: TierDraft[]): { ok: true; value: PublishInput["tiers"] } | { ok: false; message: string } {
  const kept: PublishInput["tiers"] = [];
  for (const tier of tiers) {
    const parsed = parseTier(tier);
    if (parsed.ok === false) return parsed;
    if (parsed.skip === true) continue;
    kept.push(parsed.value);
  }
  return { ok: true, value: kept };
}

function mintOrEmpty(tokenize: boolean, coinMint: string) {
  if (!tokenize) return "";
  return coinMint.trim();
}

/** The fields RhozeOS still needs after the project arrives from rhozeland.com. */
export function validatePublish(input: {
  goalCad: string;
  deadline: string;
  backersGet: string;
  tiers: TierDraft[];
  tokenize: boolean;
  coinMint: string;
  ticker: string;
}): { ok: true; value: PublishInput } | { ok: false; message: string } {
  const goal = parseGoal(input.goalCad);
  if (goal == null) return { ok: false, message: "Add a funding goal in Canadian dollars." };
  const deadline = parseDeadline(input.deadline);
  if (!deadline) return { ok: false, message: "Pick a deadline for this pitch." };
  const tiers = collectTiers(input.tiers);
  if (tiers.ok === false) return tiers;
  const mint = mintOrEmpty(input.tokenize, input.coinMint);
  if (mint && !MINT_RE.test(mint)) {
    return { ok: false, message: "That mint address does not look like a Solana token." };
  }
  return {
    ok: true,
    value: {
      goal_cad: goal,
      deadline_at: deadline,
      backers_get: input.backersGet.trim().slice(0, 2000),
      tiers: tiers.value,
      tokenize: input.tokenize,
      coin_mint: mint,
      ticker: input.tokenize ? input.ticker.trim().slice(0, 12).toUpperCase() : "",
    },
  };
}

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "your rhozeland.com email";
  return `${name.slice(0, 1)}•••@${domain}`;
}
