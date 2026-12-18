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

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return b64url(new Uint8Array(sig));
}

/** Test helper. Production signing stays on rhozeland.com. */
export async function signHandoff(secret: string, claims: HandoffClaims) {
  const body = `${b64urlJson({ alg: "HS256", typ: "JWT" })}.${b64urlJson(claims)}`;
  return `${body}.${await hmac(secret, body)}`;
}

function signaturesMatch(expected: string, actual: string) {
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}

/**
 * Checks the Distribute token. A bad signature, wrong issuer, or expired
 * clock all look the same to the caller: the link is no longer usable.
 */
export async function verifyHandoff(secret: string, token: string): Promise<HandoffClaims | null> {
  if (!secret || !token) return null;
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature || token.split(".").length !== 3) return null;
  const expected = await hmac(secret, `${header}.${payload}`);
  if (!signaturesMatch(expected, signature)) return null;
  let json: HandoffClaims;
  try {
    json = JSON.parse(new TextDecoder().decode(decodeB64url(payload))) as HandoffClaims;
  } catch {
    return null;
  }
  if (json.iss !== HANDOFF_ISS || json.aud !== HANDOFF_AUD || json.email_verified !== true) return null;
  if (!json.sub || !json.email || !json.handoff_id || !json.snapshot_hash || !json.jti) return null;
  if (json.schema_version !== HANDOFF_SCHEMA_VERSION) return null;
  if (typeof json.exp !== "number" || json.exp * 1000 < Date.now()) return null;
  return json;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asList(value: unknown, max: number) {
  return Array.isArray(value) ? value.slice(0, max) : [];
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
  if (Number(body.schema_version) !== HANDOFF_SCHEMA_VERSION) return { ok: false, error: "validation" };
  if (body.source !== "rhozeland") return { ok: false, error: "validation" };

  const project = asRecord(body.project);
  const title = text(project.title, 120);
  if (!title) return { ok: false, error: "validation" };

  const pitch = asRecord(body.pitch);
  const account = asRecord(body.account);
  const profile = asRecord(body.profile);
  const rewards = asRecord(body.rewards);

  const accountEmail = text(account.email || profile.email, 320).toLowerCase();
  const claimEmail = claims.email.trim().toLowerCase();
  if (accountEmail && accountEmail !== claimEmail) return { ok: false, error: "validation" };
  const accountUser = text(account.user_id || profile.user_id, 80);
  if (accountUser && accountUser !== claims.sub) return { ok: false, error: "validation" };

  const creatorName = text(project.creator_name || profile.display_name || account.display_name, 80);
  const displayName = text(profile.display_name || account.display_name || creatorName || claimEmail, 80);
  const goal = numOrNull(pitch.goal_cad);
  const balance = numOrNull(rewards.balance ?? account.points_balance ?? claims.points_balance) ?? 0;

  const ledger = asList(rewards.ledger ?? account.ledger, 100).map((row, index) => {
    const item = asRecord(row);
    const amount = numOrNull(item.amount) ?? 0;
    return {
      id: text(item.id, 80) || `sync-${index + 1}`,
      amount,
      reason: text(item.reason || item.description, 240) || "Points from rhozeland.com",
      occurred_at: text(item.occurred_at || item.created_at, 40) || null,
      balance_after: numOrNull(item.balance_after),
    };
  });
  if (!ledger.length && balance !== 0) {
    ledger.push({
      id: "synced-balance",
      amount: balance,
      reason: "Balance synced from rhozeland.com",
      occurred_at: new Date().toISOString(),
      balance_after: balance,
    });
  }

  const categories = asList(project.categories, 8)
    .map((item) => text(item, 40))
    .filter(Boolean);

  return {
    ok: true,
    snapshot: {
      schema_version: HANDOFF_SCHEMA_VERSION,
      source: "rhozeland",
      source_ref: text(body.source_ref, 80) || null,
      project: {
        title,
        summary: text(project.summary, 4000),
        creator_name: creatorName,
        cover_url: httpsUrl(project.cover_url),
        categories,
      },
      pitch: {
        goal_cad: goal != null && goal >= 0 ? goal : null,
        deadline_at: text(pitch.deadline_at, 40) || null,
        backers_get: text(pitch.backers_get, 2000),
      },
      roadmap: asList(body.roadmap, 40).map((row) => {
        const item = asRecord(row);
        return {
          title: text(item.title, 160),
          deliverable: text(item.deliverable, 500),
          due_on: text(item.due_on, 40) || null,
          status: text(item.status, 40) || "pending",
        };
      }).filter((row) => row.title),
      team: asList(body.team, 30).map((row) => {
        const item = asRecord(row);
        return { name: text(item.name, 80), role: text(item.role, 80) };
      }).filter((row) => row.name),
      files: asList(body.files, 40).map((row) => {
        const item = asRecord(row);
        return {
          id: text(item.id, 80),
          name: text(item.name, 160) || "File",
          url: text(item.url, 2000),
          kind: text(item.kind, 40),
        };
      }).filter((row) => row.url),
      payments: asList(body.payments, 40).map((row) => {
        const item = asRecord(row);
        return {
          label: text(item.label, 80) || "Payment",
          status: text(item.status, 40),
          paid_at: text(item.paid_at, 40) || null,
          amount_cents: Math.max(0, Math.round(numOrNull(item.amount_cents) ?? 0)),
          visibility: "owner" as const,
          source: "square" as const,
        };
      }),
      profile: {
        user_id: claims.sub,
        email: claimEmail,
        display_name: displayName,
        avatar_url: httpsUrl(profile.avatar_url || account.avatar_url),
        bio: text(profile.bio || account.bio, 1000) || null,
        headline: text(profile.headline || account.headline, 160) || null,
        location: text(profile.location || account.location, 120) || null,
        username: text(profile.username || account.username, 40) || null,
        website: httpsUrl(profile.website || account.website),
      },
      rewards: {
        balance: Math.max(0, balance),
        ledger,
      },
    },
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

/** The fields RhozeOS still needs after the project arrives from rhozeland.com. */
export function validatePublish(input: {
  goalCad: string;
  deadline: string;
  backersGet: string;
  tiers: { name: string; priceCad: string; perks: string }[];
  tokenize: boolean;
  coinMint: string;
  ticker: string;
}): { ok: true; value: PublishInput } | { ok: false; message: string } {
  const goal = Number(String(input.goalCad).replace(/,/g, "").trim());
  if (!Number.isFinite(goal) || goal <= 0) {
    return { ok: false, message: "Add a funding goal in Canadian dollars." };
  }
  const deadline = input.deadline.trim();
  if (!deadline || Number.isNaN(Date.parse(deadline))) {
    return { ok: false, message: "Pick a deadline for this pitch." };
  }
  const tiers = [];
  for (const tier of input.tiers) {
    const name = tier.name.trim();
    const priceRaw = tier.priceCad.trim();
    const perks = tier.perks.trim();
    if (!name && !priceRaw && !perks) continue;
    const price = Number(priceRaw.replace(/,/g, ""));
    if (!name) return { ok: false, message: "Every reward tier needs a name." };
    if (!Number.isFinite(price) || price < 0) {
      return { ok: false, message: `Add a CAD price for “${name}”.` };
    }
    tiers.push({ name: name.slice(0, 80), price_cad: price, perks: perks.slice(0, 500) });
  }
  const mint = input.coinMint.trim();
  if (input.tokenize && mint && !MINT_RE.test(mint)) {
    return { ok: false, message: "That mint address does not look like a Solana token." };
  }
  return {
    ok: true,
    value: {
      goal_cad: goal,
      deadline_at: new Date(deadline).toISOString(),
      backers_get: input.backersGet.trim().slice(0, 2000),
      tiers,
      tokenize: input.tokenize,
      coin_mint: input.tokenize ? mint : "",
      ticker: input.tokenize ? input.ticker.trim().slice(0, 12).toUpperCase() : "",
    },
  };
}

export function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!name || !domain) return "your rhozeland.com email";
  return `${name.slice(0, 1)}•••@${domain}`;
}
