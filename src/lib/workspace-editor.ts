/**
 * Rules and data for the Workspace project page: who may edit, the status
 * steps, the roadmap phases and the team's edit access. A project row and a
 * pitch are stored differently, so every read and write branches here.
 */
import { supabase } from "@/integrations/supabase/client";
import { listMilestones } from "@/lib/pitch-db";
import type { WorkspaceProject } from "@/lib/workspace-projects";

export type WorkspacePhase = {
  id: string;
  title: string;
  /** Short line under the title: the pitch phase name, or the goal's note. */
  note: string;
  date: string | null;
  status: string;
  done: boolean;
  sort: number;
};

export type TeamPerson = {
  userId: string;
  name: string;
  avatar: string | null;
  kind: "collaborator" | "brand";
  /** Label shown beside the name. */
  role: string;
  canEdit: boolean;
  /** Admins always edit, so their switch is fixed on. */
  fixed: boolean;
};

export type WorkspaceAccess = {
  isOwner: boolean;
  canEdit: boolean;
  /** Short line shown under the tabs. */
  label: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The owner always edits. Anyone else edits only when the owner allowed it. */
export function workspaceAccess(project: WorkspaceProject, userId: string | null, team: TeamPerson[]): WorkspaceAccess {
  if (project.kind === "draft") return { isOwner: true, canEdit: true, label: "New project" };
  if (!userId) return { isOwner: false, canEdit: false, label: project.sample ? "Sample project" : "View only" };
  if (project.ownerId && project.ownerId === userId) return { isOwner: true, canEdit: true, label: "You own this project" };
  if (!project.ownerId) return { isOwner: false, canEdit: false, label: "Sample project" };
  const me = team.find((person) => person.userId === userId);
  if (me?.canEdit) return { isOwner: false, canEdit: true, label: "The owner lets you edit" };
  return { isOwner: false, canEdit: false, label: project.sample ? "Sample project" : "View only" };
}

export type LifecycleStep = { key: string; label: string };

const PROJECT_STEPS: LifecycleStep[] = [
  { key: "draft", label: "Draft" },
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
];
const PITCH_STEPS: LifecycleStep[] = [
  { key: "draft", label: "Draft" },
  { key: "live", label: "Live" },
  { key: "funded", label: "Funded" },
];

/** Steps for the bar under the tabs. An unusual status is added as its own step. */
export function lifecycleSteps(project: Pick<WorkspaceProject, "kind" | "status">): LifecycleStep[] {
  const base = project.kind === "pitch" ? PITCH_STEPS : PROJECT_STEPS;
  const status = (project.status || "draft").toLowerCase();
  if (base.some((step) => step.key === status)) return base;
  const label = status.replace(/[_-]+/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
  return [...base, { key: status, label }];
}

export function lifecycleIndex(project: Pick<WorkspaceProject, "kind" | "status">): number {
  const status = (project.status || "draft").toLowerCase();
  return Math.max(0, lifecycleSteps(project).findIndex((step) => step.key === status));
}

/** Only a project's status is set by hand; a pitch moves when it is published and when it closes. */
export function canSetStatus(project: WorkspaceProject, access: WorkspaceAccess): boolean {
  return project.kind === "project" && access.canEdit;
}

export function phaseDone(status: string): boolean {
  return ["completed", "delivered", "verified", "approved", "done"].includes(status.toLowerCase());
}

/** The first phase that is not finished, with its position. */
export function nextPhase(phases: WorkspacePhase[]): { phase: WorkspacePhase; position: number } | null {
  const index = phases.findIndex((phase) => !phase.done);
  return index < 0 ? null : { phase: phases[index], position: index + 1 };
}

export function phaseStatusLabel(status: string): string {
  const key = status.toLowerCase();
  if (key === "pending" || key === "planned") return "Planned";
  return key.replace(/[_-]+/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

export function detailsProblem(input: { title: string; goal: string }): string | null {
  if (!input.title.trim()) return "Give the project a title.";
  if (input.goal.trim() && !(Number(input.goal) >= 0)) return "The goal must be a number.";
  return null;
}

/* ---------- data ---------- */

type Result = { data: Record<string, unknown>[] | null; error: { message: string } | null };
type Loose = {
  select: (columns: string) => Loose;
  insert: (values: unknown) => Loose;
  update: (values: unknown) => Loose;
  delete: () => Loose;
  eq: (column: string, value: unknown) => Loose;
  in: (column: string, values: unknown[]) => Loose;
  then: PromiseLike<Result>["then"];
};
/** Pitch tables are not all in the generated types, so they go through this. */
const loose = (name: string) => (supabase as unknown as { from: (table: string) => Loose }).from(name);

function must(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function loadPhases(project: WorkspaceProject): Promise<WorkspacePhase[]> {
  if (project.kind === "pitch") {
    const rows = await listMilestones(project.id);
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      note: row.phase,
      date: row.target_date,
      status: row.status,
      done: phaseDone(row.status),
      sort: row.sort_order,
    }));
  }
  if (project.kind !== "project") return [];
  const { data, error } = await supabase
    .from("project_goals")
    .select("id, title, description, due_date, status, sort_order")
    .eq("project_id", project.id)
    .is("parent_id", null)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  must(error);
  return (data ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    note: row.description ?? "",
    date: row.due_date ? row.due_date.slice(0, 10) : null,
    status: row.status ?? "pending",
    done: phaseDone(row.status ?? ""),
    sort: row.sort_order ?? 0,
  }));
}

/** House sample phases are not stored rows, so they cannot be edited in place. */
export function phaseIsStored(phase: WorkspacePhase): boolean {
  return UUID.test(phase.id);
}

export async function addPhase(project: WorkspaceProject, userId: string, title: string, sort: number): Promise<void> {
  const name = title.trim();
  if (!name) throw new Error("Give the phase a title.");
  if (project.kind === "pitch") {
    const { error } = await loose("pitch_milestones").insert({ pitch_id: project.id, phase: `Phase ${sort + 1}`, title: name, status: "planned", sort_order: sort });
    return must(error);
  }
  const { error } = await supabase.from("project_goals").insert({ project_id: project.id, user_id: userId, title: name, sort_order: sort });
  must(error);
}

export async function savePhase(project: WorkspaceProject, phase: WorkspacePhase, patch: { title: string; date: string | null }): Promise<void> {
  const title = patch.title.trim();
  if (!title) throw new Error("Give the phase a title.");
  if (project.kind === "pitch") {
    const { error } = await loose("pitch_milestones").update({ title, target_date: patch.date || null }).eq("id", phase.id);
    return must(error);
  }
  const { error } = await supabase
    .from("project_goals")
    .update({ title, due_date: patch.date ? new Date(`${patch.date}T12:00:00`).toISOString() : null })
    .eq("id", phase.id);
  must(error);
}

/** Project phases only. A pitch phase is delivered and verified on the pitch page. */
export async function setPhaseDone(phase: WorkspacePhase, done: boolean): Promise<void> {
  const { error } = await supabase
    .from("project_goals")
    .update(done ? { status: "completed", completed_at: new Date().toISOString(), progress: 100 } : { status: "pending", completed_at: null, progress: 0 })
    .eq("id", phase.id);
  must(error);
}

export async function removePhase(project: WorkspaceProject, phase: WorkspacePhase): Promise<void> {
  if (project.kind === "pitch") {
    const { error } = await loose("pitch_milestones").delete().eq("id", phase.id);
    return must(error);
  }
  const { error } = await supabase.from("project_goals").delete().eq("id", phase.id);
  must(error);
}

/** A live pitch keeps the phases its backers saw. */
export function canRemovePhase(project: WorkspaceProject): boolean {
  return project.kind === "project" || project.status === "draft";
}

async function profileNames(ids: string[]): Promise<Map<string, { name: string; avatar: string | null }>> {
  const map = new Map<string, { name: string; avatar: string | null }>();
  if (!ids.length) return map;
  const { data } = await supabase.rpc("get_profiles_by_ids", { _ids: ids });
  for (const row of data ?? []) map.set(row.user_id, { name: row.display_name || "Member", avatar: row.avatar_url });
  return map;
}

/** Everyone on the project besides its owner, with whether they may edit. */
export async function loadTeam(project: WorkspaceProject): Promise<TeamPerson[]> {
  if (project.kind === "project") {
    const { data, error } = await supabase
      .from("project_collaborators")
      .select("user_id, role, project_role, can_edit")
      .eq("project_id", project.id);
    must(error);
    const rows = (data ?? []).filter((row) => row.user_id !== project.ownerId);
    const names = await profileNames(rows.map((row) => row.user_id));
    return rows.map((row) => {
      const admin = row.role === "admin" || row.role === "owner";
      const brand = row.project_role === "client" || row.project_role === "brand";
      return {
        userId: row.user_id,
        name: names.get(row.user_id)?.name ?? "Member",
        avatar: names.get(row.user_id)?.avatar ?? null,
        kind: brand ? "brand" : "collaborator",
        role: admin ? "Admin" : brand ? "Brand" : "Collaborator",
        canEdit: admin || row.can_edit,
        fixed: admin,
      } satisfies TeamPerson;
    });
  }
  if (project.kind !== "pitch" || !UUID.test(project.id)) return [];
  const [members, brands, grants] = await Promise.all([
    loose("pitch_members").select("user_id, display_name, role").eq("pitch_id", project.id),
    loose("sponsorship_requests").select("user_id, company_name, status").eq("pitch_id", project.id).eq("status", "accepted"),
    loose("pitch_edit_grants").select("user_id").eq("pitch_id", project.id),
  ]);
  const allowed = new Set((grants.data ?? []).map((row) => String(row.user_id)));
  const people = new Map<string, TeamPerson>();
  for (const row of members.data ?? []) {
    const id = typeof row.user_id === "string" ? row.user_id : "";
    if (!id || id === project.ownerId) continue;
    people.set(id, { userId: id, name: String(row.display_name), avatar: null, kind: "collaborator", role: String(row.role || "Collaborator"), canEdit: allowed.has(id), fixed: false });
  }
  for (const row of brands.data ?? []) {
    const id = typeof row.user_id === "string" ? row.user_id : "";
    if (!id || id === project.ownerId || people.has(id)) continue;
    people.set(id, { userId: id, name: String(row.company_name), avatar: null, kind: "brand", role: "Brand", canEdit: allowed.has(id), fixed: false });
  }
  return [...people.values()];
}

/** Owner only. The database refuses this from anyone else. */
export async function setCanEdit(project: WorkspaceProject, person: TeamPerson, on: boolean): Promise<void> {
  if (project.kind === "project") {
    const { error } = await supabase
      .from("project_collaborators")
      .update({ can_edit: on })
      .eq("project_id", project.id)
      .eq("user_id", person.userId);
    return must(error);
  }
  if (on) {
    const { error } = await loose("pitch_edit_grants").insert({ pitch_id: project.id, user_id: person.userId });
    return must(error);
  }
  const { error } = await loose("pitch_edit_grants").delete().eq("pitch_id", project.id).eq("user_id", person.userId);
  must(error);
}

export type DetailsInput = { title: string; summary: string; story: string; goal: string };

/** Saves the details of a stored project or pitch and returns its id. */
export async function saveDetails(project: WorkspaceProject, input: DetailsInput, isOwner: boolean): Promise<string> {
  const problem = detailsProblem(input);
  if (problem) throw new Error(problem);
  const title = input.title.trim();
  const goal = input.goal.trim() ? Number(input.goal) : null;
  if (project.kind === "pitch") {
    const patch: Record<string, unknown> = { title, summary: input.summary.trim(), story: input.story.trim() || null };
    // The goal is the creator's call, and a pitch always needs one above zero.
    if (isOwner && goal && goal > 0) patch.goal_cad = goal;
    const { error } = await loose("pitches").update(patch).eq("id", project.id);
    must(error);
    return project.id;
  }
  const row = { title, description: input.summary.trim() || null, vision: input.story.trim() || null, pitch_ask_cad: goal };
  // A new project needs cover art, which the Studio's create flow collects.
  if (project.kind === "draft") throw new Error("New projects can't be created from this page yet.");
  const { error } = await supabase.from("projects").update(row).eq("id", project.id);
  must(error);
  return project.id;
}

export async function saveStatus(project: WorkspaceProject, status: string): Promise<void> {
  const { error } = await supabase.from("projects").update({ status }).eq("id", project.id);
  must(error);
}
