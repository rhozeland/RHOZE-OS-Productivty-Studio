/** Writes mapped rhozeland.com pieces onto a draft pitch. */
import type { ServiceClient } from "./edge-auth.ts";
import type { ImportFile, MappedImport } from "./rhozeland-import-map.ts";

type Admin = ServiceClient;
type PitchBits = { cover?: string | null; summary?: string | null; goal_cad?: unknown; creator_id?: string; status?: string };
type CopyResult = { storagePath: string | null; status: string };
type WriteJob = { admin: Admin; userId: string; pitchId: string; mapped: MappedImport };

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

function draftPatch(pitch: PitchBits, mapped: MappedImport) {
  const patch: Record<string, unknown> = { rhozeland_seller: false };
  if (!pitch.cover && mapped.cover) patch.cover = mapped.cover;
  // Keep a description the creator already saved. Fill it only when the draft is blank.
  if (!String(pitch.summary ?? "").trim() && mapped.summary) patch.summary = mapped.summary;
  if (!placeholderGoal(pitch.goal_cad)) return patch;
  // Drop the old CA$1 placeholder. Leave a real goal the owner already set.
  patch.goal_cad = mapped.goal_cad && mapped.goal_cad > 0 ? mapped.goal_cad : null;
  return patch;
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
  const { data: pitch } = await job.admin.from("pitches").select("id, status, cover, summary, creator_id, goal_cad").eq("id", job.pitchId).maybeSingle();
  if (!pitch) return;
  if (!canFillDraft(pitch, job.userId)) return;
  await job.admin.from("pitches").update(draftPatch(pitch, job.mapped)).eq("id", job.pitchId);
  await writeMappedPieces({ ...job, mapped: await missingPieces(job) });
}
