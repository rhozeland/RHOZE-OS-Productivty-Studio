/**
 * Scrollable pitch feed. Newest attention wins: verified Devnet backings
 * from the last week count five times a view.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { BackerFeedProject } from "@/lib/backer";
import { formatCad } from "@/lib/backer-format";
import { isValidSolanaAddress } from "@/lib/solana";
import { isBlockedRhozeTitle } from "@/lib/rhoze-catalog";
import CommunityBoard from "@/components/initiatives/CommunityBoard";
import { FollowPill, ProgressPill, TiltCard } from "@/components/motion/Tactile";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function friendlyFeedError(message: string): string {
  if (/backer_trending_feed|pitch_ask_cad|backer_tokenized|schema cache/i.test(message)) {
    return "The pitch feed is not on this database yet. Apply the Backer migrations, then reload.";
  }
  return message;
}

const BackerFeed = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [story, setStory] = useState("");
  const [media, setMedia] = useState("");
  const [ask, setAsk] = useState("");
  const [tokenize, setTokenize] = useState(false);
  const [mint, setMint] = useState("");
  const [ticker, setTicker] = useState("");
  const [treasury, setTreasury] = useState("");
  const [followed, setFollowed] = useState<Record<string, boolean>>({});

  const feed = useQuery({
    queryKey: ["backer-feed"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("backer_trending_feed");
      if (error) throw error;
      return (data ?? []) as BackerFeedProject[];
    },
  });

  const pitch = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to pitch");
      const name = title.trim();
      if (!name) throw new Error("Give the project a title");
      const askCad = ask.trim() ? Number(ask) : null;
      if (askCad != null && (!Number.isFinite(askCad) || askCad < 0)) {
        throw new Error("The CAD goal must be a number, or leave it blank");
      }
      const mintTrim = mint.trim();
      if (tokenize && !MINT_RE.test(mintTrim)) {
        throw new Error("Paste the existing Solana mint. This does not create a coin.");
      }
      const treasuryTrim = treasury.trim();
      if (treasuryTrim && !isValidSolanaAddress(treasuryTrim)) {
        throw new Error("That Devnet treasury is not a Solana address");
      }
      const mediaTrim = media.trim();
      const { data, error } = await supabase
        .from("projects")
        .insert({
          user_id: user.id,
          title: name,
          description: story.trim() || null,
          pitch_ask_cad: askCad,
          pitch_media_url: mediaTrim || null,
          cover_image_url: mediaTrim || null,
          is_public: true,
          backer_tokenized: tokenize,
          linked_token_mint: tokenize ? mintTrim : null,
          linked_token_ticker: tokenize && ticker.trim() ? ticker.trim().toUpperCase() : null,
          devnet_treasury: treasuryTrim || null,
          currency: "CAD",
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: (id) => {
      toast.success("Pitch is on the feed");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["backer-feed"] });
      navigate(`/backer/${id}`);
    },
    onError: (error: Error) => toast.error(friendlyFeedError(error.message)),
  });

  return (
    <div className="py-2">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-500">RhozeOS</p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <h1 className="font-display text-4xl leading-none">Rhozeland Backer</h1>
        <Button type="button" className="shrink-0" onClick={() => setOpen(true)}>
          Pitch
        </Button>
      </div>
      <p className="mt-3 text-sm text-neutral-700">
        Scroll projects. Open one. Back it with test SOL.
      </p>
      <div className="mt-4">
        <BackerDisclaimer />
      </div>

      {feed.isLoading && <p className="mt-6 text-sm text-neutral-500">Loading the feed…</p>}
      {feed.error && (
        <p className="mt-6 text-sm text-red-700">{friendlyFeedError((feed.error as Error).message)}</p>
      )}

      <ul className="mt-5 space-y-4">
        {(feed.data ?? []).filter((project) => !isBlockedRhozeTitle(project.title)).map((project, index) => {
          const mediaUrl = project.pitch_media_url || project.cover_image_url;
          const goal = project.pitch_ask_cad != null ? Number(project.pitch_ask_cad) : 0;
          const backed = Number(project.backing_count) || 0;
          const pct = goal > 0 ? Math.min(100, backed * 10) : 0;
          return (
            <li key={project.id} className="backer-card min-w-0" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
              <TiltCard className="overflow-hidden rounded-3xl border border-white/70 bg-white shadow-sm">
                <Link to={`/pitch/${project.id}`} className="block">
                  {mediaUrl ? (
                    <img src={mediaUrl} alt="" className="aspect-[16/10] w-full object-cover" />
                  ) : (
                    <div className="aspect-[16/10] w-full bg-gradient-to-br from-neutral-100 to-neutral-200" />
                  )}
                </Link>
                <div className="space-y-3 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/pitch/${project.id}`} className="min-w-0">
                      <h2 className="font-display text-2xl leading-tight">{project.title}</h2>
                    </Link>
                    <FollowPill
                      following={!!followed[project.id]}
                      onChange={(next) => setFollowed((current) => ({ ...current, [project.id]: next }))}
                    />
                  </div>
                  {project.description && (
                    <p className="line-clamp-2 text-sm text-neutral-600">{project.description}</p>
                  )}
                  <ProgressPill value={pct} label={goal > 0 ? `Goal ${formatCad(goal)}` : "No CAD goal yet"} />
                  <p className="text-xs text-neutral-500">
                    {backed} recent backing{backed === 1 ? "" : "s"}
                    {" · "}
                    {Number(project.view_count)} views
                  </p>
                </div>
              </TiltCard>
            </li>
          );
        })}
      </ul>

      {feed.data && feed.data.filter((project) => !isBlockedRhozeTitle(project.title)).length === 0 && (
        <div className="mt-6">
          <p className="text-sm text-neutral-600">No live pitches yet. These are the Rhozeland initiatives.</p>
          <div className="mt-4">
            <CommunityBoard initialView="list" heading="Community work" lede="Original Rhozeland projects only." />
          </div>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto bg-white text-neutral-950 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Pitch a project</DialogTitle>
            <DialogDescription>
              Title, a picture or clip, and what you are asking for. Linking a mint does not launch a coin.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              pitch.mutate();
            }}
          >
            <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Title" className="bg-white" />
            <Textarea value={story} onChange={(event) => setStory(event.target.value)} placeholder="The story, in a few lines" className="bg-white" />
            <Input value={media} onChange={(event) => setMedia(event.target.value)} placeholder="Image or video URL" className="bg-white" />
            <Input value={ask} onChange={(event) => setAsk(event.target.value)} inputMode="decimal" placeholder="CAD goal (optional)" className="bg-white" />
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 px-3 py-3">
              <div>
                <p className="text-sm font-medium">Tokenize</p>
                <p className="text-xs text-neutral-500">Optional. Paste a mint that already exists. RhozeOS does not launch a coin.</p>
              </div>
              <Switch checked={tokenize} onCheckedChange={setTokenize} />
            </div>
            {tokenize && (
              <>
                <Input value={mint} onChange={(event) => setMint(event.target.value)} placeholder="Solana mint address" className="bg-white font-mono text-xs" />
                <Input value={ticker} onChange={(event) => setTicker(event.target.value)} placeholder="Ticker (optional)" className="bg-white" />
              </>
            )}
            <Input value={treasury} onChange={(event) => setTreasury(event.target.value)} placeholder="Devnet treasury (optional)" className="bg-white font-mono text-xs" />
            <Button type="submit" className="w-full" disabled={pitch.isPending}>
              {pitch.isPending ? "Publishing…" : "Publish to the feed"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BackerFeed;
