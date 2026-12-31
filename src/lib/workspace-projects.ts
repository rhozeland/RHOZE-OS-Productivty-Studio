/**
 * The signed-in person's projects for the Workspace grid.
 * Owned pitches and project rows are merged. Empty accounts stay empty;
 * public samples and other people's collaborations never fill this grid.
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

/** Covers always fill the card. The old contain path left bars around titled art. */
export function workspaceCoverFit(_src: string | null): "cover" | "contain" {
  return "cover";
}

export function workspaceCoverPosition(title: string): string {
  // Tall workspace cards crop the sides. Keep the FUS performer's face in frame.
  if (/fus/i.test(title)) return "object-[57%_18%]";
  // Holy Water art puts Cozal's face left of center on the tall workspace card.
  if (/cozal/i.test(title)) return "object-[32%_40%]";
  return "object-center";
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

/** Only projects owned by the current person belong in their Workspace. */
export function resolveWorkspaceGrid(owned: WorkspaceProject[], userId: string | null): WorkspaceGrid {
  return {
    items: userId ? owned.filter((item) => item.ownerId === userId && !item.shared) : [],
    usingSamples: false,
  };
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

export async function loadOwnedWorkspaceProjects(userId: string): Promise<WorkspaceProject[]> {
  const [pitches, projects, name] = await Promise.all([
    listPitchesByCreator(userId),
    listOwnedProjectRows(userId),
    creatorLabel(userId).catch(() => "You"),
  ]);
  return mergeOwnedProjects(
    pitches.map(fromPitch),
    projects.map((row) => fromProject(row, name)),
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
