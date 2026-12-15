/**
 * Typed reads and writes for the pitch tables.
 * The generated Supabase types do not know these tables yet, so this file
 * is the type boundary. Callers get PitchRow and PledgeRow, not raw json.
 */
import { supabase } from "@/integrations/supabase/client";
import { cadToSol, type SolCadQuote } from "@/lib/coingecko";
import { AGREEMENT_VERSION, type PitchStatus } from "@/lib/pitch-status";
import { noteSavedPledge } from "@/lib/pitch-intake";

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
};

export type MilestoneRow = {
  id: string;
  pitch_id: string;
  phase: string;
  title: string;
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

const PITCH_COLUMNS = "id, creator_id, slug, title, summary, cover, goal_cad, deadline, rewards, tokenize_interest, status, is_demo, created_at, published_at, story, cultural_context, contribution";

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

function pitchFrom(row: Record<string, unknown>, names: Map<string, string>): PitchRow {
  return {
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
    creator_name: row.is_demo ? "Rhozeland" : names.get(String(row.creator_id)) ?? null,
    story: typeof row.story === "string" ? row.story : null,
    cultural_context: typeof row.cultural_context === "string" ? row.cultural_context : null,
    contribution: typeof row.contribution === "string" ? row.contribution : null,
  };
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

export async function listLivePitches(): Promise<PitchRow[]> {
  const data = await rows(
    table("pitches").select(PITCH_COLUMNS).in("status", ["live", "funded", "missed"]).order("published_at", { ascending: false }).limit(60),
  );
  const names = await namesFor(data.map((row) => String(row.creator_id)));
  return data.map((row) => pitchFrom(row, names));
}

export async function getPitch(id: string): Promise<PitchRow | null> {
  const { data, error } = await table("pitches").select(PITCH_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const names = await namesFor([String(data.creator_id)]);
  return pitchFrom(data, names);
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

export async function loadAgreement(): Promise<{ version: string; body: string }> {
  const { data, error } = await table("agreement_versions").select("version, body_md").eq("version", AGREEMENT_VERSION).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.body_md) throw new Error("The backer agreement is not published yet.");
  return { version: String(data.version), body: String(data.body_md) };
}

export type PitchWrite = {
  title: string;
  summary: string;
  cover: string | null;
  goalCad: number;
  deadline: string;
  rewards: RewardTier[];
  tokenizeInterest: boolean;
  milestones: {
    phase: string;
    title: string;
    targetDate: string;
    amountCad: string;
    percent: string;
  }[];
};

function milestonePayload(pitchId: string, milestones: PitchWrite["milestones"]) {
  return milestones
    .filter((item) => item.title.trim() && item.phase.trim())
    .map((item, index) => {
      const amount = Number(item.amountCad);
      const percent = Number(item.percent);
      return {
        pitch_id: pitchId,
        phase: item.phase.trim(),
        title: item.title.trim(),
        target_date: item.targetDate || null,
        amount_cad: Number.isFinite(amount) && item.amountCad !== "" ? amount : null,
        percent_of_goal: Number.isFinite(percent) && item.percent !== "" ? percent : null,
        status: "planned",
        sort_order: index,
      };
    });
}

export async function savePitchDraft(userId: string, draft: PitchWrite, existingId?: string | null): Promise<string> {
  const row = {
    creator_id: userId,
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    cover: draft.cover,
    goal_cad: draft.goalCad,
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

export async function attachDevnetReceipt(pledgeId: string, signature: string): Promise<void> {
  const { error } = await table("pledges").update({
    tx_signature: signature,
    cluster: "devnet",
  }).eq("id", pledgeId);
  if (error) throw new Error(error.message);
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

export async function listMilestones(pitchId: string): Promise<MilestoneRow[]> {
  const data = await rows(
    table("pitch_milestones").select("id, pitch_id, phase, title, target_date, amount_cad, percent_of_goal, status, sort_order").eq("pitch_id", pitchId).order("sort_order", { ascending: true }),
  );
  return data.map((row) => ({
    id: String(row.id),
    pitch_id: String(row.pitch_id),
    phase: String(row.phase),
    title: String(row.title),
    target_date: typeof row.target_date === "string" ? row.target_date : null,
    amount_cad: numberOrNull(row.amount_cad),
    percent_of_goal: numberOrNull(row.percent_of_goal),
    status: String(row.status),
    sort_order: Number(row.sort_order) || 0,
  }));
}

export async function replaceMilestones(pitchId: string, milestones: PitchWrite["milestones"]): Promise<void> {
  const { error: deleteError } = await table("pitch_milestones").delete().eq("pitch_id", pitchId);
  if (deleteError) throw new Error(deleteError.message);
  const payload = milestonePayload(pitchId, milestones);
  if (!payload.length) return;
  const { error } = await table("pitch_milestones").insert(payload);
  if (error) throw new Error(error.message);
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
