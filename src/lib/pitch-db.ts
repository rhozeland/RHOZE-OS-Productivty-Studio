/**
 * Typed reads and writes for the pitch tables.
 * The generated Supabase types do not know these tables yet, so this file
 * is the type boundary. Callers get PitchRow and PledgeRow, not raw json.
 */
import { supabase } from "@/integrations/supabase/client";
import { cadToSol, type SolCadQuote } from "@/lib/coingecko";
import { COZAL_MEDIA, COZAL_PACKAGES, COZAL_PITCH_ID, FUS_PACKAGES, FUS_PITCH_ID, HOUSE_MILESTONES, HOUSE_PITCHES, HOUSE_SESSION_PHOTO, RHOZELAND_PITCH_ID, SERVER_PITCH_ID, SOLSTALGIA_PITCH_ID, houseCast, houseMedia, housePress, houseTrack, type Audience, type PitchMediaItem, type PressItem, type TrackWork } from "@/lib/pitch-demos";
import { invokeEdge } from "@/lib/backer-api";
import { AGREEMENT_V3, AGREEMENT_VERSION, type PitchStatus } from "@/lib/pitch-status";
import { pitchTakesPayment } from "@/lib/pitch-seller";
import { noteSavedPledge } from "@/lib/pitch-intake";
import { isBlockedPublicCopy, publicHouseLine } from "@/lib/public-showcase";
import { leadWithCozal } from "@/lib/pitch-studio";
import { publicBackerFrom, type PublicBacker } from "@/lib/pitch-backers";

type Query = {
  select: (columns: string) => Query;
  insert: (row: Record<string, unknown> | Record<string, unknown>[]) => Query;
  update: (row: Record<string, unknown>) => Query;
  delete: () => Query;
  upsert: (row: Record<string, unknown>) => Query;
  eq: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  order: (column: string, options?: { ascending?: boolean }) => Query;
  limit: (count: number) => Query;
  maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
  then: PromiseLike<{ data: Record<string, unknown>[] | null; error: { message: string } | null }>["then"];
};

function table(name: string): Query {
  return (supabase as unknown as { from: (table: string) => Query }).from(name);
}

async function rows(query: Query): Promise<Record<string, unknown>[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type RewardTier = {
  name: string;
  min_cad: number;
  description: string;
  limit: number | null;
};

export type PitchRow = {
  id: string;
  creator_id: string;
  slug: string;
  title: string;
  summary: string;
  cover: string | null;
  goal_cad: number;
  imported_from?: string | null;
  deadline: string;
  rewards: RewardTier[];
  tokenize_interest: boolean;
  status: PitchStatus;
  is_demo: boolean;
  created_at: string;
  published_at: string | null;
  creator_name: string | null;
  story?: string | null;
  cultural_context?: string | null;
  contribution?: string | null;
  /** True when Rhozeland is the seller and this pitch can take money. */
  rhozeland_seller?: boolean;
};

export type MilestoneRow = {
  id: string;
  pitch_id: string;
  phase: string;
  title: string;
  deliverable?: string | null;
  target_date: string | null;
  amount_cad: number | null;
  percent_of_goal: number | null;
  status: string;
  sort_order: number;
};

export type MemberRow = {
  id: string;
  pitch_id: string;
  user_id: string | null;
  email: string | null;
  display_name: string;
  role: string;
  split_percent: number;
};

export type PledgeRow = {
  id: string;
  pitch_id: string;
  backer_id: string;
  amount_cad: number;
  reward_tier: string | null;
  status: string;
  agreement_version: string;
  agreement_accepted_at: string;
  cad_sol_rate: number | null;
  rate_at: string | null;
  tx_signature: string | null;
  cluster: string | null;
  created_at: string;
};

export type UpdateRow = { id: string; pitch_id: string; body: string; created_at: string };
export type ReceiptRow = {
  id: string;
  pitch_id: string;
  milestone_id: string;
  proof: string;
  verified_by: string;
  verified_at: string;
  amount_cad: number;
  cad_sol_rate: number | null;
  rate_at: string | null;
};

export type ProgressRow = {
  pitch_id: string;
  total_pledged: number;
  backer_count: number;
  percent: number;
};

const PITCH_COLUMNS = "id, creator_id, slug, title, summary, cover, goal_cad, deadline, rewards, tokenize_interest, status, is_demo, created_at, published_at, story, cultural_context, contribution, imported_from";
const PITCH_COLUMNS_WITH_SELLER = `${PITCH_COLUMNS}, rhozeland_seller`;

/** Reads pitches, and falls back if the seller column is not in the database yet. */
async function pitchRows(build: (columns: string) => Query): Promise<Record<string, unknown>[]> {
  const first = await build(PITCH_COLUMNS_WITH_SELLER);
  if (!first.error) return first.data ?? [];
  if (!/rhozeland_seller/i.test(first.error.message)) throw new Error(first.error.message);
  return rows(build(PITCH_COLUMNS));
}

async function pitchOne(build: (columns: string) => Query): Promise<Record<string, unknown> | null> {
  const first = await build(PITCH_COLUMNS_WITH_SELLER).maybeSingle();
  if (!first.error) return first.data;
  if (!/rhozeland_seller/i.test(first.error.message)) throw new Error(first.error.message);
  const retry = await build(PITCH_COLUMNS).maybeSingle();
  if (retry.error) throw new Error(retry.error.message);
  return retry.data;
}

function numberOrNull(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function tiers(value: unknown): RewardTier[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name : "";
    if (!name) return [];
    const min = Number(row.min_cad);
    const limit = numberOrNull(row.limit);
    return [{
      name,
      min_cad: Number.isFinite(min) ? min : 0,
      description: typeof row.description === "string" ? row.description : "",
      limit,
    }];
  });
}

function houseCreatorName(id: string, isDemo: boolean, profileName: string | null): string | null {
  if (id === COZAL_PITCH_ID) return "Cozal, Toronto, made with Rhozeland";
  return isDemo ? "Rhozeland" : profileName;
}

/** The published Cozal sheet wins over an older catalog row still in the database. */
function withHouseSheet(pitch: PitchRow): PitchRow {
  const sheet = HOUSE_PITCHES.find((item) => item.id === pitch.id);
  if (!sheet) return pitch;
  return {
    ...pitch,
    slug: sheet.slug,
    title: sheet.title,
    summary: sheet.summary,
    cover: sheet.cover,
    goal_cad: sheet.goal_cad,
    deadline: sheet.deadline,
    rewards: sheet.rewards,
    story: sheet.story,
    cultural_context: sheet.cultural_context,
    contribution: sheet.contribution,
    tokenize_interest: sheet.tokenize_interest,
    creator_name: sheet.creator_name,
    // House sheets keep the published seller flag. Cozal is the pilot.
    rhozeland_seller: sheet.rhozeland_seller ?? pitch.rhozeland_seller,
  };
}

function presentCover(pitch: PitchRow): PitchRow {
  // Imported pitches keep the creator's original description.
  if (pitch.imported_from === "rhozeland") return pitch;
  const summary = publicHouseLine(pitch.summary);
  if (pitch.id === RHOZELAND_PITCH_ID || pitch.slug === "rhozeland-house") {
    return { ...pitch, cover: HOUSE_SESSION_PHOTO, summary: summary || "Toronto content house." };
  }
  return { ...pitch, summary };
}

function importSource(row: Record<string, unknown>): string | null {
  return typeof row.imported_from === "string" ? row.imported_from : null;
}

function pitchFrom(row: Record<string, unknown>, names: Map<string, string>): PitchRow {
  const pitch = withHouseSheet({
    id: String(row.id),
    creator_id: String(row.creator_id),
    slug: String(row.slug ?? ""),
    title: String(row.title ?? ""),
    summary: String(row.summary ?? ""),
    cover: typeof row.cover === "string" ? row.cover : null,
    goal_cad: Number(row.goal_cad),
    deadline: String(row.deadline),
    rewards: tiers(row.rewards),
    tokenize_interest: !!row.tokenize_interest,
    status: String(row.status) as PitchStatus,
    is_demo: !!row.is_demo,
    created_at: String(row.created_at ?? ""),
    published_at: typeof row.published_at === "string" ? row.published_at : null,
    creator_name: houseCreatorName(String(row.id), !!row.is_demo, names.get(String(row.creator_id)) ?? null),
    story: typeof row.story === "string" ? row.story : null,
    cultural_context: typeof row.cultural_context === "string" ? row.cultural_context : null,
    contribution: typeof row.contribution === "string" ? row.contribution : null,
    // Missing column means the seller migration is not applied yet. Cozal stays the pilot.
    rhozeland_seller: pitchTakesPayment({
      slug: String(row.slug ?? ""),
      rhozeland_seller: typeof row.rhozeland_seller === "boolean" ? row.rhozeland_seller : null,
    }),
  });
  return presentCover({ ...pitch, imported_from: importSource(row) });
}

async function namesFor(ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("user_id, display_name, username").in("user_id", unique);
  return new Map((data ?? []).map((profile) => [profile.user_id, profile.display_name || profile.username || ""]));
}

export function pitchSlug(title: string): string {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "pitch";
  const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  return `${base}-${suffix}`;
}

/** Ooak left RhozeOS. Hide it even when an old database row is still there. */
function isOoakPitch(pitch: { slug: string; title: string }): boolean {
  return /ooak/i.test(pitch.slug) || /ooak/i.test(pitch.title);
}

export async function listLivePitches(): Promise<PitchRow[]> {
  const data = await pitchRows((columns) =>
    table("pitches").select(columns).in("status", ["live", "funded", "missed"]).order("published_at", { ascending: false }).limit(60),
  );
  const names = await namesFor(data.map((row) => String(row.creator_id)));
  const live = data.map((row) => pitchFrom(row, names)).filter((pitch) => !isOoakPitch(pitch));
  const seen = new Set(live.map((pitch) => pitch.id));
  const missing = HOUSE_PITCHES.filter((pitch) => !seen.has(pitch.id));
  // Cozal Live Run leads Flow and Grid. Other pitches keep their published order.
  return leadWithCozal([...missing, ...live]);
}

export { isCozalPitch, leadWithCozal } from "@/lib/pitch-studio";

/** Pitches the signed-in person created, newest first. */
export async function listPitchesByCreator(userId: string): Promise<PitchRow[]> {
  const data = await pitchRows((columns) =>
    table("pitches").select(columns).eq("creator_id", userId).order("created_at", { ascending: false }).limit(60),
  );
  const names = await namesFor(data.map((row) => String(row.creator_id)));
  return data.map((row) => pitchFrom(row, names)).filter((pitch) => !isOoakPitch(pitch));
}

const PITCH_REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Square sends people back to /pitch/<slug>, so this accepts a slug or an id. */
export async function getPitch(id: string): Promise<PitchRow | null> {
  // A direct /pitch/ooak link should not bring the removed project back.
  if (/ooak/i.test(id)) return null;
  const column = PITCH_REF.test(id) ? "id" : "slug";
  const data = await pitchOne((columns) => table("pitches").select(columns).eq(column, id));
  if (!data) return null;
  const names = await namesFor([String(data.creator_id)]);
  const pitch = pitchFrom(data, names);
  return isOoakPitch(pitch) ? null : pitch;
}

export async function listProgress(ids: string[]): Promise<Map<string, ProgressRow>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const totals = new Map<string, ProgressRow>();
  if (unique.length === 0) return totals;
  const data = await rows(table("pitch_progress").select("pitch_id, total_pledged, backer_count, percent").in("pitch_id", unique));
  for (const row of data) {
    totals.set(String(row.pitch_id), {
      pitch_id: String(row.pitch_id),
      total_pledged: Number(row.total_pledged) || 0,
      backer_count: Number(row.backer_count) || 0,
      percent: Number(row.percent) || 0,
    });
  }
  return totals;
}

/** Paid supporters for the public pitch page. A missing function throws, so the page never invents names. */
export async function listPublicBackers(pitchId: string): Promise<PublicBacker[]> {
  if (!pitchId) return [];
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{
      data: Record<string, unknown>[] | null;
      error: { message: string } | null;
    }>;
  }).rpc("pitch_public_backers", { p_pitch_id: pitchId });
  if (error) throw new Error(error.message);
  return (data ?? []).map(publicBackerFrom);
}

export async function loadAgreement(): Promise<{ version: string; body: string }> {
  return loadAgreementVersion(AGREEMENT_VERSION);
}

export async function loadAgreementVersion(version: string): Promise<{ version: string; body: string }> {
  const { data, error } = await table("agreement_versions").select("version, body_md").eq("version", version).maybeSingle();
  if (error) throw new Error(error.message);
  if (data?.body_md) return { version: String(data.version), body: String(data.body_md) };
  // The sheet can show v3 before the SQL is applied. Checkout still requires the row.
  if (version === AGREEMENT_VERSION) return { version: AGREEMENT_VERSION, body: AGREEMENT_V3 };
  throw new Error("That agreement is not published yet.");
}

export type PitchWrite = {
  title: string;
  summary: string;
  cover: string | null;
  goalCad: number | null;
  deadline: string;
  rewards: RewardTier[];
  tokenizeInterest: boolean;
  milestones: {
    phase: string;
    title: string;
    deliverable?: string;
    targetDate: string;
    amountCad: string;
    percent: string;
  }[];
};

// Blank milestone amounts stay null instead of becoming 0.
function optionalNumber(raw: string): number | null {
  const value = Number(raw);
  return Number.isFinite(value) && raw !== "" ? value : null;
}

function milestonePayload(pitchId: string, milestones: PitchWrite["milestones"]) {
  return milestones
    .filter((item) => item.title.trim() && item.phase.trim())
    .map((item, index) => {
      return {
        pitch_id: pitchId,
        phase: item.phase.trim(),
        title: item.title.trim(),
        // Keep deliverable separate from the short title so imported text is not cut off.
        deliverable: item.deliverable?.trim() || null,
        target_date: item.targetDate || null,
        amount_cad: optionalNumber(item.amountCad),
        percent_of_goal: optionalNumber(item.percent),
        status: "planned",
        sort_order: index,
      };
    });
}

function savedGoal(goal: number | null): number | null {
  if (goal && goal > 0) return goal;
  return null;
}

export async function savePitchDraft(userId: string, draft: PitchWrite, existingId?: string | null): Promise<string> {
  const row = {
    creator_id: userId,
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    cover: draft.cover,
    goal_cad: savedGoal(draft.goalCad),
    deadline: new Date(`${draft.deadline}T23:59:59`).toISOString(),
    rewards: draft.rewards,
    tokenize_interest: draft.tokenizeInterest,
    status: "draft",
  };
  let id = existingId ?? null;
  if (!id) {
    const { data, error } = await table("pitches").insert({ ...row, slug: pitchSlug(draft.title) }).select("id").single();
    if (error || !data) throw new Error(error?.message || "The draft did not save.");
    id = String(data.id);
  } else {
    const { error } = await table("pitches").update(row).eq("id", id);
    if (error) throw new Error(error.message);
    await table("pitch_milestones").delete().eq("pitch_id", id);
  }
  const milestones = milestonePayload(id, draft.milestones);
  if (milestones.length) {
    const { error } = await table("pitch_milestones").insert(milestones);
    if (error) throw new Error(error.message);
  }
  return id;
}

export async function publishPitch(id: string): Promise<void> {
  const { error } = await table("pitches").update({ status: "live" }).eq("id", id);
  if (error) throw new Error(error.message);
}

export type PledgeReceipt = {
  id: string;
  amountCad: number;
  solCad: number | null;
  amountSol: number | null;
  quotedAt: string | null;
  txSignature: string | null;
};

function usableRate(rate: SolCadQuote | null | undefined): SolCadQuote | null {
  if (!rate || !(rate.solCad > 0) || !rate.quotedAt) return null;
  return rate;
}

export async function recordPledge(input: {
  pitchId: string;
  userId: string;
  amountCad: number;
  rewardTier: string | null;
  agreementVersion: string;
  rate?: SolCadQuote | null;
}): Promise<PledgeReceipt> {
  const quote = usableRate(input.rate);
  const amountSol = quote ? cadToSol(input.amountCad, quote.solCad) : null;
  // record_pledge writes the pledge and the agreement acceptance together.
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: string | null; error: { message: string } | null }>;
  }).rpc("record_pledge", {
    p_pitch_id: input.pitchId,
    p_amount_cad: input.amountCad,
    p_reward_tier: input.rewardTier,
    p_agreement_version: input.agreementVersion,
    p_accepted: true,
    p_cad_sol_rate: quote?.solCad ?? null,
    p_rate_at: quote?.quotedAt ?? null,
  });
  if (error || !data) {
    throw new Error(error?.message || "We couldn't save your pledge. Try again.");
  }
  noteSavedPledge(input.pitchId, input.amountCad);
  return {
    id: String(data),
    amountCad: input.amountCad,
    solCad: quote?.solCad ?? null,
    amountSol,
    quotedAt: quote?.quotedAt ?? null,
    txSignature: null,
  };
}

export async function attachDevnetReceipt(_pledgeId: string, _signature: string): Promise<void> {
  // Settlement columns are written only by edge functions. The sheet still shows the local signature.
}

function pledgeFrom(row: Record<string, unknown>): PledgeRow {
  return {
    id: String(row.id),
    pitch_id: String(row.pitch_id),
    backer_id: String(row.backer_id),
    amount_cad: Number(row.amount_cad),
    reward_tier: typeof row.reward_tier === "string" ? row.reward_tier : null,
    status: String(row.status),
    agreement_version: String(row.agreement_version ?? ""),
    agreement_accepted_at: String(row.agreement_accepted_at ?? ""),
    cad_sol_rate: numberOrNull(row.cad_sol_rate),
    rate_at: typeof row.rate_at === "string" ? row.rate_at : null,
    tx_signature: typeof row.tx_signature === "string" ? row.tx_signature : null,
    cluster: typeof row.cluster === "string" ? row.cluster : null,
    created_at: String(row.created_at ?? ""),
  };
}

const PLEDGE_COLUMNS = "id, pitch_id, backer_id, amount_cad, reward_tier, status, agreement_version, agreement_accepted_at, cad_sol_rate, rate_at, tx_signature, cluster, created_at";

export async function listMyPledges(): Promise<PledgeRow[]> {
  const data = await rows(table("pledges").select(PLEDGE_COLUMNS).order("created_at", { ascending: false }));
  return data.map(pledgeFrom);
}

export async function listPitchPledges(pitchId: string): Promise<PledgeRow[]> {
  const data = await rows(table("pledges").select(PLEDGE_COLUMNS).eq("pitch_id", pitchId).order("created_at", { ascending: false }));
  return data.map(pledgeFrom);
}

const MILESTONE_COLUMNS = "id, pitch_id, phase, title, target_date, amount_cad, percent_of_goal, status, sort_order";

// Read milestones, falling back if the deliverable column is not migrated yet.
async function milestoneRows(pitchId: string): Promise<Record<string, unknown>[]> {
  const listed = await table("pitch_milestones").select(`${MILESTONE_COLUMNS}, deliverable`).eq("pitch_id", pitchId).order("sort_order", { ascending: true });
  if (!listed.error) return listed.data ?? [];
  if (!/deliverable/i.test(listed.error.message)) throw new Error(listed.error.message);
  return rows(table("pitch_milestones").select(MILESTONE_COLUMNS).eq("pitch_id", pitchId).order("sort_order", { ascending: true }));
}

// Map a database row onto the milestone shape the UI already uses.
function milestoneFromRow(row: Record<string, unknown>): MilestoneRow {
  return {
    id: String(row.id),
    pitch_id: String(row.pitch_id),
    phase: String(row.phase),
    title: String(row.title),
    deliverable: typeof row.deliverable === "string" ? row.deliverable : null,
    target_date: typeof row.target_date === "string" ? row.target_date : null,
    amount_cad: numberOrNull(row.amount_cad),
    percent_of_goal: numberOrNull(row.percent_of_goal),
    status: String(row.status),
    sort_order: Number(row.sort_order) || 0,
  };
}

// House pitches still fall back to their built-in milestone lists when needed.
export async function listMilestones(pitchId: string): Promise<MilestoneRow[]> {
  const house = HOUSE_MILESTONES.filter((item) => item.pitch_id === pitchId);
  const mapped = (await milestoneRows(pitchId)).map(milestoneFromRow);
  if (pitchId === COZAL_PITCH_ID && !mapped.some((item) => item.phase === "Booking and routing")) return house;
  if (pitchId === RHOZELAND_PITCH_ID && !mapped.some((item) => item.phase === "Production kit and crew")) return house;
  if (pitchId === FUS_PITCH_ID && !mapped.some((item) => item.phase === "Season planning and booking")) return house;
  if (pitchId === SOLSTALGIA_PITCH_ID && !mapped.some((item) => item.phase === "The playable mall")) return house;
  if (pitchId === SERVER_PITCH_ID && !mapped.some((item) => item.phase === "Vector Festival 2025")) return house;
  return mapped.length ? mapped : house;
}

async function insertMilestones(payload: ReturnType<typeof milestonePayload>): Promise<void> {
  const saved = await table("pitch_milestones").insert(payload);
  if (!saved.error) return;
  // Older databases may not have the deliverable column yet.
  if (!/deliverable/i.test(saved.error.message)) throw new Error(saved.error.message);
  const fallback = payload.map(({ deliverable: _detail, ...row }) => row);
  const retry = await table("pitch_milestones").insert(fallback);
  if (retry.error) throw new Error(retry.error.message);
}

export async function replaceMilestones(pitchId: string, milestones: PitchWrite["milestones"]): Promise<void> {
  const { error: deleteError } = await table("pitch_milestones").delete().eq("pitch_id", pitchId);
  if (deleteError) throw new Error(deleteError.message);
  const payload = milestonePayload(pitchId, milestones);
  if (!payload.length) return;
  await insertMilestones(payload);
}

export async function markMilestoneDelivered(id: string): Promise<void> {
  const { error } = await table("pitch_milestones").update({ status: "delivered" }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function verifyMilestone(id: string, proof: string, rate: SolCadQuote | null): Promise<void> {
  const quote = usableRate(rate);
  const { error } = await (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }> }).rpc(
    "verify_pitch_milestone",
    {
      p_milestone_id: id,
      p_proof: proof,
      p_cad_sol_rate: quote?.solCad ?? null,
      p_rate_at: quote?.quotedAt ?? null,
    },
  );
  if (error) throw new Error(error.message);
}

export async function listMembers(pitchId: string): Promise<MemberRow[]> {
  const data = await rows(
    table("pitch_members").select("id, pitch_id, user_id, email, display_name, role, split_percent").eq("pitch_id", pitchId),
  );
  return data.map((row) => ({
    id: String(row.id),
    pitch_id: String(row.pitch_id),
    user_id: typeof row.user_id === "string" ? row.user_id : null,
    email: typeof row.email === "string" ? row.email : null,
    display_name: String(row.display_name),
    role: String(row.role),
    split_percent: Number(row.split_percent) || 0,
  }));
}

export async function listUpdates(pitchId: string): Promise<UpdateRow[]> {
  const data = await rows(
    table("pitch_updates").select("id, pitch_id, body, created_at").eq("pitch_id", pitchId).order("created_at", { ascending: false }),
  );
  return data.map((row) => ({
    id: String(row.id),
    pitch_id: String(row.pitch_id),
    body: String(row.body),
    created_at: String(row.created_at),
  }));
}

export async function postUpdate(pitchId: string, creatorId: string, body: string): Promise<void> {
  const { error } = await table("pitch_updates").insert({ pitch_id: pitchId, creator_id: creatorId, body: body.trim() });
  if (error) throw new Error(error.message);
}

export async function listReceipts(pitchId: string): Promise<ReceiptRow[]> {
  const data = await rows(
    table("completion_receipts").select("id, pitch_id, milestone_id, proof, verified_by, verified_at, amount_cad, cad_sol_rate, rate_at").eq("pitch_id", pitchId).order("verified_at", { ascending: false }),
  );
  return data.map((row) => ({
    id: String(row.id),
    pitch_id: String(row.pitch_id),
    milestone_id: String(row.milestone_id),
    proof: String(row.proof),
    verified_by: String(row.verified_by),
    verified_at: String(row.verified_at),
    amount_cad: Number(row.amount_cad) || 0,
    cad_sol_rate: numberOrNull(row.cad_sol_rate),
    rate_at: typeof row.rate_at === "string" ? row.rate_at : null,
  }));
}

export async function listSavedIds(): Promise<Set<string>> {
  const data = await rows(table("saved_pitches").select("pitch_id"));
  return new Set(data.map((row) => String(row.pitch_id)));
}

export async function savePitch(userId: string, pitchId: string): Promise<void> {
  const { error } = await table("saved_pitches").upsert({ user_id: userId, pitch_id: pitchId });
  if (error) throw new Error(error.message);
}

export async function closeDuePitches(): Promise<void> {
  await (supabase as unknown as { rpc: (fn: string) => Promise<unknown> }).rpc("close_due_pitches");
}

export async function followPitch(userId: string, pitchId: string): Promise<void> {
  const { error } = await table("pitch_follows").upsert({ user_id: userId, pitch_id: pitchId });
  if (error) throw new Error(error.message);
}

export async function isFollowing(pitchId: string): Promise<boolean> {
  const data = await rows(table("pitch_follows").select("pitch_id").eq("pitch_id", pitchId));
  return data.length > 0;
}

export async function unsavePitch(pitchId: string): Promise<void> {
  const { error } = await table("saved_pitches").delete().eq("pitch_id", pitchId);
  if (error) throw new Error(error.message);
}

type CountRpc = {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{
    data: Record<string, unknown>[] | null;
    error: { message: string } | null;
  }>;
};

function rpcCounts(fn: string, ids: string[], idKey: string, countKey: string): Promise<Map<string, number>> {
  if (ids.length === 0) return Promise.resolve(new Map());
  return (supabase as unknown as CountRpc).rpc(fn, { p_ids: ids }).then(({ data, error }) => {
    if (error) return new Map();
    return new Map((data ?? []).map((row) => [String(row[idKey]), Number(row[countKey]) || 0]));
  });
}

/** Public like totals. Missing SQL returns an empty map so the card still draws. */
export function likeCounts(ids: string[]): Promise<Map<string, number>> {
  return rpcCounts("pitch_like_counts", ids, "pitch_id", "like_count");
}

export async function listMyLikeIds(): Promise<Set<string>> {
  try {
    const data = await rows(table("pitch_likes").select("pitch_id"));
    return new Set(data.map((row) => String(row.pitch_id)));
  } catch {
    return new Set();
  }
}

export async function setPitchLike(userId: string, pitchId: string, liked: boolean): Promise<void> {
  if (liked) {
    const { error } = await table("pitch_likes").upsert({ user_id: userId, pitch_id: pitchId });
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await table("pitch_likes").delete().eq("pitch_id", pitchId);
  if (error) throw new Error(error.message);
}

/** Public follower totals for the people on a card. */
export function followerCounts(ids: string[]): Promise<Map<string, number>> {
  return rpcCounts("follow_counts", ids, "user_id", "follower_count");
}

export async function listMyFollowIds(): Promise<Set<string>> {
  try {
    const data = await rows(table("follows").select("following_id"));
    return new Set(data.map((row) => String(row.following_id)));
  } catch {
    return new Set();
  }
}

export async function setFollow(userId: string, followingId: string, on: boolean): Promise<void> {
  if (!followingId || userId === followingId) return;
  if (on) {
    const { error } = await table("follows").upsert({ follower_id: userId, following_id: followingId });
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await table("follows").delete().eq("following_id", followingId);
  if (error) throw new Error(error.message);
}

export type FlowPerson = {
  key: string;
  userId: string;
  name: string;
  role: string;
  bio: string | null;
  avatar: string | null;
  href: string | null;
};

function shortBio(value: string | null | undefined): string | null {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > 140 ? `${text.slice(0, 137).trim()}...` : text;
}

type PersonProfile = {
  user_id: string;
  display_name: string | null;
  username: string | null;
  avatar_url: string | null;
  bio: string | null;
  headline: string | null;
  primary_role: string | null;
};

function firstText(values: Array<string | null | undefined>, fallback: string): string {
  for (const value of values) {
    if (value && value.trim()) return value;
  }
  return fallback;
}

function samePerson(member: { user_id: string | null; display_name: string }, creatorId: string, creatorName: string): boolean {
  if (member.user_id === creatorId) return true;
  return member.display_name.trim().toLowerCase() === creatorName.trim().toLowerCase();
}

async function profilesFor(ids: string[]): Promise<Map<string, PersonProfile>> {
  if (ids.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("user_id, display_name, username, avatar_url, bio, headline, primary_role").in("user_id", ids);
  return new Map((data ?? []).map((profile) => [profile.user_id, profile]));
}

function creatorPerson(pitch: PitchRow, members: { user_id: string | null; role: string }[], creator: PersonProfile | undefined, creatorName: string): FlowPerson {
  const teamRole = members.find((member) => member.user_id === pitch.creator_id)?.role;
  return {
    key: `creator-${pitch.creator_id}`,
    userId: pitch.creator_id,
    name: creatorName,
    role: firstText([creator?.primary_role, teamRole], "Creator"),
    bio: shortBio(firstText([creator?.bio, creator?.headline], "")),
    avatar: creator?.avatar_url ?? null,
    href: creator ? `/profiles/${pitch.creator_id}` : null,
  };
}

function profileField(profile: PersonProfile | undefined, key: keyof PersonProfile): string {
  if (!profile) return "";
  const value = profile[key];
  if (typeof value !== "string") return "";
  return value;
}

function teammateHref(userId: string | null, profile: PersonProfile | undefined): string | null {
  if (!profile) return null;
  if (!userId) return null;
  return `/profiles/${userId}`;
}

function teammatePerson(member: { id: string; user_id: string | null; display_name: string; role: string }, profile: PersonProfile | undefined): FlowPerson {
  const userId = member.user_id ? member.user_id : "";
  return {
    key: member.id,
    userId,
    name: firstText([profileField(profile, "display_name"), profileField(profile, "username"), member.display_name], "Team"),
    role: firstText([member.role, profileField(profile, "primary_role")], "Team"),
    bio: shortBio(firstText([profileField(profile, "bio"), profileField(profile, "headline")], "")),
    avatar: profileField(profile, "avatar_url") ? profileField(profile, "avatar_url") : null,
    href: teammateHref(member.user_id, profile),
  };
}

function namedCast(pitchId: string): FlowPerson[] {
  return houseCast(pitchId).map((person, index) => ({
    key: `${pitchId}-${index}`,
    userId: "",
    name: person.name,
    role: person.role,
    bio: person.bio,
    avatar: null,
    href: null,
  }));
}

/** Creator first, then teammates who are a different person. */
export async function listFlowPeople(pitch: PitchRow): Promise<FlowPerson[]> {
  const cast = namedCast(pitch.id).filter((person) => !isBlockedPublicCopy(person.name));
  if (cast.length > 0) return cast;
  const members = await listMembers(pitch.id);
  const ids = [...new Set([pitch.creator_id, ...members.map((member) => member.user_id).filter((id): id is string => !!id)])];
  const byId = await profilesFor(ids);
  const creator = byId.get(pitch.creator_id);
  const creatorName = firstText([creator?.display_name, creator?.username, pitch.creator_name], "Rhozeland");
  const people = [creatorPerson(pitch, members, creator, creatorName)];
  for (const member of members) {
    if (samePerson(member, pitch.creator_id, creatorName)) continue;
    const profile = member.user_id ? byId.get(member.user_id) : undefined;
    people.push(teammatePerson(member, profile));
  }
  return people.filter((person) => !isBlockedPublicCopy(person.name));
}

export type SponsorPackage = {
  id: string;
  pitch_id: string;
  name: string;
  amount_cad: number;
  deliverables: string[];
  sort_order: number;
};

export type SponsorRequest = {
  id: string;
  pitch_id: string;
  company_name: string;
  contact_email: string;
  note: string;
  status: string;
  created_at: string;
};

export type InvestorInterestRow = {
  id: string;
  pitch_id: string;
  name: string;
  email: string;
  amount_range: string;
  accredited: string;
  note: string;
  created_at: string;
};

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string" && item.trim()).map((item) => String(item).trim());
}

/** Empty when the table is not there yet, so the Brand tab can say packages are coming. */
function fusPackages(): SponsorPackage[] {
  return FUS_PACKAGES.map((item, index) => ({
    id: item.id,
    pitch_id: FUS_PITCH_ID,
    name: item.name,
    amount_cad: item.amount_cad,
    deliverables: item.deliverables,
    sort_order: index,
  }));
}

function cozalPackages(): SponsorPackage[] {
  return COZAL_PACKAGES.map((item, index) => ({
    id: item.id,
    pitch_id: COZAL_PITCH_ID,
    name: item.name,
    amount_cad: item.amount_cad,
    deliverables: item.deliverables,
    sort_order: index,
  }));
}

export async function listPackages(pitchId: string): Promise<SponsorPackage[]> {
  // House Cozal packages follow the published deal room, even if an older catalog row is still in the database.
  if (pitchId === COZAL_PITCH_ID) return cozalPackages();
  try {
    const data = await rows(
      table("sponsorship_packages").select("id, pitch_id, name, amount_cad, deliverables, sort_order").eq("pitch_id", pitchId).order("sort_order"),
    );
    if (data.length === 0 && pitchId === FUS_PITCH_ID) return fusPackages();
    return data.map((row) => ({
      id: String(row.id),
      pitch_id: String(row.pitch_id),
      name: String(row.name),
      amount_cad: Number(row.amount_cad) || 0,
      deliverables: textList(row.deliverables),
      sort_order: Number(row.sort_order) || 0,
    }));
  } catch {
    if (pitchId === FUS_PITCH_ID) return fusPackages();
    return [];
  }
}

/** True, false, or null when the column is not in the database yet. */
export async function investorInterestOpen(pitchId: string): Promise<boolean | null> {
  const { data, error } = await table("pitches").select("investor_interest").eq("id", pitchId).maybeSingle();
  if (pitchId === COZAL_PITCH_ID) return true;
  if (error || !data || !("investor_interest" in data)) return null;
  return !!data.investor_interest;
}

export async function saveSponsorshipRequest(input: {
  pitchId: string;
  userId: string;
  packageId: string;
  company: string;
  email: string;
  note: string;
  agreementVersion: string;
}): Promise<void> {
  const { error } = await table("sponsorship_requests").insert({
    pitch_id: input.pitchId,
    package_id: input.packageId,
    user_id: input.userId,
    company_name: input.company.trim(),
    contact_email: input.email.trim(),
    note: input.note.trim(),
    status: "requested",
    agreement_version: input.agreementVersion,
    agreement_accepted_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function saveInvestorInterest(input: {
  pitchId: string;
  userId: string;
  name: string;
  email: string;
  amountRange: string;
  accredited: string;
  note: string;
}): Promise<void> {
  const { error } = await table("investor_interest").insert({
    pitch_id: input.pitchId,
    user_id: input.userId,
    name: input.name.trim(),
    email: input.email.trim(),
    amount_range: input.amountRange,
    accredited: input.accredited,
    note: input.note.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function listSponsorRequests(pitchId: string): Promise<SponsorRequest[]> {
  try {
    const data = await rows(
      table("sponsorship_requests").select("id, pitch_id, company_name, contact_email, note, status, created_at").eq("pitch_id", pitchId).order("created_at", { ascending: false }),
    );
    return data.map((row) => ({
      id: String(row.id),
      pitch_id: String(row.pitch_id),
      company_name: String(row.company_name),
      contact_email: String(row.contact_email),
      note: String(row.note ?? ""),
      status: String(row.status),
      created_at: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

/** Rhoze points from rhozeland.com. Hidden when that call does not answer. */
export async function loadPointsBalance(): Promise<{ available: boolean; points: number }> {
  try {
    const data = await invokeEdge<{ available?: boolean; points?: number }>("rhoze-points", {});
    const points = Math.floor(Number(data?.points) || 0);
    if (!data?.available || points < 0) return { available: false, points: 0 };
    return { available: true, points };
  } catch {
    return { available: false, points: 0 };
  }
}

/** Opens Square checkout. The card is charged there, and the pledge stays pending until the webhook. */
export async function startSquareCheckout(input: { pitchId: string; amountCad: number; rewardTier: string | null; points?: number }): Promise<string> {
  const data = await invokeEdge<{ url?: string }>("square-pledge-checkout", {
    pitchId: input.pitchId,
    amountCad: input.amountCad,
    rewardTier: input.rewardTier ?? "",
    points: input.points ?? 0,
  });
  if (!data?.url) throw new Error("Checkout did not start.");
  return data.url;
}

/** Accepts a brand request only after Square publishes the invoice. */
export async function invoiceBrandRequest(requestId: string): Promise<void> {
  await invokeEdge("square-brand-invoice", { requestId });
}

export async function setSponsorStatus(id: string, status: "accepted" | "declined"): Promise<void> {
  const { error } = await table("sponsorship_requests").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function listInvestorInterest(pitchId: string): Promise<InvestorInterestRow[]> {
  try {
    const data = await rows(
      table("investor_interest").select("id, pitch_id, name, email, amount_range, accredited, note, created_at").eq("pitch_id", pitchId).order("created_at", { ascending: false }),
    );
    return data.map((row) => ({
      id: String(row.id),
      pitch_id: String(row.pitch_id),
      name: String(row.name),
      email: String(row.email),
      amount_range: String(row.amount_range),
      accredited: String(row.accredited),
      note: String(row.note ?? ""),
      created_at: String(row.created_at),
    }));
  } catch {
    return [];
  }
}

export async function replacePackages(pitchId: string, packages: { name: string; amountCad: number; deliverables: string[] }[]): Promise<void> {
  const { error: cleared } = await table("sponsorship_packages").delete().eq("pitch_id", pitchId);
  if (cleared) throw new Error(cleared.message);
  if (packages.length === 0) return;
  const { error } = await table("sponsorship_packages").insert(packages.map((item, index) => ({
    pitch_id: pitchId,
    name: item.name.trim(),
    amount_cad: item.amountCad,
    deliverables: item.deliverables,
    sort_order: index,
  })));
  if (error) throw new Error(error.message);
}

export async function setInvestorInterestFlag(pitchId: string, open: boolean): Promise<void> {
  const { error } = await table("pitches").update({ investor_interest: open }).eq("id", pitchId);
  if (error) throw new Error(error.message);
}

export type PitchTrust = {
  track: TrackWork[];
  press: PressItem[];
  audience: Audience | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readTrack(value: unknown): TrackWork[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = asRecord(item);
    if (!row || typeof row.title !== "string") return [];
    const views = Number(row.views);
    if (!Number.isFinite(views)) return [];
    return [{
      title: row.title,
      views,
      source: typeof row.source === "string" ? row.source : "",
      as_of: typeof row.as_of === "string" ? row.as_of : "",
      url: typeof row.url === "string" ? row.url : undefined,
      case_study: typeof row.case_study === "string" ? row.case_study : undefined,
    }];
  });
}

function readPress(value: unknown): PressItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = asRecord(item);
    if (!row || typeof row.title !== "string" || !row.title.trim()) return [];
    return [{
      title: row.title,
      outlet: typeof row.outlet === "string" ? row.outlet : undefined,
      url: typeof row.url === "string" ? row.url : undefined,
    }];
  });
}

function readAudience(value: unknown): Audience | null {
  const row = asRecord(value);
  if (!row) return null;
  const who = typeof row.who === "string" ? row.who.trim() : "";
  const where = typeof row.where === "string" ? row.where.trim() : "";
  if (!who && !where) return null;
  return { who: who || undefined, where: where || undefined };
}

export async function loadPitchTrust(pitchId: string): Promise<PitchTrust> {
  const known = houseTrack(pitchId);
  const fallback = { track: known, press: housePress(pitchId), audience: null as Audience | null };
  try {
    const { data, error } = await table("pitches").select("track_record, press, audience").eq("id", pitchId).maybeSingle();
    if (error || !data) return fallback;
    const track = readTrack(data.track_record);
    const press = readPress(data.press);
    return {
      track: track.length ? track : fallback.track,
      press: press.length ? press : housePress(pitchId),
      audience: readAudience(data.audience),
    };
  } catch {
    return fallback;
  }
}

const CURATED_PITCHES = new Set([COZAL_PITCH_ID, SOLSTALGIA_PITCH_ID, SERVER_PITCH_ID, FUS_PITCH_ID, RHOZELAND_PITCH_ID]);

function curatedMedia(pitchId: string): PitchMediaItem[] {
  if (!CURATED_PITCHES.has(pitchId)) return [];
  if (pitchId === COZAL_PITCH_ID) return COZAL_MEDIA;
  return houseMedia(pitchId);
}

function mediaKind(value: unknown): "video" | "image" {
  if (value === "video") return "video";
  return "image";
}

function savedMedia(data: Record<string, unknown>[]): PitchMediaItem[] {
  return data.map((row) => ({
    id: String(row.id),
    kind: mediaKind(row.kind),
    url: String(row.url),
    caption: String(row.caption ?? ""),
    sort: Number(row.sort) || 0,
  }));
}

function withHouseFilms(pitchId: string, saved: PitchMediaItem[]): PitchMediaItem[] {
  const known = pitchId === COZAL_PITCH_ID ? COZAL_MEDIA : houseMedia(pitchId);
  const urls = new Set(saved.map((item) => item.url));
  const films = known.filter((item) => item.kind === "video" && !urls.has(item.url));
  return [...films, ...saved];
}

function mediaOnError(pitchId: string): PitchMediaItem[] {
  const filmed = houseMedia(pitchId);
  if (filmed.length) return filmed;
  if (pitchId === COZAL_PITCH_ID) return COZAL_MEDIA;
  return [];
}

async function coverMedia(pitchId: string): Promise<PitchMediaItem[]> {
  const { data } = await table("pitches").select("cover").eq("id", pitchId).maybeSingle();
  const cover = typeof data?.cover === "string" ? data.cover : "";
  if (!cover) return [];
  const kind = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(cover) ? "video" : "image";
  return [{ id: `${pitchId}-cover`, kind, url: cover, caption: "Cover", sort: 0 }];
}

export async function listPitchMedia(pitchId: string): Promise<PitchMediaItem[]> {
  // House pitches already have a curated set. Skip the pitch_media table for those.
  const curated = curatedMedia(pitchId);
  if (curated.length) return curated;
  try {
    const data = await rows(
      table("pitch_media").select("id, kind, url, caption, sort").eq("pitch_id", pitchId).order("sort"),
    );
    if (data.length === 0) return coverMedia(pitchId);
    return withHouseFilms(pitchId, savedMedia(data));
  } catch {
    const fallback = mediaOnError(pitchId);
    if (fallback.length) return fallback;
    return coverMedia(pitchId);
  }
}

export async function creatorIsVerified(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("profiles").select("verification_status").eq("user_id", userId).maybeSingle();
  if (error || !data) return false;
  return data.verification_status === "verified" || data.verification_status === "verified_pro";
}
