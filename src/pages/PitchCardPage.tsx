/**
 * Pitch card for a project that arrived from rhozeland.com.
 * The link is /pitch/:projectId. The CAD goal is the number on the card.
 * CoinGecko turns that goal into USD and SOL. Backing happens on the desk.
 */
import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import BackerShell from "@/components/backer/BackerShell";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import { BackerDetails, BackerEmpty, BackerNotice, BackerNotFound, PitchSkeleton, QuoteSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import QuotePanel, { QuoteRateLines } from "@/components/backer/QuotePanel";
import { Button } from "@/components/ui/button";
import { useAuthGate } from "@/components/AuthGateDialog";
import QuickMessageDialog from "@/components/messages/QuickMessageDialog";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { BackerOffer, DevNetBadge, PitchProgress } from "@/components/pitch/PitchFacts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import { formatCad } from "@/lib/backer-format";
import { readPitchOffer, shownRaised } from "@/lib/pitch-intake";
import { loadRaisedByProject } from "@/lib/pitch-pledges";
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import ClaimLaunch from "@/components/pitch/ClaimLaunch";

const PitchCardPage = () => {
  const { projectId } = useParams();
  const [search] = useSearchParams();
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [rev, setRev] = useState(0);
  const handoffDraft = readRhozelandHandoff(search);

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

  const quoteQuery = useQuery({
    queryKey: ["pitch-quote", projectId, goal],
    enabled: hasGoal,
    staleTime: 30_000,
    retry: false,
    queryFn: () =>
      invokeEdge<BackerQuote>("coingecko-quote", {
        amount: goal,
        currency: "cad",
        mint: project?.linked_token_mint || handoff?.coin_mint || null,
      }),
  });

  const media = project?.pitch_media_url || project?.cover_image_url || handoff?.cover_url;
  const mint = project?.linked_token_mint || handoff?.coin_mint;
  const title = project?.title || handoff?.title;
  const story = project?.description || handoff?.pitch;

  if (handoffDraft) {
    return (
      <BackerShell wide>
        <ClaimLaunch draft={{ ...handoffDraft, id: handoffDraft.id || projectId || null }} />
      </BackerShell>
    );
  }

  if (!isProjectId(projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  if (isBusy(projectQuery) || (!project && isBusy(handoffQuery))) return <BackerShell><PitchSkeleton /></BackerShell>;
  const loadError = projectQuery.error || (!project && handoffQuery.error);
  if (loadError) return <BackerShell><BackerNotice message={plainError(loadError, "This pitch couldn’t load.")} onRetry={() => { void (projectQuery.error ? projectQuery.refetch() : handoffQuery.refetch()); }} retrying={projectQuery.isFetching || handoffQuery.isFetching} /></BackerShell>;
  if (!project && !handoff) return <BackerShell><BackerNotFound /></BackerShell>;

  return (
    <BackerShell hasPrice={hasGoal || !!quoteQuery.data}>
      <p className="rz-desk-meta">Pitch · 01</p>
      <h1 className="mt-2 font-display text-4xl">Pitch Room</h1>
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
              <p className="mt-1 text-xs text-muted-foreground">CAD first. USD and SOL use the same live rates as the desk.</p>
              <div className="mt-3">
                <PitchProgress raised={raised} goal={goal} />
              </div>
              {/* The goal conversion is a price, so the credit sits on the card. */}
              <CoinGeckoCredit className="mt-2" />
            </div>}

            <BackerOffer offer={offer} />
            {offer.tokenizeLater && <DevNetBadge />}

            {isBusy(quoteQuery) && <QuoteSkeleton />}
            {quoteQuery.error && (
              <BackerNotice message={plainError(quoteQuery.error, "Live prices couldn’t load.")} onRetry={() => { void quoteQuery.refetch(); }} retrying={quoteQuery.isFetching} />
            )}
            {!isBusy(quoteQuery) && !quoteQuery.error && quoteQuery.data && <QuotePanel quote={quoteQuery.data} />}

            <BackerDetails>
              {quoteQuery.data && !quoteQuery.error && <div><QuoteRateLines quote={quoteQuery.data} /><CoinGeckoCredit className="mt-2" /></div>}
              {mint ? <p className="break-all text-sm text-muted-foreground">Linked token{project?.linked_token_ticker ? ` · $${project.linked_token_ticker}` : ""}: {mint}</p> : <BackerEmpty message="You can back this project without a token." actionLabel={project ? "Back this project" : "Browse projects"} to={project ? `/backer/${project.id}` : "/discover"} />}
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

export default PitchCardPage;

