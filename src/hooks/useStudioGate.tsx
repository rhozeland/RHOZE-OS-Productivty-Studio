import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useAdminCheck } from "@/hooks/useAdminCheck";
import { canVisitStudio } from "@/lib/pitch-studio";
import { isLocalStudioPreview } from "@/lib/pitch-team-backers";

/** Decide whether Manage stays closed. The page itself stays a thin caller. */
export function useStudioGate(input: {
  loading: boolean;
  row: { slug: string | null; id: string } | null | undefined;
  signedIn: boolean;
  role: string | null;
  isCreator: boolean;
  closed: (signedIn: boolean, pitchId: string) => ReactNode;
}): ReactNode | null {
  const { isAdmin, loading: adminLoading } = useAdminCheck();
  const [search] = useSearchParams();
  if (input.loading || adminLoading) return <p className="text-sm">Loading the project.</p>;
  if (!input.row) return <p className="text-sm">That project is not in Rhoze.</p>;
  // Localhost screenshot preview only. Live Manage still uses the owner/collaborator/admin rule.
  if (isLocalStudioPreview({ hostname: window.location.hostname, preview: search.get("preview") })) return null;
  if (canVisitStudio({ signedIn: input.signedIn, role: input.role, isCreator: input.isCreator, isAdmin })) return null;
  return input.closed(input.signedIn, input.row.slug || input.row.id);
}
