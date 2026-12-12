/**
 * rhozeland.com hands a project to RhozeOS on
 * /pitch?from=rhozeland&id=&t=&c=&by=&p=&g=&s=
 * The URL is enough to welcome someone. A published row fills the gaps.
 */
import { supabase } from "@/integrations/supabase/client";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type HandoffDraft = {
  id: string | null;
  title: string | null;
  cover: string | null;
  creator: string | null;
  pitch: string | null;
  goalCad: number | null;
  slug: string | null;
};

export type HandoffRecord = {
  id: string;
  project_id: string | null;
  title: string | null;
  cover_url: string | null;
  creator_name: string | null;
  pitch: string | null;
  goal_cad: number | null;
  slug: string | null;
  published?: boolean | null;
};

export type HandoffProject = {
  id: string;
  title: string | null;
  description: string | null;
  pitch_ask_cad: number | null;
  pitch_media_url: string | null;
  cover_image_url: string | null;
};

export type HandoffLoaded = {
  handoff: HandoffRecord | null;
  project: HandoffProject | null;
};

export type HandoffView = HandoffDraft & {
  pitchPath: string | null;
  fromRecord: boolean;
};

function decodeParam(value: string): string {
  const trimmed = value.trim();
  try {
    return decodeURIComponent(trimmed.replace(/\+/g, " ")).trim();
  } catch {
    return trimmed;
  }
}

function first(params: URLSearchParams, keys: string[]): string | null {
  for (const key of keys) {
    const raw = params.get(key);
    if (raw && raw.trim()) return decodeParam(raw);
  }
  return null;
}

function positive(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** Null unless this URL is the rhozeland.com handoff. */
export function readRhozelandHandoff(params: URLSearchParams): HandoffDraft | null {
  if ((params.get("from") || "").toLowerCase() !== "rhozeland") return null;
  return {
    id: first(params, ["id", "project_id"]),
    title: first(params, ["t", "title"]),
    cover: first(params, ["c", "cover", "cover_url"]),
    creator: first(params, ["by", "creator", "creator_name"]),
    pitch: first(params, ["p", "pitch"]),
    goalCad: positive(first(params, ["g", "goal", "goal_cad"])),
    slug: first(params, ["s", "slug"]),
  };
}

function textChain(values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    if (value) return value;
  }
  return null;
}

function handoffFrom(loaded: HandoffLoaded | null): HandoffRecord | null {
  if (!loaded) return null;
  return loaded.handoff;
}

function projectFrom(loaded: HandoffLoaded | null): HandoffProject | null {
  if (!loaded) return null;
  return loaded.project;
}

function recordId(record: { id: string } | null): string | null {
  if (!record) return null;
  return record.id;
}

function projectTitle(project: HandoffProject | null): string | null {
  if (!project) return null;
  return project.title;
}

function handoffTitle(handoff: HandoffRecord | null): string | null {
  if (!handoff) return null;
  return handoff.title;
}

function projectCover(project: HandoffProject | null): string | null {
  if (!project) return null;
  return textChain([project.pitch_media_url, project.cover_image_url]);
}

function handoffCover(handoff: HandoffRecord | null): string | null {
  if (!handoff) return null;
  return handoff.cover_url;
}

function handoffCreator(handoff: HandoffRecord | null): string | null {
  if (!handoff) return null;
  return handoff.creator_name;
}

function projectPitch(project: HandoffProject | null): string | null {
  if (!project) return null;
  return project.description;
}

function handoffPitch(handoff: HandoffRecord | null): string | null {
  if (!handoff) return null;
  return handoff.pitch;
}

function handoffSlug(handoff: HandoffRecord | null): string | null {
  if (!handoff) return null;
  return handoff.slug;
}

function projectGoal(project: HandoffProject | null): number | null {
  if (!project) return null;
  return positive(project.pitch_ask_cad);
}

function handoffGoal(handoff: HandoffRecord | null): number | null {
  if (!handoff) return null;
  return positive(handoff.goal_cad);
}

function goalChain(project: HandoffProject | null, handoff: HandoffRecord | null, draft: HandoffDraft): number | null {
  const fromProject = projectGoal(project);
  if (fromProject != null) return fromProject;
  const fromHandoff = handoffGoal(handoff);
  if (fromHandoff != null) return fromHandoff;
  return draft.goalCad;
}

function asPath(id: string | null): string | null {
  if (!id) return null;
  if (!UUID_RE.test(id)) return null;
  return `/pitch/${id}`;
}

function handoffPath(handoff: HandoffRecord | null): string | null {
  if (!handoff) return null;
  if (handoff.published === false) return null;
  return asPath(handoff.id);
}

function pathChain(project: HandoffProject | null, handoff: HandoffRecord | null): string | null {
  const fromProject = asPath(recordId(project));
  if (fromProject) return fromProject;
  return handoffPath(handoff);
}

function recorded(handoff: HandoffRecord | null, project: HandoffProject | null): boolean {
  if (handoff) return true;
  if (project) return true;
  return false;
}

export function mergeHandoff(draft: HandoffDraft, loaded: HandoffLoaded | null): HandoffView {
  const handoff = handoffFrom(loaded);
  const project = projectFrom(loaded);
  return {
    id: textChain([recordId(handoff), recordId(project), draft.id]),
    title: textChain([projectTitle(project), handoffTitle(handoff), draft.title]),
    cover: textChain([projectCover(project), handoffCover(handoff), draft.cover]),
    creator: textChain([handoffCreator(handoff), draft.creator]),
    pitch: textChain([projectPitch(project), handoffPitch(handoff), draft.pitch]),
    goalCad: goalChain(project, handoff, draft),
    slug: textChain([handoffSlug(handoff), draft.slug]),
    pitchPath: pathChain(project, handoff),
    fromRecord: recorded(handoff, project),
  };
}

function savedHandoff(byId: { error: unknown; data: HandoffRecord | null }, byProject: { error: unknown; data: HandoffRecord[] | null }): HandoffRecord | null {
  if (!byId.error && byId.data) return byId.data;
  if (byProject.error || !Array.isArray(byProject.data)) return null;
  return byProject.data[0] ?? null;
}

/** Best-effort read. A missing row or a locked table falls back to the URL. */
export async function loadRhozelandRecord(id: string): Promise<HandoffLoaded | null> {
  if (!UUID_RE.test(id)) return null;
  const db = supabase as unknown as { from: (table: string) => any };
  try {
    const [projectRes, byId, byProject] = await Promise.all([
      supabase
        .from("projects")
        .select("id, title, description, pitch_ask_cad, pitch_media_url, cover_image_url")
        .eq("id", id)
        .maybeSingle(),
      db
        .from("distribution_handoffs")
        .select("id, project_id, title, cover_url, creator_name, pitch, goal_cad, slug, published")
        .eq("id", id)
        .maybeSingle(),
      db
        .from("distribution_handoffs")
        .select("id, project_id, title, cover_url, creator_name, pitch, goal_cad, slug, published")
        .eq("project_id", id)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);
    const project = projectRes.error ? null : projectRes.data;
    const handoff = savedHandoff(byId, byProject);
    if (!project && !handoff) return null;
    return { project, handoff };
  } catch {
    return null;
  }
}
