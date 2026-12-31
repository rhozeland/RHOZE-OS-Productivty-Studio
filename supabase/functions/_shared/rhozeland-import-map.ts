/**
 * Maps a rhozeland.com handoff-export snapshot and handoff-files payload
 * onto the Rhoze pitch rows. The creator's original description is kept as-is.
 */

export type ImportFile = {
  id?: string;
  name?: string;
  kind?: string;
  url?: string | null;
  size?: number | null;
  open_on_rhozeland?: boolean;
};

export type ImportMilestone = {
  phase: string;
  title: string;
  target_date: string | null;
  amount_cad: number | null;
  percent_of_goal: number | null;
  status: "planned" | "in_progress" | "delivered" | "verified";
  sort_order: number;
};

export type ImportMember = {
  display_name: string;
  role: string;
  email: string | null;
  split_percent: number;
};

export type ImportMedia = {
  kind: "image" | "video";
  url: string;
  caption: string;
  sort: number;
};

export type MappedImport = {
  title: string;
  summary: string;
  cover: string | null;
  video: string | null;
  goal_cad: number | null;
  deadline: string;
  milestones: ImportMilestone[];
  members: ImportMember[];
  files: ImportFile[];
  media: ImportMedia[];
};

type Rec = Record<string, unknown>;

function rec(value: unknown): Rec {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Rec;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!/^https:\/\//i.test(raw)) return null;
  return raw;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function firstText(values: unknown[]): string {
  for (const value of values) {
    const next = text(value);
    if (next) return next;
  }
  return "";
}

/** True when the URL looks like a film, not a still. */
export function isVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url);
}

function firstHttps(values: unknown[]): string | null {
  for (const value of values) {
    const url = httpsUrl(value);
    if (url) return url;
  }
  return null;
}

function dayStamp(value: unknown): string | null {
  const day = text(value).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  return null;
}

function fallbackDeadline(): string {
  const next = new Date();
  next.setDate(next.getDate() + 90);
  return next.toISOString();
}

function deadlineFrom(snapshot: Rec): string {
  const pitch = rec(snapshot.pitch);
  const project = rec(snapshot.project);
  const day = dayStamp(pitch.deadline_at) || dayStamp(pitch.deadline) || dayStamp(project.deadline);
  if (day) return new Date(`${day}T23:59:59.000Z`).toISOString();
  return fallbackDeadline();
}

function positiveGoal(value: unknown): number | null {
  if (value == null || value === "") return null;
  const goal = Number(value);
  if (!Number.isFinite(goal) || goal <= 0) return null;
  return goal;
}

/** A blank or zero goal stays unset. Never invent CA$1. */
export function goalFrom(snapshot: Rec): number | null {
  const pitch = rec(snapshot.pitch);
  const project = rec(snapshot.project);
  return positiveGoal(pitch.goal_cad) ?? positiveGoal(project.goal_cad) ?? positiveGoal(snapshot.goal_cad);
}

function originalSummary(snapshot: Rec): string {
  const project = rec(snapshot.project);
  // Keep the creator's own words. Do not swap in a rewritten pitch line.
  return firstText([project.summary, project.description, project.making, snapshot.summary]);
}

function coverCandidates(snapshot: Rec, filesPayload: Rec): unknown[] {
  const project = rec(snapshot.project);
  const fileProject = rec(filesPayload.project);
  return [
    project.cover_url, project.cover, project.video_url, project.video, snapshot.cover_url,
    fileProject.cover_url, fileProject.cover, fileProject.video_url,
  ];
}

function fileSize(row: Rec): number | null {
  const size = Number(row.size ?? row.size_bytes);
  if (!Number.isFinite(size)) return null;
  return size;
}

function fileFrom(row: Rec): ImportFile {
  return {
    id: text(row.id) || undefined,
    name: text(row.name) || "File",
    kind: text(row.kind) || "file",
    url: httpsUrl(row.url),
    size: fileSize(row),
    open_on_rhozeland: row.open_on_rhozeland === true,
  };
}

function mergeFile(prev: ImportFile | undefined, item: ImportFile): ImportFile {
  return {
    id: item.id || prev?.id,
    name: item.name || prev?.name || "File",
    kind: item.kind || prev?.kind || "file",
    url: item.url || prev?.url || null,
    size: item.size ?? prev?.size ?? null,
    open_on_rhozeland: item.open_on_rhozeland || prev?.open_on_rhozeland,
  };
}

function addFile(byId: Map<string, ImportFile>, extras: ImportFile[], row: Rec) {
  const item = fileFrom(row);
  if (!item.id) {
    extras.push(item);
    return;
  }
  byId.set(item.id, mergeFile(byId.get(item.id), item));
}

/** Prefer signed download links from handoff-files, and keep snapshot rows that files omitted. */
export function mergeImportFiles(snapshot: Rec, filesPayload: Rec): ImportFile[] {
  const byId = new Map<string, ImportFile>();
  const extras: ImportFile[] = [];
  for (const row of list(snapshot.files)) addFile(byId, extras, rec(row));
  for (const row of list(filesPayload.files)) addFile(byId, extras, rec(row));
  return [...byId.values(), ...extras].slice(0, 40);
}

function knownStatus(raw: string): ImportMilestone["status"] | null {
  if (raw === "planned" || raw === "in_progress" || raw === "delivered" || raw === "verified") return raw;
  return null;
}

function fundedPercent(row: Rec): number | null {
  return positiveGoal(row.funded_percent) ?? positiveGoal(row.percent_funded) ?? positiveGoal(row.percent);
}

function milestoneStatus(row: Rec): ImportMilestone["status"] {
  const raw = text(row.status).toLowerCase().replace(/\s+/g, "_");
  const known = knownStatus(raw);
  if (known) return known;
  const funded = fundedPercent(row);
  if (funded != null && funded < 100) return "in_progress";
  if (raw.includes("fund") || raw.includes("progress")) return "in_progress";
  if (raw.includes("done") || raw.includes("complete") || raw.includes("deliver")) return "delivered";
  return "planned";
}

function milestonePercent(row: Rec): number | null {
  const raw = row.percent_of_goal ?? row.percent ?? row.funded_percent ?? row.percent_funded;
  if (raw == null || raw === "") return null;
  const value = Number(String(raw).replace("%", ""));
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return value;
}

function milestoneTitle(row: Rec): string {
  const title = firstText([row.title, row.name]) || "Milestone";
  const detail = text(row.deliverable);
  if (detail && detail !== title) return `${title}: ${detail}`.slice(0, 180);
  return title.slice(0, 180);
}

function milestoneFrom(item: unknown, index: number): ImportMilestone {
  const row = rec(item);
  return {
    phase: text(row.phase) || "Production",
    title: milestoneTitle(row),
    target_date: dayStamp(row.target_date) || dayStamp(row.due_on) || dayStamp(row.due_at) || dayStamp(row.date),
    amount_cad: null,
    percent_of_goal: milestonePercent(row),
    status: milestoneStatus(row),
    sort_order: index,
  };
}

export function mapMilestones(snapshot: Rec): ImportMilestone[] {
  return list(snapshot.roadmap).map(milestoneFrom).filter((item) => item.title.length > 0);
}

function roleName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const row = rec(value);
  return firstText([row.role, row.name, row.title, row.role_name]);
}

function memberKey(display: string, role: string): string {
  return `${display.toLowerCase()}|${role.toLowerCase()}`;
}

function pushMember(out: ImportMember[], seen: Set<string>, member: ImportMember) {
  if (!member.display_name) return;
  const key = memberKey(member.display_name, member.role);
  if (seen.has(key)) return;
  seen.add(key);
  out.push(member);
}

function teamMember(item: unknown): ImportMember {
  const row = rec(item);
  return {
    display_name: firstText([row.name, row.display_name]).slice(0, 120),
    role: (text(row.role) || "Collaborator").slice(0, 80),
    email: text(row.email).toLowerCase() || null,
    split_percent: 0,
  };
}

function openRoleMember(item: unknown): ImportMember {
  const role = roleName(item).slice(0, 120);
  // Open roles have no person yet. Store the role title so Model and Photographer still show.
  return { display_name: role, role: "Open role", email: null, split_percent: 0 };
}

function roleSources(snapshot: Rec): unknown[] {
  const project = rec(snapshot.project);
  const answers = rec(snapshot.answers ?? project.answers);
  return [snapshot.roles, snapshot.open_roles, project.roles, project.open_roles, answers.roles];
}

export function mapMembers(snapshot: Rec): ImportMember[] {
  const project = rec(snapshot.project);
  const members: ImportMember[] = [];
  const seen = new Set<string>();
  for (const item of list(snapshot.team).concat(list(project.team))) pushMember(members, seen, teamMember(item));
  for (const group of roleSources(snapshot)) {
    for (const item of list(group)) pushMember(members, seen, openRoleMember(item));
  }
  return members;
}

function fileLooksVideo(file: ImportFile): boolean {
  const kind = text(file.kind).toLowerCase();
  if (kind.includes("video") || kind === "film") return true;
  return isVideoUrl(file.url);
}

function fileLooksImage(file: ImportFile): boolean {
  const kind = text(file.kind).toLowerCase();
  if (kind.includes("image") || kind.includes("photo") || kind.includes("cover") || kind === "still") return true;
  return !!file.url && /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(file.url);
}

function firstFileUrl(files: ImportFile[], match: (file: ImportFile) => boolean): string | null {
  return files.find((file) => match(file) && file.url)?.url ?? null;
}

function pickVideo(coverGuess: string | null, project: Rec, files: ImportFile[]): string | null {
  if (coverGuess && isVideoUrl(coverGuess)) return coverGuess;
  return httpsUrl(project.video_url) || httpsUrl(project.video) || firstFileUrl(files, fileLooksVideo);
}

function pickCover(coverGuess: string | null, video: string | null, files: ImportFile[]): string | null {
  if (coverGuess && !isVideoUrl(coverGuess)) return coverGuess;
  return firstFileUrl(files, fileLooksImage) || video;
}

function mediaFromCover(cover: string | null, video: string | null): ImportMedia[] {
  const media: ImportMedia[] = [];
  if (video) media.push({ kind: "video", url: video, caption: "Project film", sort: 0 });
  if (cover && cover !== video) {
    media.push({ kind: isVideoUrl(cover) ? "video" : "image", url: cover, caption: "Cover", sort: media.length });
  }
  return media;
}

export function mapHandoffImport(snapshotInput: unknown, filesInput: unknown = {}): MappedImport {
  const snapshot = rec(snapshotInput);
  const filesPayload = rec(filesInput);
  const project = rec(snapshot.project);
  const files = mergeImportFiles(snapshot, filesPayload);
  const coverGuess = firstHttps(coverCandidates(snapshot, filesPayload));
  const video = pickVideo(coverGuess, project, files);
  const cover = pickCover(coverGuess, video, files);
  const title = firstText([project.title, snapshot.title]) || "Imported project";

  return {
    title: title.slice(0, 120),
    summary: originalSummary(snapshot).slice(0, 4000),
    cover,
    video,
    goal_cad: goalFrom(snapshot),
    deadline: deadlineFrom(snapshot),
    milestones: mapMilestones(snapshot),
    members: mapMembers(snapshot),
    files,
    media: mediaFromCover(cover, video),
  };
}
