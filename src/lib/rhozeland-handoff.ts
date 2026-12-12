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

export function mergeHandoff(draft: HandoffDraft, loaded: HandoffLoaded | null): HandoffView {
  const handoff = loaded?.handoff ?? null;
  const project = loaded?.project ?? null;
  const fromRecord = !!(handoff || project);
  const openId = project?.id || (handoff && handoff.published !== false ? handoff.id : null);
  return {
    id: handoff?.id || project?.id || draft.id,
    title: project?.title || handoff?.title || draft.title,
    cover: project?.pitch_media_url || project?.cover_image_url || handoff?.cover_url || draft.cover,
    creator: handoff?.creator_name || draft.creator,
    pitch: project?.description || handoff?.pitch || draft.pitch,
    goalCad: positive(project?.pitch_ask_cad ?? handoff?.goal_cad ?? draft.goalCad),
    slug: handoff?.slug || draft.slug,
    pitchPath: openId && UUID_RE.test(openId) ? `/pitch/${openId}` : null,
    fromRecord,
  };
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
    const handoff = !byId.error && byId.data
      ? byId.data
      : !byProject.error && Array.isArray(byProject.data) && byProject.data[0]
        ? byProject.data[0]
        : null;
    if (!project && !handoff) return null;
    return { project, handoff };
  } catch {
    return null;
  }
}
