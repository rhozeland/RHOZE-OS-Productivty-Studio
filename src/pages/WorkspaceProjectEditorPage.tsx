import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Check, Eye, Pencil } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthGate } from "@/components/AuthGateDialog";
import { WorkspaceRoadmap } from "@/components/workspace/WorkspaceRoadmap";
import { WorkspaceTeamAccess } from "@/components/workspace/WorkspaceTeamAccess";
import { WorkspaceSmartBoard } from "@/components/workspace/WorkspaceSmartBoard";
import { spring } from "@/lib/motion";
import { loadWorkspaceProject, type WorkspaceProject } from "@/lib/workspace-projects";
import {
  addPhase,
  canRemovePhase,
  canSetStatus,
  lifecycleIndex,
  lifecycleSteps,
  loadPhases,
  loadTeam,
  nextPhase,
  phaseIsStored,
  removePhase,
  saveDetails,
  savePhase,
  saveStatus,
  setCanEdit,
  setPhaseDone,
  workspaceAccess,
  type TeamPerson,
  type WorkspaceAccess,
  type WorkspacePhase,
} from "@/lib/workspace-editor";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "details", label: "Details" },
  { key: "team", label: "Team" },
  { key: "smartboard", label: "SmartBoard" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/**
 * A project opened from Workspace: status steps, what is next, the roadmap,
 * its details and who may edit. The owner edits; others only when allowed.
 */
const WorkspaceProjectEditorPage = () => {
  const { id = "" } = useParams<{ id: string }>();
  const project = useQuery({
    queryKey: ["workspace-project", id],
    enabled: !!id,
    queryFn: () => loadWorkspaceProject(id),
  });

  if (project.isLoading) {
    return <div className="mx-auto h-96 max-w-5xl animate-pulse rounded-3xl bg-card" />;
  }
  if (!project.data) {
    return (
      <div className="mx-auto max-w-3xl text-foreground">
        <BackLink />
        <h1 className="mt-6 font-display text-4xl">Project not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">That project isn't on this workspace, or it hasn't been shared with you.</p>
      </div>
    );
  }
  return <Workspace key={project.data.id} project={project.data} />;
};

function Workspace({ project }: { project: WorkspaceProject }) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const isNew = project.kind === "draft";
  const requested = params.get("tab");
  const tab: TabKey = isNew ? "details" : TABS.some((item) => item.key === requested) ? (requested as TabKey) : "overview";
  const setTab = (next: TabKey) =>
    setParams((previous) => {
      const copy = new URLSearchParams(previous);
      if (next === "overview") copy.delete("tab");
      else copy.set("tab", next);
      return copy;
    }, { replace: true });

  const phases = useQuery({ queryKey: ["workspace-phases", project.id], enabled: !isNew, queryFn: () => loadPhases(project) });
  const team = useQuery({ queryKey: ["workspace-team", project.id, user?.id ?? "guest"], enabled: !isNew, queryFn: () => loadTeam(project) });

  const access = workspaceAccess(project, user?.id ?? null, team.data ?? []);
  const [editing, setEditing] = useState(true);
  const edit = access.canEdit && editing;
  const phaseList = phases.data ?? [];

  const refresh = () => {
    client.invalidateQueries({ queryKey: ["workspace-project", project.id] });
    client.invalidateQueries({ queryKey: ["workspace-phases", project.id] });
    client.invalidateQueries({ queryKey: ["workspace-team", project.id] });
    client.invalidateQueries({ queryKey: ["workspace-projects"] });
  };
  const failed = (error: unknown) => toast.error((error as Error)?.message || "That did not save. Try again.");

  const phaseChange = useMutation({
    mutationFn: async (run: () => Promise<void>) => run(),
    onSuccess: refresh,
    onError: failed,
  });
  const statusChange = useMutation({
    mutationFn: (status: string) => saveStatus(project, status),
    onSuccess: () => { refresh(); toast.success("Status updated."); },
    onError: failed,
  });
  const accessChange = useMutation({
    mutationFn: ({ person, on }: { person: TeamPerson; on: boolean }) => setCanEdit(project, person, on),
    onSuccess: (_, { person, on }) => { refresh(); toast.success(on ? `${person.name} can now edit.` : `${person.name} can only view now.`); },
    onError: failed,
  });

  const steps = lifecycleSteps(project);
  const stepAt = lifecycleIndex(project);
  const stepsEditable = edit && canSetStatus(project, access);
  const next = nextPhase(phaseList);
  const fullPage = project.kind === "project" ? `/projects/${project.id}` : project.kind === "pitch" ? `/pitch/${project.slug || project.id}` : null;

  return (
    <div className="rz-canvas mx-auto max-w-5xl rounded-3xl p-4 text-foreground md:p-8">
      <div className="rz-canvas-glow" aria-hidden />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink />
        <div className="flex items-center gap-2">
          {fullPage && (
            <Link to={fullPage} className="glass inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-foreground">
              Full page
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
          {access.canEdit && !isNew && (
            <button
              type="button"
              aria-pressed={editing}
              onClick={() => setEditing((on) => !on)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground"
            >
              {editing ? <Eye className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
              {editing ? "Preview" : "Edit"}
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 flex justify-center">
        <nav aria-label="Project sections" className="flex max-w-full flex-wrap items-center justify-center gap-0.5 rounded-3xl bg-brand-ink p-1.5 text-primary-foreground shadow-lg sm:rounded-full">
          {!isNew && TABS.map((item) => {
            const on = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={on ? "page" : undefined}
                onClick={() => setTab(item.key)}
                data-liquid-keep="native"
                className="relative h-9 shrink-0 rounded-full px-4 text-sm font-medium"
              >
                {on && <motion.span layoutId="workspace-tab" transition={spring} className="absolute inset-0 rounded-full bg-white" />}
                <span className={`relative z-10 ${on ? "text-brand-ink" : "text-white"}`}>{item.label}</span>
              </button>
            );
          })}
          {!isNew && <span className="mx-2 h-5 w-px shrink-0 bg-white/25" />}
          <h1 className="max-w-[14rem] shrink-0 truncate px-3 text-base font-medium">{project.title || "New project"}</h1>
        </nav>
      </div>

      <p className="mt-3 flex justify-center">
        <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-foreground">
          <span className={`h-2 w-2 rounded-full ${access.canEdit ? "bg-brand-mint" : "bg-brand-ink"}`} />
          {access.label}
        </span>
      </p>

      {tab === "overview" && (
        <div className="mt-6 space-y-4">
          <ol aria-label="Project status" className="glass flex gap-1 overflow-x-auto rounded-full p-1.5">
            {steps.map((step, index) => {
              const current = index === stepAt;
              const content = (
                <>
                  {index < stepAt && <Check className="h-3.5 w-3.5" />}
                  {step.label}
                </>
              );
              const look = `flex h-11 w-full min-w-[6.5rem] items-center justify-center gap-1.5 rounded-full px-4 text-sm ${
                current ? "rhoze-gradient font-medium" : index < stepAt ? "text-foreground" : "text-muted-foreground"
              }`;
              return (
                <li key={step.key} className="flex-1" aria-current={current ? "step" : undefined}>
                  {stepsEditable ? (
                    <button type="button" data-liquid-keep={current ? undefined : "native"} disabled={statusChange.isPending || current} onClick={() => statusChange.mutate(step.key)} className={look}>
                      {content}
                    </button>
                  ) : (
                    <span className={look}>{content}</span>
                  )}
                </li>
              );
            })}
          </ol>

          <NextCard
            project={project}
            next={next}
            total={phaseList.length}
            edit={edit}
            busy={phaseChange.isPending}
            onDone={(phase) => phaseChange.mutate(() => setPhaseDone(phase, true))}
          />

          <WorkspaceRoadmap
            cover={project.cover}
            phases={phaseList}
            loading={phases.isLoading}
            editing={edit}
            canToggleDone={project.kind === "project"}
            canRemove={canRemovePhase(project)}
            busy={phaseChange.isPending}
            onAdd={(title) => {
              if (!user) return;
              phaseChange.mutate(() => addPhase(project, user.id, title, phaseList.length));
            }}
            onSave={(phase, patch) => phaseChange.mutate(() => savePhase(project, phase, patch))}
            onDone={(phase, done) => phaseChange.mutate(() => setPhaseDone(phase, done))}
            onRemove={(phase) => phaseChange.mutate(() => removePhase(project, phase))}
          />
        </div>
      )}

      {tab === "details" && (
        <DetailsForm
          project={project}
          access={access}
          edit={edit}
          onSave={async (input) => {
            if (!requireAuth("Sign in to save your project") || !user) return;
            await saveDetails(project, input, access.isOwner);
            refresh();
            toast.success("Saved.");
          }}
        />
      )}

      {tab === "team" && (
        <div className="mt-6">
          <WorkspaceTeamAccess
            ownerName={access.isOwner ? "You" : project.creator}
            team={team.data ?? []}
            loading={team.isLoading}
            isOwner={access.isOwner}
            busy={accessChange.isPending}
            onToggle={(person, on) => accessChange.mutate({ person, on })}
          />
        </div>
      )}
      {tab === "smartboard" && (
        <WorkspaceSmartBoard project={project} editable={access.isOwner && editing} />
      )}
    </div>
  );
}

function NextCard({ project, next, total, edit, busy, onDone }: {
  project: WorkspaceProject;
  next: { phase: WorkspacePhase; position: number } | null;
  total: number;
  edit: boolean;
  busy: boolean;
  onDone: (phase: WorkspacePhase) => void;
}) {
  const title = next ? next.phase.title : total ? "Everything on the roadmap is done" : edit ? "Add your first phase below" : "No roadmap yet";
  const canTick = !!next && edit && project.kind === "project" && phaseIsStored(next.phase);
  const pill = "inline-flex h-11 shrink-0 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground";
  return (
    <section aria-label="Next step" className="glass flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-4">
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">Next</p>
        <p className="mt-0.5 truncate font-display text-2xl tracking-tight">{title}</p>
      </div>
      {canTick ? (
        <button type="button" disabled={busy} onClick={() => onDone(next!.phase)} className={`${pill} gap-1.5 disabled:opacity-60`}>
          <Check className="h-4 w-4" />
          Mark done
        </button>
      ) : next ? (
        <span className={pill}>Phase {next.position} of {total}</span>
      ) : total ? (
        <span className={pill}>All done</span>
      ) : null}
    </section>
  );
}

function DetailsForm({ project, access, edit, onSave }: {
  project: WorkspaceProject;
  access: WorkspaceAccess;
  edit: boolean;
  onSave: (input: { title: string; summary: string; story: string; goal: string }) => Promise<void>;
}) {
  const [title, setTitle] = useState(project.title);
  const [summary, setSummary] = useState(project.summary);
  const [story, setStory] = useState(project.story);
  const [goal, setGoal] = useState(project.goalCad != null ? String(project.goalCad) : "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle(project.title);
    setSummary(project.summary);
    setStory(project.story);
    setGoal(project.goalCad != null ? String(project.goalCad) : "");
  }, [project]);

  const save = useMutation({
    mutationFn: () => onSave({ title, summary, story, goal }),
    onMutate: () => setError(null),
    onError: (problem) => setError((problem as Error)?.message || "That did not save. Try again."),
  });
  // On a pitch, the funding goal stays with its creator.
  const showGoal = project.kind !== "pitch" || access.isOwner;
  const field = "w-full rounded-2xl border border-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-ring read-only:opacity-70";

  return (
    <form
      className="glass mt-6 space-y-5 rounded-3xl p-5 md:p-6"
      onSubmit={(event) => { event.preventDefault(); if (edit && project.kind !== "draft") save.mutate(); }}
    >
      {project.sample && !access.canEdit && (
        <p className="text-sm text-muted-foreground">This is a sample. Start a pitch when you want one of your own.</p>
      )}
      <Field label="Title">
        <input value={title} readOnly={!edit} onChange={(event) => setTitle(event.target.value)} placeholder="Project title" className={`${field} h-11`} />
      </Field>
      <Field label="Summary">
        <textarea value={summary} readOnly={!edit} onChange={(event) => setSummary(event.target.value)} rows={3} placeholder="One or two lines on what this is." className={`${field} py-3`} />
      </Field>
      <Field label="Story">
        <textarea value={story} readOnly={!edit} onChange={(event) => setStory(event.target.value)} rows={6} placeholder="The story, and what this project needs." className={`${field} py-3`} />
      </Field>
      {showGoal && (
        <Field label="Goal, CAD">
          <input value={goal} readOnly={!edit} onChange={(event) => setGoal(event.target.value)} inputMode="decimal" placeholder="Funding goal" className={`${field} h-11`} />
        </Field>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {edit && project.kind !== "draft" && (
        <button type="submit" disabled={save.isPending} className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {save.isPending ? "Saving" : "Save changes"}
        </button>
      )}
      {project.kind === "draft" && (
        <p className="text-sm text-muted-foreground">
          New projects can't be saved from this page yet.{" "}
          <Link to="/pitch/new" className="font-medium text-foreground underline underline-offset-4">Start a pitch</Link> to get one going.
        </p>
      )}
    </form>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}

function BackLink() {
  return (
    <Link to="/workspace" className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
      <ArrowLeft className="h-4 w-4" />
      Workspace
    </Link>
  );
}

export default WorkspaceProjectEditorPage;
