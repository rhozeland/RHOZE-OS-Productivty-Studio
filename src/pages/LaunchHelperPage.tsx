/**
 * RhozeOS Launch Helper: an optional, guided way to tokenize a project, shown
 * one card at a time. Guests can read the whole flow from a real public
 * project. Only the project owner can link a mint, through the same
 * linked_token_* fields the Backer desk already writes.
 */
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import BackerShell from "@/components/backer/BackerShell";
import { BackerNotice, BackerNotFound, DeskSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { COIN_LAUNCH_ENABLED, COIN_PREVIEW_ENABLED } from "@/lib/feature-flags";
import { LaunchFlow } from "@/pages/LaunchHelperFlow";

const HEADING = "Tokenize this project (Optional)";
const SUBTITLE = "Rhoze is about people backing each other. Tokenization is an optional extra layer if you want it.";

/** Guests see public projects; signed-in users also see their own. With no project in the address, the first one is preselected. */
const LaunchHelperPage = () => {
  // Coin launch stays in this file for later. The flag keeps the live flow off.
  if (!COIN_LAUNCH_ENABLED && COIN_PREVIEW_ENABLED) return <CoinPreview />;
  if (!COIN_LAUNCH_ENABLED) return <CoinsLater />;
  return <LaunchHelperLive />;
};

function CoinPreview() {
  const cards = [
    { title: "Create the project", body: "Start from a finished piece of work." },
    { title: "Pitch and goal", body: "Say what the work needs, in Canadian dollars." },
    { title: "Optional coin step", body: "A coin is not required to back a project." },
    { title: "Live page", body: "Fans follow the work. Coin launches are not open." },
  ];
  return (
    <BackerShell wide>
      <p className="text-sm font-medium text-[#231F20]/70">Preview. Coin launches are not open.</p>
      <h1 className="mt-3 font-display text-4xl">See how a project page comes together</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">This walk-through uses sample data. Nothing is saved, and no wallet is needed.</p>
      <ol className="mt-8 grid gap-4">
        {cards.map((card, i) => (
          <li key={card.title} className="rounded-[24px] bg-white px-5 py-4 shadow-sm ring-1 ring-[#231F20]/10">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#231F20]/60">Preview. Coin launches are not open.</p>
            <h2 className="mt-2 font-display text-2xl">{i + 1}. {card.title}</h2>
            <p className="mt-2 text-sm text-[#231F20]/75">{card.body}</p>
          </li>
        ))}
      </ol>
      <Link to="/why-coin" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-5 text-sm text-white">Read what backing does today</Link>
    </BackerShell>
  );
}

function CoinsLater() {
  return (
    <BackerShell>
      <h1 className="font-display text-4xl">Artist coins are coming later</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">Launching a coin is not available today. Backing a pitch stays in Canadian dollars. You can leave an email on the Solana page if you want to hear when fan access and perks open.</p>
      <Link to="/why-coin" className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-5 text-sm text-white">Read what Solana does today</Link>
    </BackerShell>
  );
}

const LaunchHelperLive = () => {
  const { projectId } = useParams();
  const { user } = useAuth();
  const listQuery = useQuery({
    queryKey: ["launch-projects", user?.id ?? "guest"],
    queryFn: async () => {
      const base = supabase.from("projects").select("id, title, user_id, is_public, cover_image_url").order("created_at", { ascending: false }).limit(24);
      const { data, error } = await (user ? base.or(`is_public.eq.true,user_id.eq.${user.id}`) : base.eq("is_public", true));
      if (error) throw error;
      const rows = data ?? [];
      // The signed-in user's own projects first, then projects with real cover art.
      const rank = (row: (typeof rows)[number]) => (user && row.user_id === user.id ? 0 : /^https:/i.test(row.cover_image_url ?? "") ? 1 : 2);
      return [...rows].sort((a, b) => rank(a) - rank(b));
    },
  });

  useEffect(() => { if (!projectId) document.title = "Rhoze Launch Helper"; }, [projectId]);

  const blocked = launchPickerState(projectId, listQuery);
  if (blocked) return blocked;
  const projects = listQuery.data ?? [];

  const picker = projects.map((item) => ({
    id: item.id,
    title: item.title,
    mine: !!user && item.user_id === user.id,
    cover: /^https:/i.test(item.cover_image_url ?? "") ? item.cover_image_url : null,
  }));
  return <LaunchFlow projectId={projectId ?? projects[0].id} picker={picker} />;
};

function launchPickerState(projectId: string | undefined, listQuery: { data?: unknown[]; isLoading: boolean; isError: boolean; isFetching: boolean; error: unknown; refetch: () => unknown }) {
  if (projectId && !isProjectId(projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  if (projectId) return null;
  if (isBusy(listQuery)) return <BackerShell><DeskSkeleton /></BackerShell>;
  if (listQuery.error) return <BackerShell><BackerNotice message={plainError(listQuery.error, "Projects couldn’t load.")} onRetry={() => { void listQuery.refetch(); }} retrying={listQuery.isFetching} /></BackerShell>;
  if ((listQuery.data ?? []).length === 0) {
    return (
      <BackerShell>
        <div className="mx-auto w-full max-w-[560px]">
          <p className="rz-desk-meta">Rhoze Launch Helper</p>
          <h1 className="mt-2 font-display !text-[28px] leading-tight">{HEADING}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{SUBTITLE}</p>
          <div className="rz-desk-empty mt-6 rounded-3xl border border-border/80 bg-card/90 px-6 py-10 text-center">
            <p className="text-base text-muted-foreground">No public projects yet.</p>
            <Button asChild className="mt-5"><Link to="/pitch">Open Pitch</Link></Button>
          </div>
        </div>
      </BackerShell>
    );
  }
  return null;
}

export default LaunchHelperPage;
