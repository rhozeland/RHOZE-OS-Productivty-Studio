/** Writes mapped rhozeland.com pieces onto a draft pitch. */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImportFile, MappedImport } from "./rhozeland-import-map.ts";

/** Service-role client. Typed from the installed package so this module type-checks outside Deno. */
type Admin = SupabaseClient;
type PitchBits = {
  cover?: string | null;
  summary?: string | null;
  goal_cad?: unknown;
  creator_id?: string;
  status?: string;
  imported_summary_hash?: string | null;
};
type CopyResult = { storagePath: string | null; status: string };
type WriteJob = { admin: Admin; userId: string; pitchId: string; mapped: MappedImport };

/** SHA-256 hex of the imported description, so a later refill can tell edits from the last snapshot. */
export async function summaryHash(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "file";
}

async function uploadBytes(admin: Admin, path: string, bytes: Uint8Array): Promise<CopyResult> {
  const uploaded = await admin.storage.from("rhozeland-imports").upload(path, bytes, { upsert: true });
  if (uploaded.error) return { storagePath: null, status: "failed" };
  return { storagePath: path, status: "copied" };
}

async function copyHttpsFile(admin: Admin, path: string, url: string): Promise<CopyResult> {
  const blob = await fetch(url);
  if (!blob.ok) return { storagePath: null, status: "failed" };
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (bytes.byteLength > 200 * 1024 * 1024) return { storagePath: null, status: "listed" };
  return uploadBytes(admin, path, bytes);
}

async function copyFile(job: WriteJob, file: ImportFile): Promise<CopyResult> {
  if (!file.url) return { storagePath: null, status: "listed" };
  if (!/^https:\/\//i.test(file.url)) return { storagePath: null, status: "listed" };
  const path = `${job.userId}/${job.pitchId}/${safeName(file.name ?? file.id ?? "file")}`;
  try {
    return await copyHttpsFile(job.admin, path, file.url);
  } catch {
    return { storagePath: null, status: "failed" };
  }
}

function joinedTitle(item: Record<string, unknown>) {
  const title = String(item.title ?? "");
  const detail = String(item.deliverable ?? "");
  if (!detail) return title;
  return `${title}: ${detail}`.slice(0, 600);
}

async function insertRows(admin: Admin, table: string, pitchId: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const payload: Record<string, unknown>[] = rows.map((item) => ({ ...item, pitch_id: pitchId }));
  const saved = await admin.from(table).insert(payload);
  if (!saved.error) return;
  if (table !== "pitch_milestones") return;
  if (!/deliverable/i.test(saved.error.message ?? "")) return;
  // Older databases may not have the deliverable column yet. Keep the full joined text.
  await admin.from(table).insert(payload.map((item) => {
    const { deliverable: _detail, ...rest } = item;
    return { ...rest, title: joinedTitle(item) };
  }));
}

async function insertFiles(job: WriteJob) {
  for (const file of job.mapped.files) {
    const copied = await copyFile(job, file);
    await job.admin.from("pitch_import_files").insert({
      pitch_id: job.pitchId,
      user_id: job.userId,
      source_id: file.id ?? null,
      name: file.name ?? "File",
      kind: file.kind ?? "file",
      size_bytes: file.size ?? null,
      storage_path: copied.storagePath,
      status: copied.status,
    });
  }
}

function membersForWrite(job: WriteJob) {
  return job.mapped.members.map((member) => (
    member.role === "Creator" ? { ...member, user_id: job.userId } : member
  ));
}

export async function writeMappedPieces(job: WriteJob) {
  await insertRows(job.admin, "pitch_milestones", job.pitchId, job.mapped.milestones);
  await insertRows(job.admin, "pitch_members", job.pitchId, membersForWrite(job));
  await insertRows(job.admin, "pitch_media", job.pitchId, job.mapped.media);
  await insertFiles(job);
}

function canFillDraft(pitch: PitchBits | null, userId: string) {
  if (!pitch) return false;
  if (pitch.creator_id !== userId) return false;
  return pitch.status === "draft";
}

function placeholderGoal(goal: unknown) {
  return !(Number(goal) > 1);
}

/**
 * True when this draft still has the last imported description.
 * A blank draft can take the new snapshot. A creator edit must stay.
 * A missing hash means we cannot prove the text is unedited, so leave it.
 */
export async function canRefreshImportedSummary(pitch: PitchBits, mapped: MappedImport): Promise<boolean> {
  if (pitch.status !== "draft") return false;
  if (!mapped.summary) return false;
  const current = String(pitch.summary ?? "");
  if (!current.trim()) return true;
  const lastHash = String(pitch.imported_summary_hash ?? "").trim();
  if (!lastHash) return false;
  return (await summaryHash(current)) === lastHash;
}

async function draftPatch(pitch: PitchBits, mapped: MappedImport) {
  const patch: Record<string, unknown> = { rhozeland_seller: false };
  if (!pitch.cover && mapped.cover) patch.cover = mapped.cover;
  // Refresh the description only when the creator has not edited it since import.
  if (await canRefreshImportedSummary(pitch, mapped)) {
    patch.summary = mapped.summary;
    patch.imported_summary_hash = await summaryHash(mapped.summary);
  }
  if (!placeholderGoal(pitch.goal_cad)) return patch;
  // Drop the old CA$1 placeholder. Leave a real goal the owner already set.
  patch.goal_cad = mapped.goal_cad && mapped.goal_cad > 0 ? mapped.goal_cad : null;
  return patch;
}

async function loadDraftPitch(job: WriteJob): Promise<PitchBits | null> {
  const withHash = await job.admin.from("pitches").select("id, status, cover, summary, creator_id, goal_cad, imported_summary_hash").eq("id", job.pitchId).maybeSingle();
  if (!withHash.error) return withHash.data as PitchBits | null;
  // Older databases may not have the hash column yet. Keep the previous fill rules.
  if (!/imported_summary_hash/i.test(withHash.error.message ?? "")) return null;
  const fallback = await job.admin.from("pitches").select("id, status, cover, summary, creator_id, goal_cad").eq("id", job.pitchId).maybeSingle();
  return (fallback.data as PitchBits | null) ?? null;
}

async function saveDraftPatch(job: WriteJob, patch: Record<string, unknown>) {
  const saved = await job.admin.from("pitches").update(patch).eq("id", job.pitchId);
  if (!saved.error) return;
  if (!/imported_summary_hash/i.test(saved.error.message ?? "")) return;
  const { imported_summary_hash: _hash, ...rest } = patch;
  await job.admin.from("pitches").update(rest).eq("id", job.pitchId);
}

async function rowCount(admin: Admin, table: string, pitchId: string) {
  const { count } = await admin.from(table).select("id", { count: "exact", head: true }).eq("pitch_id", pitchId);
  return count ?? 0;
}

async function missingPieces(job: WriteJob): Promise<MappedImport> {
  const miles = await rowCount(job.admin, "pitch_milestones", job.pitchId);
  const members = await rowCount(job.admin, "pitch_members", job.pitchId);
  const media = await rowCount(job.admin, "pitch_media", job.pitchId);
  const files = await rowCount(job.admin, "pitch_import_files", job.pitchId);
  return {
    ...job.mapped,
    milestones: miles ? [] : job.mapped.milestones,
    members: members ? [] : job.mapped.members,
    media: media ? [] : job.mapped.media,
    files: files ? [] : job.mapped.files,
  };
}

function joinedMilestone(mapped: { title: string; deliverable: string | null }) {
  if (!mapped.deliverable) return mapped.title;
  return `${mapped.title}: ${mapped.deliverable}`;
}

export function importedMilestoneNeedsRefill(stored: { title: string; deliverable: string }, mapped: { title: string; deliverable: string | null }) {
  const joined = joinedMilestone(mapped);
  if (stored.title === mapped.title && stored.deliverable === (mapped.deliverable ?? "")) return false;
  // Old imports stored "title: deliverable", sometimes cut at 180 characters.
  if (stored.title === joined || stored.title === joined.slice(0, 180)) return true;
  if (stored.title === mapped.title && !stored.deliverable) return true;
  return false;
}

/** A stored milestone row: the detail column is absent on databases that predate it. */
type MilestoneRow = { id: unknown; title: unknown; deliverable?: unknown; sort_order: unknown };

async function loadMilestoneRows(job: WriteJob): Promise<MilestoneRow[]> {
  const withDetail = await job.admin.from("pitch_milestones").select("id, title, deliverable, sort_order").eq("pitch_id", job.pitchId);
  if (!withDetail.error) return (withDetail.data ?? []) as MilestoneRow[];
  const fallback = await job.admin.from("pitch_milestones").select("id, title, sort_order").eq("pitch_id", job.pitchId);
  return (fallback.data ?? []) as MilestoneRow[];
}

async function saveImportedMilestone(job: WriteJob, row: { id: string; mapped: { title: string; deliverable: string | null; target_date: string | null } }) {
  const saved = await job.admin.from("pitch_milestones").update({ title: row.mapped.title, deliverable: row.mapped.deliverable, target_date: row.mapped.target_date }).eq("id", row.id);
  if (!saved.error) return;
  if (!/deliverable/i.test(saved.error.message ?? "")) return;
  await job.admin.from("pitch_milestones").update({ title: joinedMilestone(row.mapped).slice(0, 600), target_date: row.mapped.target_date }).eq("id", row.id);
}

async function refreshImportedMilestones(job: WriteJob) {
  for (const row of await loadMilestoneRows(job)) {
    const mapped = job.mapped.milestones.find((item) => item.sort_order === Number(row.sort_order));
    if (!mapped) continue;
    if (!importedMilestoneNeedsRefill({ title: String(row.title ?? ""), deliverable: String(row.deliverable ?? "") }, mapped)) continue;
    await saveImportedMilestone(job, { id: String(row.id), mapped });
  }
}

function ownerListed(check: { rows: { user_id?: string | null; display_name?: string | null; role?: string | null }[]; userId: string; ownerName: string }) {
  return check.rows.some((row) => row.user_id === check.userId) || check.rows.some((row) => row.role === "Creator" && row.display_name === check.ownerName);
}

async function ensureOwnerMember(job: WriteJob) {
  const owner = job.mapped.members.find((member) => member.role === "Creator");
  if (!owner) return;
  const { data } = await job.admin.from("pitch_members").select("id, user_id, display_name, role").eq("pitch_id", job.pitchId);
  if (ownerListed({ rows: data ?? [], userId: job.userId, ownerName: owner.display_name })) return;
  await job.admin.from("pitch_members").insert({ ...owner, user_id: job.userId, pitch_id: job.pitchId });
}

export async function fillDraft(job: WriteJob) {
  const pitch = await loadDraftPitch(job);
  if (!pitch) return;
  if (!canFillDraft(pitch, job.userId)) return;
  await saveDraftPatch(job, await draftPatch(pitch, job.mapped));
  await writeMappedPieces({ ...job, mapped: await missingPieces(job) });
  await refreshImportedMilestones(job);
  await ensureOwnerMember(job);
}
