/**
 * One pitch, two doors. Fans and brands share the film and the goal.
 */
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthGate } from "@/components/AuthGateDialog";
import { followPitch, isFollowing } from "@/lib/pitch-db";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { BrandDoor, FanDoor, openMediaKit } from "@/components/pitch/DealDoors";
import { formatCadShort } from "@/lib/backer-format";
import { dealContentFor, dealFaqFor, doorFromQuery, PUBLIC_DEAL_DOORS, type DealContent, type DealDoor } from "@/lib/deal-room";
import { fileContent } from "@/lib/dealroom-file";
import { IncomeBlock } from "@/components/pitch/IncomeBlock";
import { listMilestones, listPitchMedia, listProgress, listPublicBackers, type PitchRow } from "@/lib/pitch-db";
import { backerCountLabel, type PublicBacker } from "@/lib/pitch-backers";
import { BackstageCut } from "@/components/pitch/BackstageCut";
import { daysLeftLabel, progressPercent } from "@/lib/pitch-status";
import type { PitchMediaItem } from "@/lib/pitch-demos";
import { BACKING_OPENS_SOON, pitchTakesPayment } from "@/lib/pitch-seller";
import { MISSED_GOAL_REFUND } from "@/lib/legal-copy";

export function DealRoom({
  pitch, raised, canManage, onBack, contentOverride, mediaOverride, backstageOpen = false,
}: {
  pitch: PitchRow;
  raised: number;
  canManage: boolean;
  onBack: (minCad?: number) => void;
  contentOverride?: ReturnType<typeof dealContentFor>;
  mediaOverride?: PitchMediaItem[];
  backstageOpen?: boolean;
}) {
  const [params, setParams] = useSearchParams();
  const door = doorFromQuery(params.get("for"));
  const media = useQuery({ queryKey: ["pitch-media", pitch.id], queryFn: () => listPitchMedia(pitch.id), enabled: mediaOverride == null });
  // Live paid-pledge totals. Token volume is never shown on this page.
  const progress = useQuery({
    queryKey: ["pitch-progress", pitch.id],
    queryFn: async () => (await listProgress([pitch.id])).get(pitch.id) ?? null,
  });
  const backerCount = progress.data?.backer_count ?? 0;
  const liveRaised = progress.data?.total_pledged ?? raised;
  // Names load only after a paid count exists. Zero backers is the empty state, even if the names function is not applied yet.
  const namesNeeded = progress.isSuccess && backerCount > 0;
  const supporters = useQuery({
    queryKey: ["pitch-public-backers", pitch.id],
    queryFn: () => listPublicBackers(pitch.id),
    enabled: namesNeeded,
    retry: false,
  });
  // Imported drafts keep their roadmap on the pitch page. House pitches keep their own published copy.
  const importedMiles = useQuery({
    queryKey: ["pitch-imported-milestones", pitch.id],
    queryFn: () => listMilestones(pitch.id),
    enabled: pitch.imported_from === "rhozeland",
  });
  const clips = orderedClips(mediaOverride, media.data);
  const hero = clips.find((item) => item.hero) ?? clips[0];
  const gallery = clips.filter((item) => item.id !== hero?.id);
  const picked = roomCopy(pitch, contentOverride);
  const [open, setOpen] = useState<PitchMediaItem | null>(null);
  // Only a pitch Rhozeland sells can open checkout. Other pitches stay readable.
  const salesOpen = pitchTakesPayment(pitch);
  // Live pitches keep their published FAQ. Drafts get the neutral closed-backing FAQ.
  const backingOpen = pitch.status !== "draft";
  const back = (minCad?: number) => { if (salesOpen) onBack(minCad); };

  return (
    <DealRoomBody
      pitch={pitch}
      door={door}
      hero={hero}
      gallery={gallery}
      content={picked.content}
      raised={liveRaised}
      backerCount={backerCount}
      canManage={canManage}
      salesOpen={salesOpen}
      backingOpen={backingOpen}
      importedMiles={importedMiles.data ?? []}
      confirmed={params.get("pledged") === "1"}
      supporters={supporters.data ?? []}
      supportersLoading={progress.isPending || (namesNeeded && supporters.isPending)}
      supportersFailed={namesNeeded && supporters.isError}
      backstageOpen={backstageOpen}
      open={open}
      onOpen={setOpen}
      onBack={back}
      onDoor={(next) => setParams((prev) => nextDoorParams(prev, next), { replace: true })}
    />
  );
}

/** The pitch page itself. DealRoom only loads the live numbers. */
function DealRoomBody({
  pitch, door, hero, gallery, content, raised, backerCount, canManage, salesOpen, backingOpen, importedMiles, confirmed,
  supporters, supportersLoading, supportersFailed, backstageOpen, open, onOpen, onBack, onDoor,
}: {
  pitch: PitchRow;
  door: DealDoor;
  hero?: PitchMediaItem;
  gallery: PitchMediaItem[];
  content: DealContent;
  raised: number;
  backerCount: number;
  canManage: boolean;
  salesOpen: boolean;
  backingOpen: boolean;
  importedMiles: { title: string; phase: string; deliverable?: string | null }[];
  confirmed: boolean;
  supporters: PublicBacker[];
  supportersLoading: boolean;
  supportersFailed: boolean;
  backstageOpen: boolean;
  open: PitchMediaItem | null;
  onOpen: (item: PitchMediaItem | null) => void;
  onBack: (minCad?: number) => void;
  onDoor: (next: DealDoor) => void;
}) {
  return (
    <article className="mx-auto mt-20 w-full max-w-[1280px] px-5 pb-20 text-[#231F20] min-[901px]:mt-24 sm:px-6 sm:pb-12">
      {/* Phone gutters match the nav. Without this, lower headings sit on the screen edge. */}
      <PaidNote show={confirmed} />
      <DealHero pitch={pitch} hero={hero} tagline={content.tagline} onBack={onBack} salesOpen={salesOpen} brands={door === "brands"} raised={raised} backerCount={backerCount} />
      {/* Cozal already shows the goal beside Back this. Other pitches keep the separate goal card. */}
      {!isCozalPortrait(hero) && <GoalBar pitch={pitch} raised={raised} backerCount={backerCount} canManage={canManage} />}
      {isCozalPortrait(hero) && canManage && <ManagePitchLink pitchId={pitch.id} className="mt-6 inline-flex h-12 items-center text-sm underline-offset-4 hover:underline" />}
      {salesOpen && <BackingNote />}
      {/* Empty supporters repeat the goal summary. Show the list after the first paid pledge. */}
      {backerCount > 0 && <SupportersList count={backerCount} people={supporters} loading={supportersLoading} failed={supportersFailed} />}
      {door === "fans" && <IncomeBlock pitchId={pitch.id} slug={pitch.slug} compact />}
      <DoorTabs door={door} onChoose={onDoor} />
      <DoorBody door={door} content={content} gallery={gallery} pitch={pitch} onOpen={onOpen} onBack={onBack} salesOpen={salesOpen} />
      <ImportedMilestones items={importedMiles} />
      <CozalBackstage pitch={pitch} door={door} salesOpen={salesOpen} unlocked={backstageOpen} onBack={onBack} />
      {/* Live pitches keep the published FAQ. Drafts get the neutral closed-backing FAQ. */}
      <FaqList faq={backingOpen ? content.faq : dealFaqFor(false)} />
      <Light item={open} onClose={() => onOpen(null)} />
    </article>
  );
}

function CozalBackstage({ pitch, door, salesOpen, unlocked, onBack }: { pitch: PitchRow; door: DealDoor; salesOpen: boolean; unlocked: boolean; onBack: (minCad?: number) => void }) {
  if (!backstageReady(pitch.slug, door, salesOpen)) return null;
  return <BackstageCut unlocked={unlocked} onBack={() => onBack(100)} />;
}

function backstageReady(slug: string, door: DealDoor, salesOpen: boolean) {
  return slug === "cozal-live-run" && door === "fans" && salesOpen;
}

function orderedClips(override: PitchMediaItem[] | undefined, data: PitchMediaItem[] | undefined): PitchMediaItem[] {
  const source = override ?? data ?? [];
  return source.slice().sort((a, b) => a.sort - b.sort);
}

function roomCopy(pitch: PitchRow, override: DealContent | undefined): { content: DealContent } {
  if (override) return { content: override };
  const loaded = fileContent({ slug: pitch.slug });
  if (!loaded) return { content: dealContentFor(pitch) };
  // Fan rewards on the page follow the pitch row, which is the same list Back this uses.
  return { content: withPitchRewards(loaded.public, pitch) };
}

function withPitchRewards(content: DealContent, pitch: PitchRow): DealContent {
  if (pitch.rewards.length === 0) return content;
  return {
    ...content,
    fans: {
      ...content.fans,
      rewards: pitch.rewards.map((reward) => ({
        name: reward.name,
        min_cad: reward.min_cad,
        description: reward.description,
      })),
    },
  };
}

function nextDoorParams(prev: URLSearchParams, next: DealDoor): URLSearchParams {
  const out = new URLSearchParams(prev);
  if (next === "fans") out.delete("for");
  else out.set("for", next);
  return out;
}

function PaidNote({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <p className="mb-6 rounded-[24px] bg-white px-5 py-4 text-sm font-light shadow-sm ring-1 ring-[#231F20]/10" role="status">
      Payment sent. This pledge counts after Square or the USDC transfer is confirmed. A card payment also sends a receipt by email.{" "}
      <a className="underline underline-offset-4" href="/pitch/pledges">See your backed projects</a>
    </p>
  );
}

function DealHero({ pitch, hero, tagline, onBack, salesOpen, brands, raised, backerCount }: { pitch: PitchRow; hero?: PitchMediaItem; tagline: string; onBack: (minCad?: number) => void; salesOpen: boolean; brands: boolean; raised: number; backerCount: number }) {
  // Cozal's Holy Water hero uses a split layout so the title stays off his face.
  if (isCozalPortrait(hero)) return <CozalHero pitch={pitch} hero={hero} tagline={tagline} onBack={onBack} salesOpen={salesOpen} brands={brands} raised={raised} backerCount={backerCount} />;
  // Imported drafts keep the original long description. That copy sits under the film, not on it.
  if (importedDraftHero(pitch)) return <DraftHero pitch={pitch} hero={hero} tagline={tagline} />;
  return (
    <header className="overflow-hidden rounded-[36px] bg-[#231F20] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.4)]">
      {/* On a phone, 16:9 plus a tall min-height made this box wider than the screen and cropped Cozal. */}
      <div className="relative aspect-[4/5] min-h-[22rem] w-full max-w-full overflow-hidden bg-[#231F20] sm:aspect-[16/9] sm:min-h-[32rem]">
        <HeroStill hero={hero} />
        {/* Plain CSS scrim. A Tailwind via-stop can drop out of the built stylesheet. */}
        <div className="rz-hero-copy-scrim" />
        <HeroCopy pitch={pitch} tagline={tagline} light className="absolute inset-x-0 bottom-0 p-8 sm:p-14" />
      </div>
    </header>
  );
}

/** Account-move drafts keep the creator's full description, which is too long to sit on the film. */
function importedDraftHero(pitch: PitchRow): boolean {
  return pitch.imported_from === "rhozeland" && pitch.status === "draft";
}

function DraftHero({ pitch, hero, tagline }: { pitch: PitchRow; hero?: PitchMediaItem; tagline: string }) {
  return (
    <header className="overflow-hidden rounded-[24px] border border-[#231F20]/10 bg-white">
      {/* The film fills this box. Cover leaves no bars, and the clip stays inside the rounded frame. */}
      <div className="relative aspect-[4/5] min-h-[22rem] w-full max-w-full overflow-hidden bg-[#231F20] sm:aspect-[16/9] sm:min-h-[32rem]">
        <HeroStill hero={hero} />
        <div className="rz-hero-title-scrim" />
        <HeroCopy pitch={pitch} tagline="" light className="absolute inset-x-0 bottom-0 p-8 sm:p-14" />
      </div>
      {/* Same solid panel as the Cozal phone hero, so the long description stays readable in both themes. */}
      {tagline && <p className="bg-white px-5 py-6 text-base font-light leading-relaxed text-[#231F20] sm:px-10 sm:py-8 sm:text-lg">{tagline}</p>}
    </header>
  );
}

function isCozalPortrait(hero: PitchMediaItem | undefined): hero is PitchMediaItem {
  if (!hero) return false;
  return hero.id === "cozal-hero" || hero.poster === "/projects/cozal/run/portrait-04.jpg" || hero.url === "/projects/cozal/run/portrait-04.jpg";
}

function CozalHero({ pitch, hero, tagline, onBack, salesOpen, brands, raised, backerCount }: { pitch: PitchRow; hero: PitchMediaItem; tagline: string; onBack: (minCad?: number) => void; salesOpen: boolean; brands: boolean; raised: number; backerCount: number }) {
  // A brand lands on packages. A fan lands on Back this.
  const action = brands ? "See brand packages" : salesOpen ? "Back this" : BACKING_OPENS_SOON;
  const run = () => {
    if (brands) document.getElementById("brand-packages")?.scrollIntoView({ behavior: "smooth", block: "start" });
    else onBack();
  };
  return (
    <header className="overflow-hidden rounded-[24px] border border-[#231F20]/10 bg-white">
      {/* Phone: keep Cozal's head and upper body in the crop. */}
      <div className="relative h-[38vh] min-h-[14rem] w-full overflow-hidden bg-[#111] sm:hidden">
        <CozalLead hero={hero} />
      </div>
      {/* Desktop: the film fills the right panel. Cozal stays in view. */}
      <div className="relative hidden min-h-[32rem] w-full overflow-hidden bg-white sm:grid sm:grid-cols-[1.05fr_0.95fr]">
        <div className="flex flex-col justify-end p-10">
          <HeroCopy pitch={pitch} tagline={tagline} light={false} className="" />
          <FundingSummary pitch={pitch} raised={raised} backerCount={backerCount} />
          {/* One primary action sits with the goal. Yellow is the one accent on this view. */}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" data-liquid-glass="off" className="inline-flex h-12 w-fit items-center rounded-full bg-[#FAE704] px-6 text-base font-medium text-[#231F20]" onClick={run}>{action}</button>
            <FollowPitchButton pitchId={pitch.id} />
          </div>
        </div>
        <div className="relative min-h-[32rem] bg-[#111]">
          <CozalLead hero={hero} />
        </div>
      </div>
      <div className="bg-white px-5 py-6 sm:hidden">
        <HeroCopy pitch={pitch} tagline={tagline} light={false} className="" />
        <FundingSummary pitch={pitch} raised={raised} backerCount={backerCount} />
        {/* Phone visitors should see the goal and Back this together. */}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" data-liquid-glass="off" className="inline-flex h-12 items-center rounded-full bg-[#FAE704] px-6 text-base font-medium text-[#231F20]" onClick={run}>{action}</button>
          <FollowPitchButton pitchId={pitch.id} />
        </div>
      </div>
    </header>
  );
}

function CozalLead({ hero }: { hero: PitchMediaItem }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [paused, setPaused] = useState(false);
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduce(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (reduce || paused) node.pause();
    else void node.play().catch(() => undefined);
  }, [reduce, paused]);
  const poster = hero.poster || hero.url;
  return (
    <>
      {/* Composed portrait sits near the middle. Keep the head in the tall hero crop. */}
      {reduce ? (
        <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_36%] sm:object-[50%_34%]" />
      ) : (
        <video ref={video} src={hero.url} poster={poster} muted loop playsInline className="absolute inset-0 h-full w-full object-cover object-[50%_36%] sm:object-[50%_34%]" />
      )}
      {!reduce && (
        <button type="button" className="absolute bottom-4 right-4 z-10 inline-flex h-11 items-center rounded-full border border-[#231F20]/20 bg-[#F4F6F7] px-4 text-sm font-medium text-[#231F20]" onClick={() => setPaused((value) => !value)}>
          {paused ? "Play" : "Pause"}
        </button>
      )}
    </>
  );
}

function FundingSummary({ pitch, raised, backerCount }: { pitch: PitchRow; raised: number; backerCount: number }) {
  const pct = progressPercent(raised, pitch.goal_cad);
  return (
    <div className="mt-6">
      <p className="text-sm font-medium text-[#231F20]/70">Goal · CAD</p>
      <p className="mt-1 font-display text-4xl tabular-nums tracking-tight">{pitch.goal_cad > 0 ? formatCadShort(pitch.goal_cad) : "Goal not set"}</p>
      <p className="mt-2 text-sm leading-5 text-[#231F20]/70">{formatCadShort(raised)} pledged · {backerCountLabel(backerCount)} · {daysLeftLabel(pitch.deadline)}</p>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-[#231F20]/10"><div className="h-full rounded-full bg-[#231F20]" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function HeroCopy({ pitch, tagline, light, className }: { pitch: PitchRow; tagline: string; light: boolean; className: string }) {
  const kicker = light ? "text-white" : "text-[#231F20]/70";
  const title = light ? "text-white" : "text-[#231F20]";
  const body = light ? "text-white" : "text-[#231F20]/80";
  // Light copy sits on the ink scrim, so the mark has to be the light flat file.
  const mark = light ? "/rz/rhozeland-mark-mono-light.png" : "/rz/rhozeland-mark-mono.png";
  return (
    <div className={className}>
      <p className={`flex items-center gap-2 text-sm font-medium leading-5 ${kicker}`}>
        <img src={mark} alt="" className="h-5 w-5 object-contain" />
        Rhozeland
      </p>
      <h1 className={`mt-4 max-w-xl font-display text-[40px] font-medium leading-[42px] tracking-[-0.02em] sm:text-[64px] sm:leading-[66px] ${title}`}>{pitchTitle(pitch.title)}</h1>
      {tagline && <p className={`mt-5 max-w-md text-base leading-6 sm:text-lg sm:leading-7 ${body}`}>{tagline}</p>}
    </div>
  );
}

/** Keep Live Run on one line so the title does not split on a phone. */
function pitchTitle(title: string) {
  if (!title.includes("Live Run")) return title;
  const [lead] = title.split("Live Run");
  return <>{lead}<span className="whitespace-nowrap">Live Run</span></>;
}

function stillPoster(hero: PitchMediaItem): string {
  if (hero.kind !== "video") return "";
  return hero.poster ?? "";
}

function HeroStill({ hero }: { hero?: PitchMediaItem }) {
  // The still is the bright frame. The film stays in the gallery so the first paint is not a dark frame.
  if (!hero) return null;
  const poster = stillPoster(hero);
  // Fill the hero box completely so the dark header does not show as a strip under the picture.
  const crop = `absolute inset-0 h-full w-full object-cover ${heroFocus(hero)}`;
  // A film plays behind the copy. The poster is only the first frame, and cover leaves no bars.
  if (hero.kind === "video") return <video src={hero.url} poster={poster || undefined} autoPlay muted loop playsInline className={crop} />;
  if (poster) return <img src={poster} alt="" className={crop} />;
  return <img src={hero.url} alt="" className={crop} />;
}

function heroFocus(hero: PitchMediaItem): string {
  // Holy Water is a wide close-up. Keep Cozal's face in the upper half of the crop.
  // Composed Holy Water portrait. Keep the head in the middle of the crop.
  if (hero.id === "cozal-hero" || hero.poster === "/projects/cozal/run/portrait-04.jpg") return "object-[50%_36%]";
  return "object-center";
}

function GoalBar({ pitch, raised, backerCount, canManage }: { pitch: PitchRow; raised: number; backerCount: number; canManage: boolean }) {
  const pct = progressPercent(raised, pitch.goal_cad);
  return (
    <div className="mt-8 flex flex-wrap items-end justify-between gap-8 rounded-[28px] bg-white px-8 py-8 shadow-[0_18px_40px_-28px_rgba(35,31,32,0.28)]">
      <div className="min-w-[12rem] flex-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/70">Goal</p>
        <p className="mt-2 font-display text-5xl tabular-nums tracking-tight">{pitch.goal_cad > 0 ? formatCadShort(pitch.goal_cad) : "Goal not set"}</p>
        {/* Live CAD raised and the real backer count. Whole dollars drop the cents. */}
        <p className="mt-2 text-sm text-[#231F20]/70">{formatCadShort(raised)} pledged · {backerCountLabel(backerCount)} · {daysLeftLabel(pitch.deadline)}</p>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-[#231F20]/10"><div className="h-full rounded-full bg-[#231F20]" style={{ width: `${pct}%` }} /></div>
      </div>
      <FollowPitchButton pitchId={pitch.id} />
      {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-12 items-center text-sm underline-offset-4 hover:underline" />}
    </div>
  );
}

function BackingNote() {
  return (
    // A first-time visitor should know what backing is before they pick a reward.
    <p className="mt-6 max-w-2xl text-base font-light leading-relaxed text-[#231F20]/75">
      Backing means you pay Rhozeland in Canadian dollars to help this artist make the work. You pick a reward, sign in, then pay by card through Square or with USDC on Solana. {MISSED_GOAL_REFUND}
    </p>
  );
}

function SupportersList({ count, people, loading, failed }: { count: number; people: PublicBacker[]; loading: boolean; failed: boolean }) {
  return (
    <section className="mt-8 scroll-mt-44 rounded-[28px] bg-white/75 px-6 py-6 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl sm:px-8">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/70">Supporters</p>
      <p className="mt-2 font-display text-3xl tracking-tight">{backerCountLabel(count)}</p>
      <SupporterBody count={count} people={people} loading={loading} failed={failed} />
    </section>
  );
}

function SupporterBody({ count, people, loading, failed }: { count: number; people: PublicBacker[]; loading: boolean; failed: boolean }) {
  if (loading) return <p className="mt-3 text-sm font-light text-[#231F20]/60">Loading supporters.</p>;
  if (failed) return <p className="mt-3 text-sm font-light leading-relaxed text-[#231F20]/70">Supporter names could not load. The count above still comes from paid pledges.</p>;
  if (count === 0) return <p className="mt-3 text-sm font-light leading-relaxed text-[#231F20]/70">No one has backed this yet. Paid pledges will show here.</p>;
  if (people.length === 0) return <p className="mt-3 text-sm font-light leading-relaxed text-[#231F20]/70">Paid pledges are counted above. Names show when a backer has a public profile.</p>;
  return (
    <ul className="mt-5 grid gap-3 sm:grid-cols-2">
      {people.map((person, index) => <SupporterRow key={`${person.display_name}-${person.backed_at}-${index}`} person={person} />)}
    </ul>
  );
}

function SupporterRow({ person }: { person: PublicBacker }) {
  return (
    <li className="flex items-center gap-3 rounded-[18px] bg-[#F4F6F7] px-3 py-3">
      <SupporterFace person={person} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{person.display_name}</span>
        <span className="block truncate text-xs font-light text-[#231F20]/55">{person.reward_tier || "Backed this pitch"}</span>
      </span>
    </li>
  );
}

function SupporterFace({ person }: { person: PublicBacker }) {
  if (person.avatar_url) return <img src={person.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" />;
  return <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-sm font-medium text-[#231F20]/60">{person.display_name.slice(0, 1)}</span>;
}

function DoorTabs({ door, onChoose }: { door: DealDoor; onChoose: (next: DealDoor) => void }) {
  return (
    <div className="mt-8 flex justify-center">
      {/* Two columns: Fans and Brands. The switch stays in the page so it cannot cover the reward cards. */}
      <div role="tablist" aria-label="Who is this for" className="grid w-full max-w-md grid-cols-2 rounded-full bg-white/95 p-1 shadow-sm ring-1 ring-white backdrop-blur-xl">
        {PUBLIC_DEAL_DOORS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={door === item.id} onClick={() => onChoose(item.id)} className={`h-11 rounded-full text-sm transition ${door === item.id ? "bg-[#231F20] text-white" : "text-[#231F20]/60"}`}>{item.label}</button>
        ))}
      </div>
    </div>
  );
}

function DoorBody({ door, content, gallery, pitch, onOpen, onBack, salesOpen }: { door: DealDoor; content: DealContent; gallery: PitchMediaItem[]; pitch: PitchRow; onOpen: (item: PitchMediaItem) => void; onBack: (minCad?: number) => void; salesOpen: boolean }) {
  if (door === "brands") return <BrandDoor content={content} pitch={pitch} onKit={() => openMediaKit(pitch, content)} />;
  return <FanDoor content={content} gallery={gallery} onOpen={onOpen} onBack={onBack} salesOpen={salesOpen} />;
}

function ImportedMilestones({ items }: { items: { title: string; phase: string; deliverable?: string | null }[] }) {
  if (items.length === 0) return null;
  return (
    <section className="mt-16">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/70">Milestones</p>
      <ul className="mt-6 space-y-4">{items.map((item) => <li key={`${item.phase}-${item.title}`}><p className="font-medium">{item.title}</p>{item.deliverable && <p className="mt-1 max-w-xl text-sm font-light leading-relaxed text-[#231F20]/70">{item.deliverable}</p>}</li>)}</ul>
    </section>
  );
}

function FaqList({ faq }: { faq: { q: string; a: string }[] }) {
  if (faq.length === 0) return null;
  return (
    <section className="mt-16">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/70">Questions</p>
      <ul className="mt-6 space-y-6">{faq.map((item) => <li key={item.q}><p className="font-medium">{item.q}</p><p className="mt-2 max-w-xl text-sm font-light leading-relaxed text-[#231F20]/70">{item.a}</p></li>)}</ul>
    </section>
  );
}

/** Guests can read the pitch. Follow asks them to sign in. */
function FollowPitchButton({ pitchId }: { pitchId: string }) {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const queryClient = useQueryClient();
  const following = useQuery({ queryKey: ["pitch-follow", pitchId, user?.id], queryFn: () => isFollowing(pitchId), enabled: !!user });
  const follow = useMutation({
    mutationFn: () => followPitch(user!.id, pitchId),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["pitch-follow", pitchId, user?.id] }); },
  });
  const onFollow = () => {
    if (!requireAuth("Sign in to follow.")) return;
    follow.mutate();
  };
  return (
    <button type="button" data-liquid-glass="off" className="inline-flex h-12 items-center rounded-full border border-[#231F20]/20 px-5 text-sm font-medium" onClick={onFollow}>
      {following.data ? "Following" : "Follow"}
    </button>
  );
}

function Light({ item, onClose }: { item: PitchMediaItem | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {item && (
        <motion.button type="button" className="fixed inset-0 z-50 grid place-items-center bg-[#231F20]/80 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          {/* The preview box hugs the picture, so a tall clip does not sit inside black side bars. */}
          {item.kind === "video" ? <video src={item.url} poster={item.poster} controls autoPlay className="max-h-[82vh] max-w-[min(100%,64rem)] object-contain" onClick={(event) => event.stopPropagation()} /> : <img src={item.url} alt={item.caption} className="max-h-[82vh] max-w-[min(100%,64rem)] object-contain" />}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
