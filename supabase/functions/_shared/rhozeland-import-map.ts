/**
 * Maps a rhozeland.com handoff-export snapshot and handoff-files payload
 * onto the Rhoze pitch rows. The creator's original description is kept as-is.
 */
import { mergeImportFiles, type ImportFile } from "./rhozeland-import-files.ts";
import { dayStamp, firstHttps, firstText, httpsUrl, isVideoUrl, list, rec, text, type Rec } from "./rhozeland-import-parse.ts";

export type { ImportFile };
export { mergeImportFiles };
export { isVideoUrl };

export type ImportMilestone = {
  phase: string;
  title: string;
  deliverable: string | null;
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

function missingValue(value: unknown): boolean {
  if (value == null) return true;
  return value === "";
}

function positiveGoal(value: unknown): number | null {
  if (missingValue(value)) return null;
  const goal = Number(value);
  if (!Number.isFinite(goal)) return null;
  if (goal <= 0) return null;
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

const KNOWN_STATUS = new Set(["planned", "in_progress", "delivered", "verified"]);

function knownStatus(raw: string): ImportMilestone["status"] | null {
  if (!KNOWN_STATUS.has(raw)) return null;
  return raw as ImportMilestone["status"];
}

function inProgressStatus(raw: string, funded: number | null): boolean {
  if (funded != null && funded < 100) return true;
  if (raw.includes("fund")) return true;
  return raw.includes("progress");
}

function deliveredStatus(raw: string): boolean {
  if (raw.includes("done")) return true;
  if (raw.includes("complete")) return true;
  return raw.includes("deliver");
}

function milestoneStatus(row: Rec): ImportMilestone["status"] {
  const raw = text(row.status).toLowerCase().replace(/\s+/g, "_");
  const known = knownStatus(raw);
  if (known) return known;
  if (inProgressStatus(raw, positiveGoal(row.funded_percent) ?? positiveGoal(row.percent))) return "in_progress";
  if (deliveredStatus(raw)) return "delivered";
  return "planned";
}

function firstDefined(values: unknown[]): unknown {
  for (const value of values) {
    if (!missingValue(value)) return value;
  }
  return null;
}

function inPercentRange(value: number): boolean {
  if (!Number.isFinite(value)) return false;
  if (value < 0) return false;
  if (value > 100) return false;
  return true;
}

function milestonePercent(row: Rec): number | null {
  const raw = firstDefined([row.percent_of_goal, row.percent, row.funded_percent, row.percent_funded]);
  if (raw == null) return null;
  const value = Number(String(raw).replace("%", ""));
  if (!inPercentRange(value)) return null;
  return value;
}

const MILESTONE_TEXT_CAP = 600;

function clipMilestoneText(value: string): string {
  return value.slice(0, MILESTONE_TEXT_CAP);
}

function milestoneFrom(item: unknown, index: number): ImportMilestone {
  const row = rec(item);
  const title = clipMilestoneText(firstText([row.title, row.name]) || "Milestone");
  const detail = clipMilestoneText(text(row.deliverable));
  return {
    phase: text(row.phase) || "Production",
    // Keep title and deliverable apart. Joining them and cutting at 180 hid the end of each beat.
    title,
    deliverable: detail && detail !== title ? detail : null,
    target_date: firstText([dayStamp(row.target_date), dayStamp(row.due_on), dayStamp(row.due_at), dayStamp(row.date)]) || null,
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

function pushMember(out: ImportMember[], seen: Set<string>, member: ImportMember) {
  if (!member.display_name) return;
  const key = `${member.display_name.toLowerCase()}|${member.role.toLowerCase()}`;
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
  // Open roles have no person yet. Store the role title so Model and Photographer still show.
  return { display_name: roleName(item).slice(0, 120), role: "Open role", email: null, split_percent: 0 };
}

function addTeam(snapshot: Rec, members: ImportMember[], seen: Set<string>) {
  const project = rec(snapshot.project);
  for (const item of list(snapshot.team).concat(list(project.team))) pushMember(members, seen, teamMember(item));
}

function addOpenRoles(snapshot: Rec, members: ImportMember[], seen: Set<string>) {
  const project = rec(snapshot.project);
  const answers = rec(snapshot.answers ?? project.answers);
  const groups = [snapshot.roles, snapshot.open_roles, project.roles, project.open_roles, answers.roles];
  for (const group of groups) {
    for (const item of list(group)) pushMember(members, seen, openRoleMember(item));
  }
}

function ownerMember(snapshot: Rec): ImportMember | null {
  const account = rec(snapshot.account);
  const project = rec(snapshot.project);
  const display_name = firstText([account.name, project.creator_name, snapshot.creator_name]);
  if (!display_name) return null;
  return { display_name: display_name.slice(0, 120), role: "Creator", email: null, split_percent: 0 };
}

export function mapMembers(snapshot: Rec): ImportMember[] {
  const members: ImportMember[] = [];
  const seen = new Set<string>();
  // The owner leads the list. Open roles alone left Michael off the imported team.
  const owner = ownerMember(snapshot);
  if (owner) pushMember(members, seen, owner);
  addTeam(snapshot, members, seen);
  addOpenRoles(snapshot, members, seen);
  return members;
}

function fileLooksVideo(file: ImportFile): boolean {
  const kind = text(file.kind).toLowerCase();
  if (kind.includes("video")) return true;
  if (kind === "film") return true;
  return isVideoUrl(file.url);
}

function fileLooksImage(file: ImportFile): boolean {
  const kind = text(file.kind).toLowerCase();
  if (kind.includes("image")) return true;
  if (kind.includes("photo")) return true;
  if (kind.includes("cover")) return true;
  if (!file.url) return false;
  return /\.(png|jpe?g|webp|gif|avif)(\?|#|$)/i.test(file.url);
}

function firstFileUrl(files: ImportFile[], match: (file: ImportFile) => boolean): string | null {
  return files.find((file) => match(file) && file.url)?.url ?? null;
}

function pickVideo(coverGuess: string | null, project: Rec, files: ImportFile[]): string | null {
  if (coverGuess && isVideoUrl(coverGuess)) return coverGuess;
  const fromProject = httpsUrl(project.video_url) || httpsUrl(project.video);
  if (fromProject) return fromProject;
  return firstFileUrl(files, fileLooksVideo);
}

function pickCover(coverGuess: string | null, video: string | null, files: ImportFile[]): string | null {
  if (coverGuess && !isVideoUrl(coverGuess)) return coverGuess;
  const image = firstFileUrl(files, fileLooksImage);
  if (image) return image;
  return video;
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
