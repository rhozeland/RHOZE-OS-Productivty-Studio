/**
 * Pitch card for a project that arrived from rhozeland.com.
 * The link is /pitch/:projectId. The CAD goal is the number on the card.
 * CoinGecko turns that goal into USD and SOL. Backing happens on the desk.
 */
import { Link, useParams, useSearchParams } from "react-router-dom";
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
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import ClaimLaunch from "@/components/pitch/ClaimLaunch";

const PitchCardPage = () => {
  const { projectId } = useParams();
  const [search] = useSearchParams();
  const handoffDraft = readRhozelandHandoff(search);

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
              {/* The goal conversion is a price, so the credit sits on the card. */}
              <CoinGeckoCredit className="mt-2" />
            </div>}

            {isBusy(quoteQuery) && <QuoteSkeleton />}
            {quoteQuery.error && (
              <BackerNotice message={plainError(quoteQuery.error, "Live prices couldn’t load.")} onRetry={() => { void quoteQuery.refetch(); }} retrying={quoteQuery.isFetching} />
            )}
            {!isBusy(quoteQuery) && !quoteQuery.error && quoteQuery.data && <QuotePanel quote={quoteQuery.data} />}

            <BackerDetails>
              {quoteQuery.data && !quoteQuery.error && <div><QuoteRateLines quote={quoteQuery.data} /><CoinGeckoCredit className="mt-2" /></div>}
              {mint ? <p className="break-all text-sm text-muted-foreground">Linked token{project?.linked_token_ticker ? ` · $${project.linked_token_ticker}` : ""}: {mint}</p> : <BackerEmpty message="You can back this project without a token." actionLabel={project ? "Back this project" : "Browse projects"} to={project ? `/backer/${project.id}` : "/discover"} />}
            </BackerDetails>

            <div>
              <p className="rz-desk-meta">Two ways to back</p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                <li className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Project backing</span> — supports this one project.</li>
                <li className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Artist backing</span> — supports the artist’s wider work.</li>
              </ul>
            </div>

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

