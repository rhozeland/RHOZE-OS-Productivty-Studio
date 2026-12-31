import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { WorkspaceProjectCard } from "@/components/workspace/WorkspaceProjectCard";
import { StartPitchButton } from "@/components/pitch/StartPitchButton";
import { loadOwnedWorkspaceProjects, resolveWorkspaceGrid, workspaceEditPath, type WorkspaceProject } from "@/lib/workspace-projects";

/**
 * Workspace. The signed-in person's projects, as compact Flow pitch cards.
 * Only owned projects appear here; empty accounts never see demo cards.
 */
const WorkspaceProjectsPage = () => {
  const { user } = useAuth();
  const grid = useQuery({
    queryKey: ["workspace-projects", user?.id ?? "guest"],
    queryFn: async () => {
      if (!user) return resolveWorkspaceGrid([], null);
      const owned = await loadOwnedWorkspaceProjects(user.id);
      return resolveWorkspaceGrid(owned, user.id);
    },
  });

  const items = grid.data?.items ?? [];
  const countLabel = !user
    ? "Sign in to see your projects."
    : `${items.length} ${items.length === 1 ? "project" : "projects"} owned by you`;

  return (
    // Keep the signed-out explanation on its own stacking layer above the mesh.
    <div className="relative z-10 mx-auto max-w-6xl text-[#231F20]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/50">Workspace</p>
          <h1 className="mt-1 font-display text-4xl tracking-tight">Your projects</h1>
          <p className="mt-2 max-w-xl text-sm text-[#231F20]/70">{grid.isLoading ? "Loading your projects." : countLabel}</p>
        </div>
        {/* Signed-out visitors only need Sign in. Start pitch and New Project wait until they have an account. */}
        {user && (
          <div className="flex flex-wrap gap-2">
            <StartPitchButton />
            <Link to={workspaceEditPath("new")} className="inline-flex min-h-11 items-center rounded-full rhoze-gradient px-4 text-sm font-medium text-[#231F20]">
              New Project
            </Link>
          </div>
        )}
      </div>

      <WorkspaceGridBody loading={grid.isLoading} failed={grid.isError} ready={grid.isSuccess} items={items} signedIn={!!user} onRetry={() => { void grid.refetch(); }} />
    </div>
  );
};

function WorkspaceGridBody({ loading, failed, ready, items, signedIn, onRetry }: { loading: boolean; failed: boolean; ready: boolean; items: WorkspaceProject[]; signedIn: boolean; onRetry: () => void }) {
  if (loading) {
    return (
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="h-[24rem] animate-pulse rounded-[26px] bg-white/70 ring-1 ring-[#231F20]/10 sm:h-auto sm:aspect-[3/4]" />
        ))}
      </div>
    );
  }
  if (failed) {
    return (
      <div role="alert" className="mt-6 rounded-[24px] border border-border bg-card/70 p-6">
        <p className="text-sm">We couldn't load your projects. Please try again.</p>
        <button type="button" onClick={onRetry} className="mt-3 text-sm font-medium underline">Try again</button>
      </div>
    );
  }
  if (ready && items.length === 0) {
    return (
      <div className="mt-6 rounded-[24px] border border-border bg-card/70 p-8">
        <h2 className="text-xl font-medium">{signedIn ? "No projects yet" : "Your personal Workspace"}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {signedIn ? "Projects you create will appear here. Start a pitch to get going." : "Sign in to see the projects you own. No public or sample projects are shown here."}
        </p>
        {!signedIn && (
          <Link to="/auth" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">
            Sign in
          </Link>
        )}
      </div>
    );
  }
  if (!ready) return null;
  return (
    <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((project) => (
        <li key={project.id}>
          <WorkspaceProjectCard project={project} />
        </li>
      ))}
    </ul>
  );
}

export default WorkspaceProjectsPage;
