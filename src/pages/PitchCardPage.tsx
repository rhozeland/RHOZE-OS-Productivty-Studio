/**
 * Pitch card for a project that arrived from rhozeland.com.
 * The link is /pitch/:projectId. The CAD goal is the number on the card.
 * CoinGecko turns that goal into USD and SOL. Backing happens on the desk.
 */
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import BackerShell from "@/components/backer/BackerShell";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import { BackerDetails, BackerEmpty, BackerNotice, BackerNotFound, PitchSkeleton, QuoteSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import QuotePanel, { QuoteRateLines } from "@/components/backer/QuotePanel";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import { formatCad } from "@/lib/backer-format";

const PitchCardPage = () => {
  const { projectId } = useParams();

  const projectQuery = useQuery({
    queryKey: ["pitch-card", projectId],
    enabled: isProjectId(projectId),
    queryFn: async () => {
      if (!isProjectId(projectId)) return null;
      const { data, error } = await supabase
        .from("projects")
        .select("id, title, description, pitch_ask_cad, pitch_media_url, cover_image_url, linked_token_mint, linked_token_ticker, backer_tokenized")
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
      const { data, error } = await db
        .from("distribution_handoffs")
        .select("id, title, cover_url, creator_name, pitch, goal_cad, slug, tokenized, coin_mint, published")
        .eq("id", projectId)
        .eq("published", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const project = projectQuery.data;
  const handoff = handoffQuery.data;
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
      }),
  });

  const media = project?.pitch_media_url || project?.cover_image_url || handoff?.cover_url;
  const mint = project?.linked_token_mint || handoff?.coin_mint;
  const title = project?.title || handoff?.title;
  const story = project?.description || handoff?.pitch;

  if (!isProjectId(projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  if (isBusy(projectQuery) || (!project && isBusy(handoffQuery))) return <BackerShell><PitchSkeleton /></BackerShell>;
  const loadError = projectQuery.error || (!project && handoffQuery.error);
  if (loadError) return <BackerShell><BackerNotice message={plainError(loadError, "This pitch couldn’t load.")} onRetry={() => { void (projectQuery.error ? projectQuery.refetch() : handoffQuery.refetch()); }} retrying={projectQuery.isFetching || handoffQuery.isFetching} /></BackerShell>;
  if (!project && !handoff) return <BackerShell><BackerNotFound /></BackerShell>;

  return (
    <BackerShell>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">RhozeOS</p>
      <h1 className="mt-2 font-display text-4xl">Pitch</h1>
      <p className="mt-2 text-sm text-neutral-600">
        This card is the project rhozeland.com sent to distribution.
      </p>
      <div className="mt-4">
        <BackerDisclaimer />
      </div>

      {(project || handoff) && (
        <article className="backer-card mt-5 overflow-hidden rounded-3xl border border-white/80 bg-white shadow-sm">
          {media ? (
            <img src={media} alt="" className="aspect-[16/10] w-full object-cover" />
          ) : (
            <div className="aspect-[16/10] w-full bg-gradient-to-br from-neutral-100 to-neutral-200" />
          )}
          <div className="space-y-4 p-5">
            <h2 className="font-display text-3xl leading-tight">{title}</h2>
            {handoff?.creator_name && <p className="text-sm text-neutral-500">{handoff.creator_name}</p>}
            {story && <p className="text-sm text-neutral-600">{story}</p>}

            {hasGoal && <div className="rounded-2xl bg-neutral-50 px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Goal</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {formatCad(goal)}
              </p>
              <p className="mt-1 text-xs text-neutral-500">CAD first. USD and SOL use the same live rates as the desk.</p>
              {/* The goal conversion is a price, so the credit sits on the card. */}
              <CoinGeckoCredit className="mt-2" />
            </div>}

            {isBusy(quoteQuery) && <QuoteSkeleton />}
            {quoteQuery.error && (
              <BackerNotice message={plainError(quoteQuery.error, "Live prices couldn’t load.")} onRetry={() => { void quoteQuery.refetch(); }} retrying={quoteQuery.isFetching} />
            )}
            {!isBusy(quoteQuery) && !quoteQuery.error && quoteQuery.data && <QuotePanel quote={quoteQuery.data} />}

            <BackerDetails>
              {quoteQuery.data && <QuoteRateLines quote={quoteQuery.data} />}
              {mint ? <p className="break-all text-sm text-muted-foreground">Linked token{project?.linked_token_ticker ? ` · $${project.linked_token_ticker}` : ""}: {mint}</p> : <BackerEmpty message="You can back this project without a token." actionLabel={project ? "Back this project" : "Browse projects"} to={project ? `/backer/${project.id}` : "/discover"} />}
            </BackerDetails>

            {project && (
              <Button asChild className="w-full">
                <Link to={`/backer/${project.id}`}>Back this project</Link>
              </Button>
            )}
          </div>
        </article>
      )}
    </BackerShell>
  );
};

export default PitchCardPage;

