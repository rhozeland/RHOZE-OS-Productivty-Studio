/**
 * Pitch Room. Artists pitching projects with a CAD goal lead the page; brands
 * posting open calls appear as a second side only while a call is open. Public to browse; sending a pitch
 * to a brand needs a signed-in account. Reads existing data only.
 */
import { motion } from "framer-motion";
import { spring } from "@/lib/motion";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import BackerShell, { projectPalette } from "@/components/backer/BackerShell";
import { useAuthGate } from "@/components/AuthGateDialog";
import { BackerEmpty, BackerNotice, Block, isBusy, plainError } from "@/components/backer/BackerStates";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { formatCadShort } from "@/lib/backer-format";
import { MAX_PITCH_MESSAGE, OPEN_TO, deadlineLabel, openToFor, type OpenToKey } from "@/lib/pitch-room";
import { SelectPill } from "@/components/motion/Tactile";
import { SinkTilt } from "@/components/SinkTilt";
import { displayTitle, isBlockedPublicCopy, publicHouseLine } from "@/lib/public-showcase";
import { formatDeadline, progressPercent, shownRaised, type PitchOffer } from "@/lib/pitch-intake";
import { useManageablePitches } from "@/hooks/useManageablePitches";
import { closeDuePitches, listLivePitches, listProgress, type PitchRow } from "@/lib/pitch-db";
import { readRhozelandHandoff } from "@/lib/rhozeland-handoff";
import ClaimLaunch from "@/components/pitch/ClaimLaunch";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import PledgeSheet from "@/components/pitch/PledgeSheet";
import { pitchTakesPayment } from "@/lib/pitch-seller";
import { PitchRoomIntro } from "@/components/pitch/StudioCampaigns";
import { HoverProjectVideo } from "@/components/pitch/HoverProjectVideo";
import { projectPreviewVideo } from "@/lib/project-preview-video";

type Side = "artists" | "brands";

interface ArtistPitch {
  id: string;
  slug: string;
  rhozeland_seller?: boolean | null;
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

function offerFromPitch(pitch: PitchRow): PitchOffer {
  return {
    category: null,
    categoryLabel: null,
    deadline: pitch.deadline.slice(0, 10),
    rewards: pitch.rewards.map((reward) => ({ key: reward.name, label: reward.name })),
    note: pitch.summary,
    tokenizeLater: pitch.tokenize_interest,
    files: [],
  };
}

async function loadArtistPitches(): Promise<ArtistPitch[]> {
  // Flip due pitches before the room draws progress.
  await closeDuePitches().catch(() => undefined);
  const pitches = await listLivePitches();
  const raised = await listProgress(pitches.map((pitch) => pitch.id));
  return pitches.map((pitch) => ({
    id: pitch.id,
    slug: pitch.slug,
    rhozeland_seller: pitch.rhozeland_seller,
    title: pitch.title,
    cover: pitch.cover,
    creator: pitch.creator_name,
    creatorId: pitch.is_demo ? null : pitch.creator_id,
    goalCad: pitch.goal_cad,
    raisedCad: raised.get(pitch.id)?.total_pledged ?? 0,
    tokenized: pitch.tokenize_interest,
    offer: offerFromPitch(pitch),
    openTo: openToFor(null, { hasGoal: pitch.goal_cad > 0 }),
  }));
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

function CardBackButton({ pitch, onBack }: { pitch: ArtistPitch; onBack: () => void }) {
  const open = pitchTakesPayment(pitch);
  if (open) return <Button type="button" className="w-full rounded-full" onClick={onBack}>Back this</Button>;
  return (
    <div className="rz-soon-actions flex flex-col gap-2">
      {/* Ink on off-white keeps the closed state readable. */}
      <p className="inline-flex h-12 items-center justify-center rounded-full border border-[#231F20]/20 bg-[#F4F6F7] text-sm font-medium text-[#231F20]">Backing opens soon</p>
      <Link to={`/pitch/${pitch.id}`} className="inline-flex h-11 items-center justify-center text-sm font-medium text-[#231F20] underline underline-offset-4">View project</Link>
    </div>
  );
}

/** Cozal's card uses the composed Holy Water portrait. Other cards keep faces in the 16:9 crop. */
function cardArt(pitch: ArtistPitch): { src: string | null; position: string } {
  if (/cozal/i.test(pitch.title)) {
    // The composed portrait sits a little high, so the short featured crop keeps the head.
    return { src: "/rz/cozal-holy-water-cozal.jpg", position: "object-cover object-[50%_32%]" };
  }
  if (/fus/i.test(pitch.title)) {
    // FUS heads sit near the top of the still. A slight upward crop keeps the caps in frame.
    return { src: pitch.cover || "/projects/fus/fus-card.jpg", position: "object-cover object-[center_22%]" };
  }
  if (/rhozeland/i.test(pitch.title)) {
    // Community-night faces sit in the middle of the still.
    return { src: pitch.cover, position: "object-cover object-[50%_42%]" };
  }
  return { src: pitch.cover, position: "object-cover object-center" };
}

const ArtistCard = ({ pitch, canManage, featured }: { pitch: ArtistPitch; canManage: boolean; featured?: boolean }) => {
  const [pledgeOpen, setPledgeOpen] = useState(false);
  const [rev, setRev] = useState(0);
  const [previewActive, setPreviewActive] = useState(false);
  const preview = projectPreviewVideo(pitch.id);
  const raised = useMemo(() => shownRaised(pitch.id, pitch.raisedCad), [pitch.id, pitch.raisedCad, rev]);
  const art = cardArt(pitch);
  const pct = pitch.goalCad > 0 ? progressPercent(raised, pitch.goalCad) : 0;
  const deadline = formatDeadline(pitch.offer.deadline);
  const tiers = pitch.offer.rewards.slice(0, 2);
  const line = publicHouseLine((pitch.offer.note || "").replace(/\s+/g, " ").trim());

  return (
    <li className={`flex min-w-0 flex-col${featured ? " rz-featured-project" : ""}`}>
      {/* One light card: photo on top, the facts underneath, actions inside. */}
      <SinkTilt className="h-full rounded-[24px]">
      <article onMouseEnter={() => setPreviewActive(true)} onMouseLeave={() => setPreviewActive(false)} onFocusCapture={() => setPreviewActive(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPreviewActive(false); }} className={`rz-project-card flex h-full flex-col overflow-hidden rounded-[24px] border border-[#231F20]/12 bg-white${featured ? " rz-featured-card" : ""}`}>
        <Link to={`/pitch/${pitch.id}`} aria-label={`Open pitch: ${displayTitle(pitch.title)}`} className={featured ? "rz-featured-media block" : "block"}>
          {/* Same crop on phone and desktop so faces stay in the frame. */}
          {/* Coming soon thumbs stay 16:9 so a short strip cannot cut the tops of faces. */}
          <div className={`relative overflow-hidden bg-muted ${featured ? "rz-featured-frame aspect-[16/10]" : "rz-soon-frame aspect-video"}`}>
            {art.src ? (
              <img src={art.src} alt="" className={`h-full w-full ${art.position}`} />
            ) : (
              <div className="rhoze-cover-wash h-full w-full" />
            )}
            {preview && <HoverProjectVideo src={preview} active={previewActive} className={`h-full w-full ${art.position}`} />}
          </div>
        </Link>
        <div className={`flex flex-1 flex-col px-4 pb-4 pt-3 text-foreground sm:px-5 sm:pb-5 sm:pt-4${featured ? " rz-featured-copy" : " rz-soon-copy"}`}>
          <h2 className="font-display text-2xl font-medium leading-tight">{displayTitle(pitch.title)}</h2>
          {/* Phone keeps the short line. Desktop coming soon hides it so the actions stay in view. */}
          {line && <p className={`mt-2 text-sm text-[#231F20]/75 ${featured ? "line-clamp-2" : "rz-soon-line line-clamp-2"}`}>{line}</p>}
          {pitch.goalCad > 0 && (
            <div className={featured ? "mt-3" : "mt-3 sm:mt-2"}>
              {/* Whole dollars drop the cents. Goal keeps the amount from reading as a ticket price. */}
              <p className="text-sm font-medium text-[#231F20]/70">Goal</p>
              <p className={`mt-1 font-display tabular-nums leading-none ${featured ? "text-3xl" : "text-3xl sm:text-2xl"}`}>{formatCadShort(pitch.goalCad)}</p>
              {pitchTakesPayment(pitch) && (
                <div
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/15"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pct)}
                  aria-label={`${formatCadShort(raised)} pledged of ${formatCadShort(pitch.goalCad)}`}
                >
                  <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          )}
          {deadline && <p className={`text-sm text-[#231F20]/75 ${featured ? "mt-3" : "mt-3 sm:mt-2"}`}>Deadline {deadline}</p>}
          {tiers.length > 0 && (
            <div className={`mt-3 hidden flex-wrap gap-1.5 sm:flex${featured ? "" : " rz-soon-chips"}`}>
              {tiers.map((tier) => (
                <span key={tier.key} className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground">{tier.label}</span>
              ))}
            </div>
          )}
          <div className={`mt-auto ${featured ? "pt-3" : "pt-4 sm:pt-3"}`}>
            <CardBackButton pitch={pitch} onBack={() => setPledgeOpen(true)} />
          </div>
          {/* Manage stays off the public card unless this signed-in person can edit the pitch. */}
          {canManage && (
            <div className="mt-3">
              <ManagePitchLink pitchId={pitch.id} />
            </div>
          )}
        </div>
      </article>
      </SinkTilt>
      <PledgeSheet
        open={pledgeOpen}
        onOpenChange={setPledgeOpen}
        projectId={pitch.id}
        title={pitch.title}
        offer={pitch.offer}
        onRecorded={() => setRev((value) => value + 1)}
      />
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

function ProjectGroups({ pitches, canManage }: { pitches: ArtistPitch[]; canManage?: Set<string> }) {
  const open = pitches.filter((pitch) => pitchTakesPayment(pitch));
  const soon = pitches.filter((pitch) => !pitchTakesPayment(pitch));
  return (
    <>
      {open.length > 0 && (
        // Open projects sit as a wide featured row so desktop is not one lone card.
        <ul className="rz-featured-list mt-5">
          {open.map((pitch) => <ArtistCard key={pitch.id} pitch={pitch} canManage={canManage?.has(pitch.id) ?? false} featured />)}
        </ul>
      )}
      {soon.length > 0 && (
        // Coming soon sits under the featured card, with the closed state and project link on each card.
        <section className="mt-6 sm:mt-5">
          <h2 className="font-display text-2xl">Coming soon</h2>
          <ul className="rz-room-grid mt-3">
            {soon.map((pitch) => <ArtistCard key={pitch.id} pitch={pitch} canManage={canManage?.has(pitch.id) ?? false} />)}
          </ul>
        </section>
      )}
    </>
  );
}

/** Guests never receive a manage set, even if a stale query is still in memory. */
function manageIdsFor(userId: string | undefined, ids: Set<string> | undefined) {
  return userId ? ids : undefined;
}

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

  const { user } = useAuth();
  const manageable = useManageablePitches();
  const manageIds = manageIdsFor(user?.id, manageable.data);
  const visibleArtists = (artists.data ?? []).filter(matches).filter((pitch) => !isBlockedPublicCopy(`${pitch.title} ${pitch.creator ?? ""}`));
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
    <BackerShell wide>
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

      {side === "artists" && visibleArtists.length > 0 && (
        <ProjectGroups pitches={visibleArtists} canManage={manageIds} />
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
