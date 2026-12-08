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
        {(feed.data ?? []).map((project, index) => {
          const mediaUrl = project.pitch_media_url || project.cover_image_url;
          return (
            <li key={project.id} className="backer-card" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
              <Link
                to={`/pitch/${project.id}`}
                className="block overflow-hidden rounded-3xl border border-white/70 bg-white shadow-sm transition-transform duration-300 active:scale-[0.99]"
              >
                {mediaUrl ? (
                  <img src={mediaUrl} alt="" className="aspect-[16/10] w-full object-cover" />
                ) : (
                  <div className="aspect-[16/10] w-full bg-gradient-to-br from-neutral-100 to-neutral-200" />
                )}
                <div className="space-y-1 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-display text-2xl leading-tight">{project.title}</h2>
                    {project.backer_tokenized && (
                      <span className="rounded-full bg-neutral-950 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
                        {project.linked_token_ticker ? `$${project.linked_token_ticker}` : "Token"}
                      </span>
                    )}
                  </div>
                  {project.description && (
                    <p className="line-clamp-2 text-sm text-neutral-600">{project.description}</p>
                  )}
                  <p className="text-xs text-neutral-500">
                    {project.pitch_ask_cad != null ? `Goal ${formatCad(Number(project.pitch_ask_cad))}` : "No CAD goal yet"}
                    {" · "}
                    {Number(project.backing_count)} recent backing{Number(project.backing_count) === 1 ? "" : "s"}
                    {" · "}
                    {Number(project.view_count)} views
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {feed.data && feed.data.length === 0 && (
        <p className="mt-6 text-sm text-neutral-600">
          The feed is empty. Pitch a project and it will show up here.
        </p>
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
                <p className="text-xs text-neutral-500">Paste a pump.fun address that already exists. RhozeOS does not launch a token.</p>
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
