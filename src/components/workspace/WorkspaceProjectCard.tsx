import type { MouseEvent } from "react";
import { SinkTilt } from "@/components/SinkTilt";
import { Link } from "react-router-dom";
import { ArrowUpRight, Pencil, Share2 } from "lucide-react";
import { formatCad } from "@/lib/backer-format";
import {
  workspaceCoverFit,
  workspaceCoverPosition,
  workspaceEditPath,
  workspaceInitials,
  workspaceStatusLabel,
  type WorkspaceProject,
} from "@/lib/workspace-projects";

/**
 * Compact Discover Flow Mode pitch card.
 * Same pieces as the full-screen card — rounded cover, creator pill,
 * dark goal chip, white title, white action strip — sized for a grid.
 */
export function WorkspaceProjectCard({ project }: { project: WorkspaceProject }) {
  const href = workspaceEditPath(project.id);
  const creator = project.creator || "Rhozeland";
  const title = project.title || "Untitled project";
  const status = workspaceStatusLabel(project.status);
  const shareUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/pitch/${project.slug || project.id}`;

  const share = async (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // The card still opens the editor if the clipboard is blocked.
    }
  };

  return (
    <SinkTilt className="rounded-[26px]">
    <article className="group relative h-[24rem] overflow-hidden rounded-[26px] bg-[#231F20] shadow-[0_22px_50px_-32px_rgba(35,31,32,0.55)] ring-1 ring-white sm:h-auto sm:aspect-[3/4]">
      <Link to={href} aria-label={`Edit ${title}`} className="absolute inset-0 z-10">
        <span className="sr-only">Edit {title}</span>
      </Link>
      <Cover project={project} title={title} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-[#231F20]/92 via-[#231F20]/55 to-transparent" />

      <div className="pointer-events-none absolute left-3 top-3 z-20 flex max-w-[68%] items-center gap-2 rounded-full bg-white/80 py-1 pl-1 pr-3 shadow-sm ring-1 ring-white backdrop-blur-md">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full rhoze-gradient text-[10px] font-semibold text-[#231F20] ring-2 ring-white">
          {workspaceInitials(creator)}
        </span>
        <span className="truncate text-xs font-medium text-[#231F20]">{creator}</span>
      </div>
      {project.shared && (
        <span className="pointer-events-none absolute right-3 top-3 z-20 rounded-full rhoze-gradient px-2 py-1 text-[10px] font-medium uppercase tracking-[0.14em]">
          Shared with you
        </span>
      )}
      {project.sample && (
        <span className="pointer-events-none absolute right-3 top-3 z-20 rounded-full rhoze-gradient px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#231F20]">
          Sample
        </span>
      )}

      <div className="pointer-events-none absolute inset-x-3 bottom-[3.35rem] z-20 text-white">
        <div className="mb-2 inline-block max-w-[11rem] rounded-2xl bg-[#231F20]/80 px-2.5 py-1.5 backdrop-blur-sm">
          <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-white/80">
            {project.goalCad != null ? "Goal, CAD" : status}
          </p>
          {project.goalCad != null && (
            <p className="font-display text-lg tabular-nums leading-none">{formatCad(project.goalCad)}</p>
          )}
          {project.goalCad != null && (
            <p className="mt-1 text-[10px] font-medium uppercase tracking-[0.14em] text-white/75">{status}</p>
          )}
        </div>
        <h2 className="line-clamp-2 font-display text-xl font-semibold leading-[1.02] tracking-tight drop-shadow-[0_2px_12px_rgba(35,31,32,0.9)] sm:text-2xl">
          {title}
        </h2>
      </div>

      <div className="absolute inset-x-2 bottom-2 z-20 flex items-center gap-1 rounded-full bg-white/90 p-1 shadow-sm ring-1 ring-white backdrop-blur-xl">
        <button
          type="button"
          aria-label={`Share ${title}`}
          onClick={share}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#231F20] hover:bg-[#F4F6F7]"
        >
          <Share2 className="h-3.5 w-3.5" />
        </button>
        <Link
          to={href}
          aria-label={`Open ${title}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#231F20] hover:bg-[#F4F6F7]"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <Link
          to={href}
          className="ml-auto inline-flex h-8 items-center gap-1 rounded-full bg-[#231F20] px-3 text-xs font-medium text-white"
        >
          <Pencil className="h-3.5 w-3.5" />
          {project.shared ? "Open" : "Edit"}
        </Link>
      </div>
    </article>
    </SinkTilt>
  );
}

function Cover({ project, title }: { project: WorkspaceProject; title: string }) {
  if (!project.cover) {
    return (
      <div className="rhoze-cover-wash absolute inset-0" />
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
