import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { WorkspaceProjectCard } from "@/components/workspace/WorkspaceProjectCard";
import { loadOwnedWorkspaceProjects, resolveWorkspaceGrid, workspaceEditPath } from "@/lib/workspace-projects";

/**
 * Workspace. The signed-in person's projects, as compact Flow pitch cards.
 * Guests and empty accounts see the house samples plus a way to start one.
 */
const WorkspaceProjectsPage = () => {
  const { user } = useAuth();
  const grid = useQuery({
    queryKey: ["workspace-projects", user?.id ?? "guest"],
    queryFn: async () => {
      if (!user) return resolveWorkspaceGrid([]);
      const owned = await loadOwnedWorkspaceProjects(user.id);
      return resolveWorkspaceGrid(owned);
    },
  });

  const items = grid.data?.items ?? [];
  const usingSamples = grid.data?.usingSamples ?? !user;
  const countLabel = usingSamples
    ? user
      ? "You don't have a project yet. Start a pitch, or open one of these samples."
      : "Sign in to see the projects you own. These samples show the card."
    : `${items.length} ${items.length === 1 ? "project" : "projects"}`;

  return (
    <div className="mx-auto max-w-6xl text-[#231F20]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/50">Workspace</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight">Your projects</h1>
          <p className="mt-2 max-w-xl text-sm text-[#231F20]/70">{grid.isLoading ? "Loading your projects." : countLabel}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/pitch/new" className="inline-flex h-9 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white">
            Start a Pitch
          </Link>
          <Link to={workspaceEditPath("new")} className="inline-flex h-9 items-center rounded-full rhoze-gradient px-4 text-sm font-medium text-[#231F20]">
            New Project
          </Link>
        </div>
      </div>

      {grid.isLoading && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-[24rem] animate-pulse rounded-[26px] bg-white/70 ring-1 ring-[#231F20]/10 sm:h-auto sm:aspect-[3/4]" />
          ))}
        </div>
      )}

      {grid.isSuccess && (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((project) => (
            <li key={project.id}>
              <WorkspaceProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default WorkspaceProjectsPage;
