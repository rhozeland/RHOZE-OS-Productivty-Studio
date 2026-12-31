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

function deadlineFrom(snapshot: Rec): string {
  const pitch = rec(snapshot.pitch);
  const project = rec(snapshot.project);
  const raw = text(pitch.deadline_at) || text(pitch.deadline) || text(project.deadline);
  const day = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Date(`${day}T23:59:59.000Z`).toISOString();
  const next = new Date();
  next.setDate(next.getDate() + 90);
  return next.toISOString();
}

/** A blank or zero goal stays unset. Never invent CA$1. */
export function goalFrom(snapshot: Rec): number | null {
  const pitch = rec(snapshot.pitch);
  const project = rec(snapshot.project);
  const raw = pitch.goal_cad ?? project.goal_cad ?? snapshot.goal_cad;
  if (raw == null || raw === "") return null;
  const goal = Number(raw);
  if (!Number.isFinite(goal) || goal <= 0) return null;
  return goal;
}

function originalSummary(snapshot: Rec): string {
  const project = rec(snapshot.project);
  // Keep the creator's own words. Do not swap in a rewritten pitch line.
  return text(project.summary) || text(project.description) || text(project.making) || text(snapshot.summary);
}

function coverCandidates(snapshot: Rec, filesPayload: Rec): unknown[] {
  const project = rec(snapshot.project);
  const fileProject = rec(filesPayload.project);
  return [
    project.cover_url,
    project.cover,
    project.video_url,
    project.video,
    snapshot.cover_url,
    fileProject.cover_url,
    fileProject.cover,
    fileProject.video_url,
  ];
}

function fileKind(file: ImportFile): string {
  return text(file.kind).toLowerCase();
}

function fileLooksVideo(file: ImportFile): boolean {
  const kind = fileKind(file);
  if (kind.includes("video") || kind === "film") return true;
  return isVideoUrl(file.url);
}

function fileLooksImage(file: ImportFile): boolean {
  const kind = fileKind(file);
  if (kind.includes("image") || kind.includes("photo") || kind.includes("cover") || kind === "still") return true;
  return !!file.url && /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(file.url);
}

/** Prefer signed download links from handoff-files, and keep snapshot rows that files omitted. */
export function mergeImportFiles(snapshot: Rec, filesPayload: Rec): ImportFile[] {
  const signed = list(filesPayload.files).map((row) => rec(row));
  const listed = list(snapshot.files).map((row) => rec(row));
  const byId = new Map<string, ImportFile>();
  const extras: ImportFile[] = [];

  const take = (row: Rec) => {
    const item: ImportFile = {
      id: text(row.id) || undefined,
      name: text(row.name) || "File",
      kind: text(row.kind) || "file",
      url: httpsUrl(row.url),
      size: Number.isFinite(Number(row.size ?? row.size_bytes)) ? Number(row.size ?? row.size_bytes) : null,
      open_on_rhozeland: row.open_on_rhozeland === true,
    };
    if (item.id) {
      const prev = byId.get(item.id);
      byId.set(item.id, {
        ...prev,
        ...item,
        url: item.url || prev?.url || null,
        name: item.name || prev?.name || "File",
        kind: item.kind || prev?.kind || "file",
      });
      return;
    }
    extras.push(item);
  };

  for (const row of listed) take(row);
  for (const row of signed) take(row);
  return [...byId.values(), ...extras].slice(0, 40);
}

function milestoneStatus(row: Rec): ImportMilestone["status"] {
  const raw = text(row.status).toLowerCase().replace(/\s+/g, "_");
  if (raw === "in_progress" || raw === "delivered" || raw === "verified" || raw === "planned") return raw;
  const funded = Number(row.funded_percent ?? row.percent_funded ?? row.percent);
  if (Number.isFinite(funded) && funded > 0 && funded < 100) return "in_progress";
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

function milestoneDate(row: Rec): string | null {
  const raw = text(row.target_date) || text(row.due_on) || text(row.due_at) || text(row.date);
  const day = raw.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

export function mapMilestones(snapshot: Rec): ImportMilestone[] {
  return list(snapshot.roadmap).map((item, index) => {
    const row = rec(item);
    const title = text(row.title) || text(row.name) || "Milestone";
    const detail = text(row.deliverable);
    return {
      phase: text(row.phase) || "Production",
      title: detail && detail !== title ? `${title}: ${detail}`.slice(0, 180) : title.slice(0, 180),
      target_date: milestoneDate(row),
      amount_cad: null,
      percent_of_goal: milestonePercent(row),
      status: milestoneStatus(row),
      sort_order: index,
    };
  }).filter((item) => item.title.length > 0);
}

function roleName(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const row = rec(value);
  return text(row.role) || text(row.name) || text(row.title) || text(row.role_name);
}

function pushRole(out: ImportMember[], seen: Set<string>, display: string, role: string, email: string | null) {
  const name = display.trim();
  const job = role.trim() || "Collaborator";
  if (!name) return;
  const key = `${name.toLowerCase()}|${job.toLowerCase()}`;
  if (seen.has(key)) return;
  seen.add(key);
  out.push({ display_name: name.slice(0, 120), role: job.slice(0, 80), email, split_percent: 0 });
}

export function mapMembers(snapshot: Rec): ImportMember[] {
  const project = rec(snapshot.project);
  const answers = rec(snapshot.answers ?? project.answers);
  const members: ImportMember[] = [];
  const seen = new Set<string>();

  for (const item of list(snapshot.team).concat(list(project.team))) {
    const row = rec(item);
    const name = text(row.name) || text(row.display_name);
    const role = text(row.role) || "Collaborator";
    const email = text(row.email).toLowerCase() || null;
    pushRole(members, seen, name, role, email);
  }

  const roleLists = [
    snapshot.roles,
    snapshot.open_roles,
    project.roles,
    project.open_roles,
    answers.roles,
  ];
  for (const group of roleLists) {
    for (const item of list(group)) {
      const role = roleName(item);
      // Open roles have no person yet. Store the role title so Model and Photographer still show.
      pushRole(members, seen, role, "Open role", null);
    }
  }
  return members;
}

function mediaFromCover(cover: string | null, video: string | null): ImportMedia[] {
  const media: ImportMedia[] = [];
  if (video) media.push({ kind: "video", url: video, caption: "Project film", sort: 0 });
  if (cover && cover !== video) media.push({ kind: isVideoUrl(cover) ? "video" : "image", url: cover, caption: "Cover", sort: media.length });
  return media;
}

export function mapHandoffImport(snapshotInput: unknown, filesInput: unknown = {}): MappedImport {
  const snapshot = rec(snapshotInput);
  const filesPayload = rec(filesInput);
  const project = rec(snapshot.project);
  const files = mergeImportFiles(snapshot, filesPayload);
  const coverGuess = firstHttps(coverCandidates(snapshot, filesPayload));
  const fileVideo = files.find((file) => fileLooksVideo(file) && file.url)?.url ?? null;
  const fileImage = files.find((file) => fileLooksImage(file) && file.url)?.url ?? null;
  const video = (coverGuess && isVideoUrl(coverGuess) ? coverGuess : null)
    || httpsUrl(project.video_url)
    || httpsUrl(project.video)
    || fileVideo;
  const cover = (coverGuess && !isVideoUrl(coverGuess) ? coverGuess : null) || fileImage || video;
  const title = text(project.title) || text(snapshot.title) || "Imported project";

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
