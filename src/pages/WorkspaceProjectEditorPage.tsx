import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { formatCad } from "@/lib/backer-format";
import {
  loadWorkspaceProject,
  workspaceCoverFit,
  workspaceCoverPosition,
  workspaceStatusLabel,
  type WorkspaceProject,
} from "@/lib/workspace-projects";

const STATUS_OPTIONS = ["draft", "live", "funded", "active", "completed"];

/**
 * Project editor shell. Title, status, cover, and details are in place
 * so the full save flow can land here next. Back returns to Workspace.
 */
const WorkspaceProjectEditorPage = () => {
  const { id = "" } = useParams<{ id: string }>();
  const project = useQuery({
    queryKey: ["workspace-project", id],
    enabled: !!id,
    queryFn: () => loadWorkspaceProject(id),
  });

  if (project.isLoading) {
    return <div className="mx-auto h-80 max-w-3xl animate-pulse rounded-[28px] bg-white/70" />;
  }
  if (!project.data) {
    return (
      <div className="mx-auto max-w-3xl text-[#231F20]">
        <BackLink />
        <h1 className="mt-6 font-display text-4xl">Project not found</h1>
        <p className="mt-2 text-sm text-[#231F20]/70">That project isn't on this workspace.</p>
      </div>
    );
  }
  return <EditorForm project={project.data} />;
};

function EditorForm({ project }: { project: WorkspaceProject }) {
  const [title, setTitle] = useState(project.title);
  const [status, setStatus] = useState(project.status || "draft");
  const [goal, setGoal] = useState(project.goalCad != null ? String(project.goalCad) : "");
  const [details, setDetails] = useState(project.story || project.summary);

  useEffect(() => {
    setTitle(project.title);
    setStatus(project.status || "draft");
    setGoal(project.goalCad != null ? String(project.goalCad) : "");
    setDetails(project.story || project.summary);
  }, [project]);

  const statuses = STATUS_OPTIONS.includes(status) ? STATUS_OPTIONS : [status, ...STATUS_OPTIONS];
  const goalNumber = Number(goal);

  return (
    <div className="mx-auto max-w-3xl text-[#231F20]">
      <BackLink />
      <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/50">Project editor</p>
      <h1 className="mt-1 font-display text-4xl tracking-tight">{title.trim() || "Untitled project"}</h1>
      {project.sample && (
        <p className="mt-2 text-sm text-[#231F20]/70">This is a sample. Start a pitch when you want one of your own.</p>
      )}

      <div className="relative mt-5 aspect-[16/9] overflow-hidden rounded-[28px] bg-[#231F20] ring-1 ring-white">
        <EditorCover project={project} title={title || project.title} />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#231F20]/80 to-transparent" />
        <div className="absolute bottom-4 left-4 rounded-2xl bg-[#231F20]/80 px-3 py-2 text-white backdrop-blur-sm">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-white/80">
            {Number.isFinite(goalNumber) && goalNumber > 0 ? "Goal, CAD" : workspaceStatusLabel(status)}
          </p>
          {Number.isFinite(goalNumber) && goalNumber > 0 && (
            <p className="font-display text-2xl tabular-nums leading-none">{formatCad(goalNumber)}</p>
          )}
        </div>
      </div>

      <form className="mt-4 space-y-5 rounded-[28px] bg-white p-5 ring-1 ring-[#231F20]/10" onSubmit={(event) => event.preventDefault()}>
        <Field label="Title">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Project title"
            className="h-11 w-full rounded-2xl border border-[#231F20]/10 bg-[#F4F6F7] px-3 text-sm outline-none focus:ring-2 focus:ring-[#C4B5FD]"
          />
        </Field>
        <Field label="Status">
          <div className="flex flex-wrap gap-2">
            {statuses.map((option) => {
              const on = option === status;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => setStatus(option)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ${on ? "rhoze-gradient text-[#231F20]" : "bg-[#F4F6F7] text-[#231F20]/70"}`}
                >
                  {workspaceStatusLabel(option)}
                </button>
              );
            })}
          </div>
        </Field>
        <Field label="Cover">
          <p className="rounded-2xl bg-[#F4F6F7] px-3 py-3 text-sm text-[#231F20]/70">
            {project.cover ? "Cover artwork is on the card above." : "Add cover artwork when editing is fully wired."}
          </p>
        </Field>
        <Field label="Goal, CAD">
          <input
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
            inputMode="decimal"
            placeholder="Funding goal"
            className="h-11 w-full rounded-2xl border border-[#231F20]/10 bg-[#F4F6F7] px-3 text-sm outline-none focus:ring-2 focus:ring-[#C4B5FD]"
          />
        </Field>
        <Field label="Details">
          <textarea
            value={details}
            onChange={(event) => setDetails(event.target.value)}
            rows={6}
            placeholder="Story, rewards, and what this project needs."
            className="w-full rounded-2xl border border-[#231F20]/10 bg-[#F4F6F7] px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-[#C4B5FD]"
          />
        </Field>
        <p className="text-xs text-[#231F20]/50">This shell holds the project. Saving and the rest of editing come next.</p>
      </form>
    </div>
  );
}

function EditorCover({ project, title }: { project: WorkspaceProject; title: string }) {
  if (!project.cover) {
    return (
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_80%_0%,#FDE68A_0%,#F9A8D4_24%,#C4B5FD_40%,transparent_62%),linear-gradient(165deg,#231F20_10%,#3a3436_100%)]" />
    );
  }
  const fit = workspaceCoverFit(project.cover);
  const position = workspaceCoverPosition(title);
  if (fit === "cover") {
    return <img src={project.cover} alt="" className={`absolute inset-0 h-full w-full object-cover ${position}`} />;
  }
  return (
    <>
      <img src={project.cover} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl" />
      <img src={project.cover} alt="" className="absolute inset-0 h-full w-full object-contain" />
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/50">{label}</span>
      <div className="mt-2">{children}</div>
    </label>
  );
}

function BackLink() {
  return (
    <Link to="/workspace" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#231F20]/80 hover:text-[#231F20]">
      <ArrowLeft className="h-4 w-4" />
      Workspace
    </Link>
  );
}

export default WorkspaceProjectEditorPage;
