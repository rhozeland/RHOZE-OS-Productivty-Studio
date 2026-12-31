/** Writes mapped rhozeland.com pieces onto a draft pitch. */
import type { ServiceClient } from "./edge-auth.ts";
import type { ImportFile, MappedImport } from "./rhozeland-import-map.ts";

type Admin = ServiceClient;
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

async function insertRows(admin: Admin, table: string, pitchId: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  await admin.from(table).insert(rows.map((item) => ({ ...item, pitch_id: pitchId })));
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

export async function writeMappedPieces(job: WriteJob) {
  await insertRows(job.admin, "pitch_milestones", job.pitchId, job.mapped.milestones);
  await insertRows(job.admin, "pitch_members", job.pitchId, job.mapped.members);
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

async function loadDraftPitch(admin: Admin, pitchId: string): Promise<PitchBits | null> {
  const withHash = await admin.from("pitches").select("id, status, cover, summary, creator_id, goal_cad, imported_summary_hash").eq("id", pitchId).maybeSingle();
  if (!withHash.error) return withHash.data as PitchBits | null;
  // Older databases may not have the hash column yet. Keep the previous fill rules.
  if (!/imported_summary_hash/i.test(withHash.error.message ?? "")) return null;
  const fallback = await admin.from("pitches").select("id, status, cover, summary, creator_id, goal_cad").eq("id", pitchId).maybeSingle();
  return (fallback.data as PitchBits | null) ?? null;
}

async function saveDraftPatch(admin: Admin, pitchId: string, patch: Record<string, unknown>) {
  const saved = await admin.from("pitches").update(patch).eq("id", pitchId);
  if (!saved.error) return;
  if (!/imported_summary_hash/i.test(saved.error.message ?? "")) return;
  const { imported_summary_hash: _hash, ...rest } = patch;
  await admin.from("pitches").update(rest).eq("id", pitchId);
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

export async function fillDraft(job: WriteJob) {
  const pitch = await loadDraftPitch(job.admin, job.pitchId);
  if (!pitch) return;
  if (!canFillDraft(pitch, job.userId)) return;
  await saveDraftPatch(job.admin, job.pitchId, await draftPatch(pitch, job.mapped));
  await writeMappedPieces({ ...job, mapped: await missingPieces(job) });
}
