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
import QuotePanel from "@/components/backer/QuotePanel";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import { formatCad } from "@/lib/backer-format";

const PitchCardPage = () => {
  const { projectId } = useParams();

  const projectQuery = useQuery({
    queryKey: ["pitch-card", projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, title, description, pitch_ask_cad, pitch_deadline_at, pitch_backers_get, pitch_media_url, cover_image_url, linked_token_mint, linked_token_ticker, backer_tokenized, rhozeland_creator_name")
        .eq("id", projectId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const handoffQuery = useQuery({
    queryKey: ["pitch-handoff", projectId],
    enabled: !!projectId && !projectQuery.isLoading && !projectQuery.data,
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
  const tokenLinked = !!project?.backer_tokenized && !!project?.linked_token_mint || !!handoff?.tokenized && !!handoff?.coin_mint;
  const title = project?.title || handoff?.title;
  const story = project?.description || handoff?.pitch;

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

      {projectQuery.isLoading && <p className="mt-6 text-sm text-neutral-500">Loading the pitch…</p>}
      {projectQuery.error && (
        <p className="mt-6 text-sm text-red-700">{(projectQuery.error as Error).message}</p>
      )}
      {!projectQuery.isLoading && !handoffQuery.isLoading && !project && !handoff && (
        <p className="mt-6 text-sm text-neutral-600">That project is not public, or it does not exist.</p>
      )}

      {(project || handoff) && (
        <article className="backer-card mt-5 overflow-hidden rounded-3xl border border-white/80 bg-white shadow-sm">
          {media ? (
            <img src={media} alt="" className="aspect-[16/10] w-full object-cover" />
          ) : (
            <div className="aspect-[16/10] w-full bg-gradient-to-br from-neutral-100 to-neutral-200" />
          )}
          <div className="space-y-4 p-5">
            <h2 className="font-display text-3xl leading-tight">{title}</h2>
            {(handoff?.creator_name || project?.rhozeland_creator_name) && (
              <p className="text-sm text-neutral-500">{handoff?.creator_name || project?.rhozeland_creator_name}</p>
            )}
            {story && <p className="text-sm text-neutral-600">{story}</p>}

            <div className="rounded-2xl bg-neutral-50 px-4 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Goal</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">
                {hasGoal ? formatCad(goal) : "No CAD goal yet"}
              </p>
              <p className="mt-1 text-xs text-neutral-500">CAD first. USD and SOL use the same live rates as the desk.</p>
              {project?.pitch_deadline_at && (
                <p className="mt-2 text-xs text-neutral-500">
                  Deadline {new Date(project.pitch_deadline_at).toLocaleDateString()}
                </p>
              )}
              {/* The goal conversion is a price, so the credit sits on the card. */}
              <CoinGeckoCredit className="mt-2" />
            </div>

            {quoteQuery.isFetching && <p className="text-sm text-neutral-500">Asking CoinGecko…</p>}
            {quoteQuery.error && (
              <p className="text-sm text-red-700">{(quoteQuery.error as Error).message}</p>
            )}
            {quoteQuery.data && <QuotePanel quote={quoteQuery.data} />}

            <p className="rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm font-medium text-neutral-700">
              {tokenLinked
                ? `Token linked${project?.linked_token_ticker ? ` · $${project.linked_token_ticker}` : ""}. The mint is stored for Atlas. RhozeOS does not launch a coin.`
                : "No token linked"}
            </p>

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
