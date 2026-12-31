/**
 * Pitch card for a project that arrived from rhozeland.com.
 * The link is /pitch/:projectId. The CAD goal is the number on the card.
 */
import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import BackerShell from "@/components/backer/BackerShell";
import { BackerDetails, BackerEmpty, BackerNotice, BackerNotFound, PitchSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import { Button } from "@/components/ui/button";
import { useAuthGate } from "@/components/AuthGateDialog";
import QuickMessageDialog from "@/components/messages/QuickMessageDialog";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { BackerOffer, PitchProgress } from "@/components/pitch/PitchFacts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { formatCad } from "@/lib/backer-format";
import { readPitchOffer, shownRaised } from "@/lib/pitch-intake";
import { loadRaisedByProject } from "@/lib/pitch-pledges";
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import ClaimLaunch from "@/components/pitch/ClaimLaunch";
import { OwnedPitchRecord } from "@/components/pitch/DraftPublish";
import { getPitch, listProgress } from "@/lib/pitch-db";
import { wantsPledgeFromSearch } from "@/lib/pitch-studio";

/** Server Incognito and any INDO ticker stay off the card. */
function showTicker(ticker: string | null | undefined): string {
  if (!ticker) return "";
  const bare = ticker.replace(/^\$/, "");
  if (/^indo$/i.test(bare)) return "";
  return ` · $${bare}`;
}

const PitchCardPage = () => {
  const { projectId } = useParams();
  const [search] = useSearchParams();
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  // Scan-to-back links open the sheet on first paint.
  const [pledgeOpen, setPledgeOpen] = useState(() => wantsPledgeFromSearch(search));
  const [messageOpen, setMessageOpen] = useState(false);
  const [rev, setRev] = useState(0);
  const handoffDraft = readRhozelandHandoff(search);

  const recordQuery = useQuery({
    queryKey: ["pitch-record", projectId],
    // A Square return uses the slug, so this is not limited to a project id.
    enabled: !!projectId,
    queryFn: async () => getPitch(projectId as string),
  });
  const recordRaised = useQuery({
    queryKey: ["pitch-raised", recordQuery.data?.id],
    enabled: !!recordQuery.data,
    queryFn: async () => {
      const id = recordQuery.data?.id ?? "";
      const totals = await listProgress([id]);
      return totals.get(id)?.total_pledged ?? 0;
    },
  });

  const projectQuery = useQuery({
    queryKey: ["pitch-card", projectId],
    enabled: isProjectId(projectId),
    queryFn: async () => {
      if (!isProjectId(projectId)) return null;
      const { data, error } = await supabase
        .from("projects")
        .select("id, user_id, title, description, categories, scope_of_work, pitch_ask_cad, pitch_media_url, cover_image_url, linked_token_mint, linked_token_ticker, backer_tokenized, tokenize_ready")
        .eq("id", projectId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const handoffQuery = useQuery({
    queryKey: ["pitch-handoff", projectId],
    enabled: isProjectId(projectId) && projectQuery.isSuccess && !projectQuery.data,
    queryFn: async () => {
      const db = supabase as unknown as { from: (table: string) => any };
      const fields = "id, title, cover_url, creator_name, pitch, goal_cad, slug, tokenized, coin_mint, published";
      const byId = await db
        .from("distribution_handoffs")
        .select(fields)
        .eq("id", projectId)
        .eq("published", true)
        .maybeSingle();
      if (byId.error) throw byId.error;
      if (byId.data) return byId.data;
      const byProject = await db
        .from("distribution_handoffs")
        .select(fields)
        .eq("project_id", projectId)
        .eq("published", true)
        .order("created_at", { ascending: false })
        .limit(1);
      if (byProject.error) throw byProject.error;
      return byProject.data?.[0] ?? null;
    },
  });

  const raisedQuery = useQuery({
    queryKey: ["pitch-raised", projectId],
    enabled: isProjectId(projectId),
    queryFn: async () => {
      const totals = await loadRaisedByProject([projectId as string]);
      return totals.get(projectId as string) ?? 0;
    },
  });

  const project = projectQuery.data;
  const handoff = handoffQuery.data;
  const offer = readPitchOffer(project?.categories, project?.scope_of_work || project?.description, { tokenizeLater: project?.tokenize_ready });
  const raised = useMemo(() => shownRaised(projectId || "", raisedQuery.data ?? 0), [projectId, raisedQuery.data, rev]);
  const own = !!user && user.id === project?.user_id;
  const goal = project?.pitch_ask_cad != null
    ? Number(project.pitch_ask_cad)
    : handoff?.goal_cad != null
      ? Number(handoff.goal_cad)
      : 0;
  const hasGoal = Number.isFinite(goal) && goal > 0;

  const media = project?.pitch_media_url || project?.cover_image_url || handoff?.cover_url;
  const mint = project?.linked_token_mint || handoff?.coin_mint;
  const title = project?.title || handoff?.title;
  const story = project?.description || handoff?.pitch;

  const early = pitchCardGate({ projectId, recordQuery, recordRaised, search, user, handoffDraft, projectQuery, handoffQuery, project, handoff });
  if (early) return early;

  return (
    <BackerShell>
      <p className="rz-desk-meta">Pitch · 01</p>
      <h1 className="mt-2 font-display text-4xl">Pitch</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {title}
      </p>
      <div className="mt-4">
        <BackerDisclaimer />
      </div>

      {(project || handoff) && (
        <article className="backer-card rz-desk-pitch mt-5 overflow-hidden rounded-3xl border border-border/80 bg-card p-3 shadow-sm sm:p-4">
          {media ? (
            <img src={media} alt="" className="rz-desk-media aspect-[16/10] w-full object-cover" />
          ) : (
            <div className="rz-desk-media rz-desk-media-empty aspect-[16/10] w-full" />
          )}
          <div className="space-y-4 p-5">
            <h2 className="font-display text-3xl leading-tight">{title}</h2>
            {handoff?.creator_name && <p className="text-sm text-muted-foreground">{handoff.creator_name}</p>}
            {story && <p className="text-sm text-muted-foreground">{story}</p>}

            {hasGoal && <div className="rounded-2xl bg-muted px-4 py-4">
              <p className="rz-desk-meta">Goal · CAD</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {formatCad(goal)}
              </p>
              <div className="mt-3">
                <PitchProgress raised={raised} goal={goal} />
              </div>
            </div>}

            <BackerOffer offer={offer} />

            <BackerDetails>
              {mint ? <p className="break-all text-sm text-muted-foreground">Linked token{showTicker(project?.linked_token_ticker)}: {mint}</p> : <BackerEmpty message="You can back this project without a token." actionLabel={project ? "Back this project" : "Browse projects"} to={project ? `/backer/${project.id}` : "/discover"} />}
            </BackerDetails>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" className="flex-1 rounded-full" onClick={() => setPledgeOpen(true)}>Back this</Button>
              <Button
                type="button"
                variant="outline"
                className="flex-1 rounded-full"
                disabled={!project?.user_id || own}
                onClick={() => {
                  if (requireAuth("Sign in to message the creator.")) setMessageOpen(true);
                }}
              >
                Message creator
              </Button>
            </div>
          </div>
        </article>
      )}
      {isProjectId(projectId) && (
        <PledgeSheet
          open={pledgeOpen}
          onOpenChange={setPledgeOpen}
          projectId={projectId}
          title={title || "this pitch"}
          offer={offer}
          onRecorded={() => setRev((value) => value + 1)}
        />
      )}
      {project?.user_id && (
        <QuickMessageDialog
          open={messageOpen}
          onOpenChange={setMessageOpen}
          recipientId={project.user_id}
          recipientName={handoff?.creator_name || "Creator"}
        />
      )}
    </BackerShell>
  );
};

function pitchCardGate(input: {
  projectId?: string;
  recordQuery: { isLoading: boolean; data: unknown; error: unknown; isFetching: boolean; refetch: () => unknown };
  recordRaised: { data?: number };
  search: URLSearchParams;
  user: { id: string } | null;
  handoffDraft: { id?: string | null } | null;
  projectQuery: { isLoading: boolean; isError: boolean; error: unknown; isFetching: boolean; refetch: () => unknown };
  handoffQuery: { isLoading: boolean; isError: boolean; error: unknown; isFetching: boolean; refetch: () => unknown };
  project: unknown;
  handoff: unknown;
}) {
  return recordGate(input) ?? draftGate(input) ?? projectGate(input);
}

/** A saved pitch wins, including a slug link such as /pitch/cozal-live-run. */
function recordGate(input: Parameters<typeof pitchCardGate>[0]) {
  if (input.projectId && input.recordQuery.isLoading) return <BackerShell><PitchSkeleton /></BackerShell>;
  if (input.recordQuery.data) {
    return <OwnedPitchRecord pitch={input.recordQuery.data as never} raised={input.recordRaised.data ?? 0} openPledge={wantsPledgeFromSearch(input.search)} viewer={input.user as never} />;
  }
  if (!input.recordQuery.error) return null;
  return <BackerShell><BackerNotice message={plainError(input.recordQuery.error, "This pitch couldn’t load.")} onRetry={() => { void input.recordQuery.refetch(); }} retrying={input.recordQuery.isFetching} /></BackerShell>;
}

function draftGate(input: Parameters<typeof pitchCardGate>[0]) {
  if (!input.handoffDraft) return null;
  return <BackerShell wide><ClaimLaunch draft={{ ...input.handoffDraft, id: input.handoffDraft.id || input.projectId || null } as never} /></BackerShell>;
}

function projectGate(input: Parameters<typeof pitchCardGate>[0]) {
  if (!isProjectId(input.projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  if (projectStillLoading(input)) return <BackerShell><PitchSkeleton /></BackerShell>;
  const loadError = projectLoadError(input);
  if (loadError) return <BackerShell><BackerNotice message={plainError(loadError, "This pitch couldn’t load.")} onRetry={() => { void retryProject(input); }} retrying={input.projectQuery.isFetching || input.handoffQuery.isFetching} /></BackerShell>;
  if (!input.project && !input.handoff) return <BackerShell><BackerNotFound /></BackerShell>;
  return null;
}

function projectStillLoading(input: Parameters<typeof pitchCardGate>[0]) {
  return isBusy(input.projectQuery) || (!input.project && isBusy(input.handoffQuery));
}

function projectLoadError(input: Parameters<typeof pitchCardGate>[0]) {
  return input.projectQuery.error || (!input.project && input.handoffQuery.error);
}

function retryProject(input: Parameters<typeof pitchCardGate>[0]) {
  if (input.projectQuery.error) return input.projectQuery.refetch();
  return input.handoffQuery.refetch();
}

export default PitchCardPage;

