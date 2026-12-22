/**
 * The signed-in person's projects for the Workspace grid.
 * Pitches and project rows are merged. An empty result falls back to the
 * house samples so the page still shows the card, with a clear sample label.
 */
import { supabase } from "@/integrations/supabase/client";
import { HOUSE_PITCHES } from "@/lib/pitch-demos";
import { getPitch, listPitchesByCreator, type PitchRow } from "@/lib/pitch-db";

export type WorkspaceKind = "pitch" | "project" | "draft";

export type WorkspaceProject = {
  id: string;
  slug: string;
  title: string;
  creator: string;
  cover: string | null;
  goalCad: number | null;
  status: string;
  summary: string;
  story: string;
  sample: boolean;
  kind: WorkspaceKind;
  /** Who owns it. Null for house samples and an unsaved draft. */
  ownerId: string | null;
  /** True when someone else owns it and it was opened up to this person. */
  shared: boolean;
};

export type WorkspaceGrid = {
  items: WorkspaceProject[];
  usingSamples: boolean;
};

const PROJECT_COLUMNS = "id, user_id, title, description, status, cover_image_url, featured_visual_url, pitch_ask_cad, public_slug, vision";

type ProjectRow = {
  id: string;
  user_id: string | null;
  title: string | null;
  description: string | null;
  status: string | null;
  cover_image_url: string | null;
  featured_visual_url: string | null;
  pitch_ask_cad: number | null;
  public_slug: string | null;
  vision: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  live: "Live",
  funded: "Funded",
  missed: "Missed",
  cancelled: "Cancelled",
  active: "Active",
  completed: "Completed",
  archived: "Archived",
};

export function workspaceEditPath(id: string): string {
  return `/workspace/${id}/edit`;
}

export function workspaceStatusLabel(status: string): string {
  const key = status.trim().toLowerCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  if (!key) return "Draft";
  return key.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const INITIAL_SKIP = new Set(["with", "and", "the", "made", "for", "from", "by"]);

export function workspaceInitials(name: string): string {
  const words = name
    .split(/[^A-Za-z]+/)
    .filter((word) => word && !INITIAL_SKIP.has(word.toLowerCase()));
  const letters = words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("");
  return letters || "R";
}

/** Artwork with a baked-in title is shown whole, the same way Flow Mode does. */
export function workspaceCoverFit(src: string | null): "cover" | "contain" {
  if (!src) return "cover";
  return /holy-water|lisa\.jpg|angels-in-the-snow|greatest-gift/.test(src) ? "contain" : "cover";
}

export function workspaceCoverPosition(title: string): string {
  return /fus/i.test(title) ? "object-[center_18%]" : "object-center";
}

export function fromPitch(pitch: PitchRow): WorkspaceProject {
  const goal = Number(pitch.goal_cad);
  return {
    id: pitch.id,
    slug: pitch.slug || pitch.id,
    title: pitch.title,
    creator: pitch.creator_name || "Rhozeland",
    cover: pitch.cover,
    goalCad: Number.isFinite(goal) && goal > 0 ? goal : null,
    status: pitch.status || "draft",
    summary: pitch.summary || "",
    story: pitch.story || "",
    sample: pitch.is_demo,
    kind: "pitch",
    ownerId: pitch.creator_id || null,
    shared: false,
  };
}

export function sampleWorkspaceProjects(): WorkspaceProject[] {
  return HOUSE_PITCHES.map((pitch) => ({ ...fromPitch(pitch), sample: true, ownerId: null }));
}

export function blankWorkspaceProject(): WorkspaceProject {
  return {
    id: "new",
    slug: "new",
    title: "",
    creator: "You",
    cover: null,
    goalCad: null,
    status: "draft",
    summary: "",
    story: "",
    sample: false,
    kind: "draft",
    ownerId: null,
    shared: false,
  };
}

export function mergeOwnedProjects(pitches: WorkspaceProject[], projects: WorkspaceProject[]): WorkspaceProject[] {
  const seen = new Set<string>();
  const merged: WorkspaceProject[] = [];
  for (const item of [...pitches, ...projects]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
  }
  return merged;
}

/** Real rows win. An empty list shows the sample pitches. */
export function resolveWorkspaceGrid(owned: WorkspaceProject[]): WorkspaceGrid {
  if (owned.length > 0) return { items: owned, usingSamples: false };
  return { items: sampleWorkspaceProjects(), usingSamples: true };
}

function fromProject(row: ProjectRow, creator: string): WorkspaceProject {
  const goal = row.pitch_ask_cad == null ? null : Number(row.pitch_ask_cad);
  return {
    id: row.id,
    slug: row.public_slug || row.id,
    title: row.title || "Untitled project",
    creator,
    cover: row.cover_image_url || row.featured_visual_url,
    goalCad: goal != null && Number.isFinite(goal) && goal > 0 ? goal : null,
    status: row.status || "draft",
    summary: row.description || "",
    story: row.vision || "",
    sample: false,
    kind: "project",
    ownerId: row.user_id,
    shared: false,
  };
}

async function creatorLabel(userId: string): Promise<string> {
  const { data } = await supabase
    .from("profiles")
    .select("display_name, username")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.display_name || data?.username || "You";
}

async function listOwnedProjectRows(userId: string): Promise<ProjectRow[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ProjectRow[];
}

/** Projects and pitches other people own and added this person to. */
async function listSharedWorkspaceProjects(userId: string): Promise<WorkspaceProject[]> {
  const [links, grants] = await Promise.all([
    supabase.from("project_collaborators").select("project_id").eq("user_id", userId),
    supabase.from("pitch_edit_grants").select("pitch_id").eq("user_id", userId),
  ]);
  const projectIds = (links.data ?? []).map((row) => row.project_id);
  const pitchIds = (grants.data ?? []).map((row) => row.pitch_id);
  const [projects, pitches] = await Promise.all([
    projectIds.length
      ? supabase.from("projects").select(PROJECT_COLUMNS).in("id", projectIds).neq("user_id", userId).order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] as unknown[] }),
    Promise.all(pitchIds.map((id) => getPitch(id).catch(() => null))),
  ]);
  return [
    ...pitches.filter((pitch): pitch is PitchRow => !!pitch).map(fromPitch),
    ...((projects.data ?? []) as ProjectRow[]).map((row) => fromProject(row, "Shared with you")),
  ].map((item) => ({ ...item, sample: false, shared: true }));
}

export async function loadOwnedWorkspaceProjects(userId: string): Promise<WorkspaceProject[]> {
  const [pitches, projects, name, shared] = await Promise.all([
    listPitchesByCreator(userId).catch(() => [] as PitchRow[]),
    listOwnedProjectRows(userId).catch(() => [] as ProjectRow[]),
    creatorLabel(userId).catch(() => "You"),
    listSharedWorkspaceProjects(userId).catch(() => [] as WorkspaceProject[]),
  ]);
  return mergeOwnedProjects(
    pitches.map(fromPitch),
    [...projects.map((row) => fromProject(row, name)), ...shared],
  );
}

async function findProjectRow(id: string): Promise<ProjectRow | null> {
  const column = UUID.test(id) ? "id" : "public_slug";
  const { data, error } = await supabase
    .from("projects")
    .select(PROJECT_COLUMNS)
    .eq(column, id)
    .maybeSingle();
  if (error || !data) return null;
  return data as ProjectRow;
}

export async function loadWorkspaceProject(id: string): Promise<WorkspaceProject | null> {
  if (id === "new") return blankWorkspaceProject();
  try {
    const pitch = await getPitch(id);
    if (pitch) return fromPitch(pitch);
  } catch {
    // Pitch tables can be unreachable. Samples and project rows still open.
  }
  const sample = sampleWorkspaceProjects().find((item) => item.id === id || item.slug === id);
  if (sample) return sample;
  const row = await findProjectRow(id).catch(() => null);
  if (row) return fromProject(row, "You");
  return null;
}
