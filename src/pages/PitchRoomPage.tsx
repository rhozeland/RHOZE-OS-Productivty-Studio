/**
 * Pitch Room. Artists pitching projects with a CAD goal lead the page; brands
 * posting open calls appear as a second side only while a call is open. Public to browse; sending a pitch
 * to a brand needs a signed-in account. Reads existing data only.
 */
import { motion } from "framer-motion";
import { spring } from "@/lib/motion";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import BackerShell, { projectPalette } from "@/components/backer/BackerShell";
import CoverCard from "@/components/CoverCard";
import { useAuthGate } from "@/components/AuthGateDialog";
import { BackerEmpty, BackerNotice, Block, isBusy, isFiniteNumber, plainError } from "@/components/backer/BackerStates";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import { formatCad, formatUsd } from "@/lib/backer-format";
import { MAX_PITCH_MESSAGE, OPEN_TO, deadlineLabel, openToFor, type OpenToKey } from "@/lib/pitch-room";
import { FollowPill, SelectPill } from "@/components/motion/Tactile";
import { displayTitle, isBlockedPublicCopy, isStudioCoinCampaign } from "@/lib/public-showcase";
import { readPitchOffer, shownRaised, type PitchOffer } from "@/lib/pitch-intake";
import { loadRaisedByProject } from "@/lib/pitch-pledges";
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import ClaimLaunch from "@/components/pitch/ClaimLaunch";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { BackerOffer, PitchProgress } from "@/components/pitch/PitchFacts";
import QuickMessageDialog from "@/components/messages/QuickMessageDialog";
import StudioCampaigns, { PitchRoomIntro } from "@/components/pitch/StudioCampaigns";

type Side = "artists" | "brands";

interface ArtistPitch {
  id: string;
  title: string;
  cover: string | null;
  creator: string | null;
  creatorId: string | null;
  goalCad: number;
  raisedCad: number;
  tokenized: boolean;
  offer: PitchOffer;
  openTo: OpenToKey[];
}

interface BrandCall {
  id: string;
  ownerId: string;
  brand: string;
  title: string;
  lookingFor: string | null;
  budget: string | null;
  deadline: string | null;
  openTo: OpenToKey[];
}

async function profileNames(ids: string[]): Promise<Map<string, string>> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return new Map();
  const { data } = await supabase.from("profiles").select("user_id, display_name, username").in("user_id", unique);
  return new Map((data ?? []).map((p) => [p.user_id, p.display_name || p.username || ""]));
}

async function loadArtistPitches(): Promise<ArtistPitch[]> {
  const db = supabase as unknown as { from: (table: string) => any };
  const [projects, handoffs] = await Promise.all([
    supabase
      .from("projects")
      .select("id, user_id, title, description, categories, scope_of_work, pitch_ask_cad, pitch_media_url, cover_image_url, backer_tokenized, tokenize_ready, linked_token_mint, created_at")
      .eq("is_public", true)
      .gt("pitch_ask_cad", 0)
      .order("created_at", { ascending: false })
      .limit(60),
    db
      .from("distribution_handoffs")
      .select("id, title, cover_url, creator_name, goal_cad, tokenized, coin_mint")
      .eq("published", true)
      .limit(60),
  ]);
  if (projects.error) throw projects.error;
  if (handoffs.error) throw handoffs.error;
  const names = await profileNames((projects.data ?? []).map((p) => p.user_id));
  const fromProjects: ArtistPitch[] = (projects.data ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    cover: p.pitch_media_url || p.cover_image_url || null,
    creator: names.get(p.user_id) || null,
    creatorId: p.user_id,
    goalCad: Number(p.pitch_ask_cad),
    raisedCad: 0,
    tokenized: !!p.backer_tokenized || !!p.linked_token_mint,
    offer: readPitchOffer(p.categories, p.scope_of_work || p.description, { tokenizeLater: p.tokenize_ready }),
    openTo: openToFor(p.categories, { hasGoal: true }),
  }));
  const seen = new Set(fromProjects.map((p) => p.id));
  const fromHandoffs: ArtistPitch[] = ((handoffs.data ?? []) as any[])
    .filter((h) => !seen.has(h.id))
    .map((h) => {
      const goal = Number(h.goal_cad);
      const hasGoal = Number.isFinite(goal) && goal > 0;
      return {
        id: h.id,
        title: h.title,
        cover: h.cover_url || null,
        creator: h.creator_name || null,
        creatorId: null,
        goalCad: hasGoal ? goal : 0,
        raisedCad: 0,
        tokenized: !!h.tokenized || !!h.coin_mint,
        offer: readPitchOffer(null, h.pitch || null),
        openTo: openToFor(null, { hasGoal }),
      };
    });
  const pitches = [...fromProjects, ...fromHandoffs];
  const raised = await loadRaisedByProject(pitches.map((pitch) => pitch.id));
  return pitches.map((pitch) => ({ ...pitch, raisedCad: raised.get(pitch.id) ?? 0 }));
}

async function loadBrandCalls(): Promise<BrandCall[]> {
  const { data, error } = await supabase
    .from("marketplace_listings")
    .select("id, user_id, title, description, category, tags, price, currency, delivery_days, created_at")
    .eq("is_active", true)
    .eq("listing_type", "project_request")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  const names = await profileNames((data ?? []).map((l) => l.user_id));
  return (data ?? []).map((l) => {
    const price = Number(l.price);
    return {
      id: l.id,
      ownerId: l.user_id,
      brand: names.get(l.user_id) || "Brand",
      title: l.title,
      lookingFor: l.description?.trim() || null,
      budget: Number.isFinite(price) && price > 0 ? `${price.toLocaleString("en-CA")} ${(l.currency || "CAD").toUpperCase()}` : null,
      deadline: deadlineLabel(l.description, l.tags, l.delivery_days),
      openTo: openToFor([...(l.tags ?? []), l.category]),
    };
  });
}

const GridSkeleton = () => (
  <ul className="rz-room-grid mt-6" aria-label="Loading pitches">
    {[0, 1, 2, 3, 4, 5].map((item) => (
      <li key={item}><Block className="aspect-[4/5] w-full rounded-3xl" /></li>
    ))}
  </ul>
);

const ChipRow = ({ keys }: { keys: OpenToKey[] }) =>
  keys.length === 0 ? null : (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="rz-desk-meta mr-1">Open to</span>
      {keys.map((key) => (
        <span key={key} className="rz-room-chip">{OPEN_TO.find((o) => o.key === key)?.label}</span>
      ))}
    </div>
  );

const ArtistCard = ({ pitch, usdPerCad, index }: { pitch: ArtistPitch; usdPerCad: number | null; index: number }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [rev, setRev] = useState(0);
  const raised = useMemo(() => shownRaised(pitch.id, pitch.raisedCad), [pitch.id, pitch.raisedCad, rev]);
  const own = !!user && user.id === pitch.creatorId;

  return (
    <li>
      <CoverCard id={pitch.id} to={`/pitch/${pitch.id}`} cover={pitch.cover} label={`Open pitch: ${pitch.title}`} index={index}>
        <h2 className="text-2xl leading-tight">{displayTitle(pitch.title)}</h2>
        {pitch.creator && <p className="rz-cover-sub mt-1 text-sm">{pitch.creator}</p>}
        {pitch.goalCad > 0 && (
          <div className="mt-4">
            <p className="rz-cover-meta">Goal</p>
            <p className="text-2xl tabular-nums">{formatCad(pitch.goalCad)}</p>
            {usdPerCad != null && <p className="rz-cover-sub text-xs tabular-nums">About {formatUsd(pitch.goalCad * usdPerCad)} USD</p>}
          </div>
        )}
        <div className="mt-3">
          <BackerOffer offer={pitch.offer} light />
        </div>
        {(pitch.openTo.length > 0 || pitch.tokenized) && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {pitch.openTo.map((key) => <span key={key} className="rz-cover-chip">{OPEN_TO.find((o) => o.key === key)?.label}</span>)}
            {pitch.tokenized && <span className="rz-cover-chip">Token optional</span>}
          </div>
        )}
        {pitch.goalCad > 0 && (
          <div className="mt-3">
            <PitchProgress raised={raised} goal={pitch.goalCad} />
          </div>
        )}
        <div className="mt-3">
          <FollowPill id={`pitch-${pitch.id}`} />
        </div>
      </CoverCard>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" className="rounded-full" onClick={() => setPledgeOpen(true)}>Back this</Button>
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          disabled={!pitch.creatorId || own}
          onClick={() => {
            if (requireAuth("Sign in to message the creator.")) setMessageOpen(true);
          }}
        >
          Message creator
        </Button>
      </div>
      <PledgeSheet
        open={pledgeOpen}
        onOpenChange={setPledgeOpen}
        projectId={pitch.id}
        title={pitch.title}
        offer={pitch.offer}
        onRecorded={() => setRev((value) => value + 1)}
      />
      {pitch.creatorId && (
        <QuickMessageDialog
          open={messageOpen}
          onOpenChange={setMessageOpen}
          recipientId={pitch.creatorId}
          recipientName={pitch.creator || "Creator"}
        />
      )}
    </li>
  );
};

const BrandCard = ({ call }: { call: BrandCall }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const mine = !!user && user.id === call.ownerId;

  const send = useMutation({
    mutationFn: async () => {
      const text = message.trim().slice(0, MAX_PITCH_MESSAGE);
      if (!user || !text) throw new Error("Missing data");
      const { error } = await supabase.from("listing_inquiries").insert({
        listing_id: call.id,
        sender_id: user.id,
        receiver_id: call.ownerId,
        message: text,
      });
      if (error) throw error;
    },
  });

  return (
    <li className="backer-card border p-5" data-palette={projectPalette(call.id).toLowerCase()}>
      <div className="rz-room-band rz-desk-media-empty" aria-hidden />
      <div className="mt-4 space-y-3">
        <div>
          <p className="rz-desk-meta">Open call · {call.brand}</p>
          <h2 className="mt-1 font-display text-xl">{call.title}</h2>
        </div>
        {call.lookingFor && (
          <div>
            <p className="rz-desk-meta">Looking for</p>
            <p className="mt-1 line-clamp-4 text-sm text-muted-foreground">{call.lookingFor}</p>
          </div>
        )}
        {(call.budget || call.deadline) && (
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {call.budget && <div><dt className="rz-desk-meta">Budget</dt><dd className="text-base font-semibold tabular-nums">{call.budget}</dd></div>}
            {call.deadline && <div><dt className="rz-desk-meta">Deadline</dt><dd className="text-base font-semibold">{call.deadline}</dd></div>}
          </dl>
        )}
        <ChipRow keys={call.openTo} />

        {send.isSuccess ? (
          <p role="status" className="text-sm text-foreground">Pitch sent. {call.brand} will see it as a new inquiry.</p>
        ) : mine ? (
          <p className="rz-desk-meta">Your open call</p>
        ) : !open ? (
          <Button type="button" size="sm" onClick={() => { if (requireAuth("Sign in to pitch to this brand")) setOpen(true); }}>Pitch to this brand</Button>
        ) : (
          <form
            className="space-y-2"
            onSubmit={(event) => { event.preventDefault(); if (message.trim()) send.mutate(); }}
          >
            <label htmlFor={`pitch-${call.id}`} className="rz-desk-meta">Your message</label>
            <Textarea
              id={`pitch-${call.id}`}
              value={message}
              maxLength={MAX_PITCH_MESSAGE}
              rows={4}
              onChange={(event) => setMessage(event.target.value.slice(0, MAX_PITCH_MESSAGE))}
              placeholder="Who you are and why this is a fit."
              className="rounded-2xl bg-card"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="rz-desk-meta tabular-nums">{message.length} / {MAX_PITCH_MESSAGE}</span>
              <Button type="submit" size="sm" disabled={!message.trim() || send.isPending}>
                {send.isPending ? "Sending" : "Pitch to this brand"}
              </Button>
            </div>
            {send.isError && (
              <p role="status" className="text-sm text-muted-foreground">
                {plainError(send.error, "Your pitch didn’t send. Please try again.")}
              </p>
            )}
          </form>
        )}
      </div>
    </li>
  );
};

const PitchRoomPage = () => {
  const [params, setParams] = useSearchParams();
  const handoff = readRhozelandHandoff(params);
  const wantsBrands = params.get("side") === "brands";
  const selected = (params.get("open") ?? "").split(",").filter((key): key is OpenToKey => OPEN_TO.some((o) => o.key === key));

  const artists = useQuery({ queryKey: ["pitch-room", "artists"], queryFn: loadArtistPitches, retry: 1, enabled: !handoff });
  const brands = useQuery({ queryKey: ["pitch-room", "brands"], queryFn: loadBrandCalls, retry: 1, enabled: !handoff });
  // The brand side only exists once there is a real open call to answer.
  const hasCalls = (brands.data?.length ?? 0) > 0;
  const side: Side = wantsBrands && hasCalls ? "brands" : "artists";
  const hasGoals = (artists.data ?? []).some((pitch) => pitch.goalCad > 0);

  // One quote covers every card: the CAD to USD rate is the same for all goals.
  const rate = useQuery({
    queryKey: ["pitch-room", "cad-usd"],
    enabled: side === "artists" && hasGoals,
    staleTime: 60_000,
    retry: false,
    queryFn: () => invokeEdge<BackerQuote>("coingecko-quote", { amount: 100, currency: "cad", mint: null }),
  });
  const usdPerCad = rate.data && isFiniteNumber(rate.data.amount_usd) && rate.data.amount_usd > 0 ? rate.data.amount_usd / 100 : null;

  const active = side === "artists" ? artists : brands;
  const items: { openTo: OpenToKey[] }[] = active.data ?? [];
  const available = OPEN_TO.filter((option) => items.some((item) => item.openTo.includes(option.key)));
  const applied = selected.filter((key) => available.some((option) => option.key === key));
  const matches = (item: { openTo: OpenToKey[] }) => applied.length === 0 || applied.some((key) => item.openTo.includes(key));

  const setSide = (next: Side) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === "artists") out.delete("side"); else out.set("side", next);
      return out;
    }, { replace: true });

  const toggle = (key: OpenToKey) =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      const next = applied.includes(key) ? applied.filter((k) => k !== key) : [...applied, key];
      if (next.length) out.set("open", next.join(",")); else out.delete("open");
      return out;
    }, { replace: true });

  const clear = () =>
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      out.delete("open");
      return out;
    }, { replace: true });

  const visibleArtists = (artists.data ?? []).filter(matches).filter((pitch) => !isBlockedPublicCopy(`${pitch.title} ${pitch.creator ?? ""}`) && !isStudioCoinCampaign(pitch.title));
  const visibleBrands = (brands.data ?? []).filter(matches).filter((call) => !isBlockedPublicCopy(`${call.title} ${call.brand} ${call.lookingFor ?? ""}`));
  const visibleCount = side === "artists" ? visibleArtists.length : visibleBrands.length;

  if (handoff) {
    return (
      <BackerShell wide>
        <ClaimLaunch draft={handoff} />
      </BackerShell>
    );
  }

  return (
    <BackerShell wide hasPrice={side === "artists" && usdPerCad != null && visibleArtists.some((p) => p.goalCad > 0)}>
      <PitchRoomIntro />

      {hasCalls && <div role="group" aria-label="Pitch Room side" className="rz-desk-nav mt-8 flex w-fit max-w-full items-center gap-1 rounded-full border border-border bg-card/80 p-1.5">
        {([["artists", "Artists pitching"], ["brands", "Brands calling"]] as const).map(([key, label]) => (
          <motion.button
            key={key}
            type="button"
            aria-pressed={side === key}
            whileTap={{ scale: 0.95 }}
            transition={spring}
            className={`relative isolate inline-flex h-9 items-center rounded-full px-4 text-xs font-medium transition-colors ${side === key ? "text-primary-foreground" : "text-foreground hover:bg-foreground/5"}`}
            onClick={() => setSide(key)}
          >
            {side === key && <motion.span layoutId="pitch-room-side" transition={spring} className="absolute inset-0 -z-10 rounded-full bg-primary" />}
            {label}
          </motion.button>
        ))}
      </div>}

      {available.length > 1 && (
        <div role="group" aria-label="Open to" className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rz-desk-meta mr-1">Open to</span>
          {available.map((option) => {
            const on = applied.includes(option.key);
            return (
              <SelectPill
                key={option.key}
                active={on}
                layoutId={`pitch-open-${option.key}`}
                onClick={() => toggle(option.key)}
              >
                {option.label}
              </SelectPill>
            );
          })}
        </div>
      )}

      {isBusy(active) && !active.data && <GridSkeleton />}
      {active.isError && !active.isFetching && !active.data && (
        <BackerNotice
          className="mt-6"
          message={plainError(active.error, side === "artists" ? "Pitches couldn’t load." : "Open calls couldn’t load.")}
          onRetry={() => { void active.refetch(); }}
        />
      )}

      {active.data && items.length === 0 && (
        side === "artists"
          ? <BackerEmpty className="mt-6" message="No pitches yet." actionLabel="Start a Pitch" to="/pitch/new" />
          : null
      )}

      {active.data && applied.length > 0 && items.length > 0 && visibleCount === 0 && (
        <div className="rz-desk-empty mt-6 border px-6 py-10 text-center">
          <p className="text-base text-muted-foreground">Nothing matches these filters.</p>
          <Button type="button" className="mt-5" onClick={clear}>Clear filters</Button>
        </div>
      )}

      {side === "artists" && <StudioCampaigns />}

      {side === "artists" && visibleArtists.length > 0 && (
        <ul className="rz-room-grid mt-6">
          {visibleArtists.map((pitch, index) => <ArtistCard key={pitch.id} pitch={pitch} usdPerCad={usdPerCad} index={index} />)}
        </ul>
      )}
      {side === "brands" && visibleBrands.length > 0 && (
        <ul className="rz-room-grid mt-6">
          {visibleBrands.map((call) => <BrandCard key={call.id} call={call} />)}
        </ul>
      )}
    </BackerShell>
  );
};

export default PitchRoomPage;
