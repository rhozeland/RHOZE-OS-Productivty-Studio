/**
 * One pitch, two doors. Fans and brands share the film and the goal.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { BrandDoor, FanDoor, openMediaKit } from "@/components/pitch/DealDoors";
import { formatCad } from "@/lib/backer-format";
import { dealContentFor, doorFromQuery, PUBLIC_DEAL_DOORS, type DealContent, type DealDoor } from "@/lib/deal-room";
import { fileContent } from "@/lib/dealroom-file";
import { IncomeBlock } from "@/components/pitch/IncomeBlock";
import { listPitchMedia, listProgress, listPublicBackers, type PitchRow } from "@/lib/pitch-db";
import { backerCountLabel, type PublicBacker } from "@/lib/pitch-backers";
import { BackstageCut } from "@/components/pitch/BackstageCut";
import { daysLeftLabel, progressPercent } from "@/lib/pitch-status";
import type { PitchMediaItem } from "@/lib/pitch-demos";
import { BACKING_OPENS_SOON, pitchTakesPayment } from "@/lib/pitch-seller";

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
  const clips = orderedClips(mediaOverride, media.data);
  const hero = clips.find((item) => item.hero) ?? clips[0];
  const gallery = clips.filter((item) => item.id !== hero?.id);
  const picked = roomCopy(pitch, contentOverride);
  const [open, setOpen] = useState<PitchMediaItem | null>(null);
  // Only a pitch Rhozeland sells can open checkout. Other pitches stay readable.
  const salesOpen = pitchTakesPayment(pitch);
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
  pitch, door, hero, gallery, content, raised, backerCount, canManage, salesOpen, confirmed,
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
    <article className="mx-auto max-w-5xl pb-36 text-[#231F20]">
      {/* Extra bottom space keeps the last Back this button clear of the phone dock. */}
      <PaidNote show={confirmed} />
      <DealHero pitch={pitch} hero={hero} tagline={content.tagline} onBack={onBack} salesOpen={salesOpen} brands={door === "brands"} />
      <GoalBar pitch={pitch} raised={raised} backerCount={backerCount} canManage={canManage} onBack={onBack} salesOpen={salesOpen} />
      <BackingNote />
      <SupportersList count={backerCount} people={supporters} loading={supportersLoading} failed={supportersFailed} />
      {door === "fans" && <IncomeBlock pitchId={pitch.id} slug={pitch.slug} compact />}
      <DoorTabs door={door} onChoose={onDoor} />
      <DoorBody door={door} content={content} gallery={gallery} pitch={pitch} onOpen={onOpen} onBack={onBack} salesOpen={salesOpen} />
      <CozalBackstage pitch={pitch} door={door} salesOpen={salesOpen} unlocked={backstageOpen} onBack={onBack} />
      <FaqList faq={content.faq} />
      <Light item={open} onClose={() => onOpen(null)} />
    </article>
  );
}

function CozalBackstage({ pitch, door, salesOpen, unlocked, onBack }: { pitch: PitchRow; door: DealDoor; salesOpen: boolean; unlocked: boolean; onBack: (minCad?: number) => void }) {
  if (pitch.slug !== "cozal-live-run" || door !== "fans" || !salesOpen) return null;
  return <BackstageCut unlocked={unlocked} onBack={() => onBack(100)} />;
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

function DealHero({ pitch, hero, tagline, onBack, salesOpen, brands }: { pitch: PitchRow; hero?: PitchMediaItem; tagline: string; onBack: (minCad?: number) => void; salesOpen: boolean; brands: boolean }) {
  // Cozal's portrait already leaves a blue field on the left. Keep the title there, off the shirt.
  if (isCozalPortrait(hero)) return <CozalHero pitch={pitch} hero={hero} tagline={tagline} onBack={onBack} salesOpen={salesOpen} brands={brands} />;
  return (
    <header className="overflow-hidden rounded-[36px] bg-[#231F20] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.4)]">
      {/* On a phone, 16:9 plus a tall min-height made this box wider than the screen and cropped Cozal. */}
      <div className="relative aspect-[4/5] min-h-[22rem] w-full max-w-full overflow-hidden bg-[#231F20] sm:aspect-[16/9] sm:min-h-[32rem]">
        <HeroStill hero={hero} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
        <HeroCopy pitch={pitch} tagline={tagline} light className="absolute inset-x-0 bottom-0 p-8 sm:p-14" />
      </div>
    </header>
  );
}

function isCozalPortrait(hero: PitchMediaItem | undefined): hero is PitchMediaItem {
  if (!hero) return false;
  return hero.id === "cozal-hero" || hero.poster === "/projects/cozal/run/portrait-04.jpg" || hero.url === "/projects/cozal/run/portrait-04.jpg";
}

function CozalHero({ pitch, hero, tagline, onBack, salesOpen, brands }: { pitch: PitchRow; hero: PitchMediaItem; tagline: string; onBack: (minCad?: number) => void; salesOpen: boolean; brands: boolean }) {
  const src = hero.poster || hero.url;
  // A brand lands on packages. A fan lands on Back this.
  const action = brands ? "See brand packages" : salesOpen ? "Back this" : BACKING_OPENS_SOON;
  const run = () => {
    if (brands) document.getElementById("brand-packages")?.scrollIntoView({ behavior: "smooth", block: "start" });
    else onBack();
  };
  return (
    <header className="overflow-hidden rounded-[28px] bg-white shadow-[0_24px_60px_-32px_rgba(35,31,32,0.28)] ring-1 ring-[#231F20]/8">
      {/* Phone: a short crop keeps the head in frame and leaves room for Back this above the dock. */}
      <div className="relative h-[34vh] min-h-[14rem] w-full overflow-hidden bg-[#F4F6F7] sm:hidden">
        <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover object-top" />
      </div>
      {/* Desktop: ink type on white, with the portrait kept whole on the right. */}
      <div className="relative hidden min-h-[32rem] w-full overflow-hidden bg-white sm:grid sm:grid-cols-[1.05fr_0.95fr] sm:aspect-[16/9]">
        <div className="flex flex-col justify-end p-14">
          <HeroCopy pitch={pitch} tagline={tagline} light={false} className="" />
          {/* Desktop visitors should be able to back from the first screen. */}
          <button type="button" className="mt-8 inline-flex h-12 w-fit items-center rounded-full bg-[#231F20] px-6 text-sm font-medium text-white" onClick={run}>{action}</button>
        </div>
        <div className="relative min-h-[32rem] bg-[#F4F6F7]">
          <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain object-bottom" />
        </div>
      </div>
      <div className="bg-white px-6 py-7 sm:hidden">
        <HeroCopy pitch={pitch} tagline={tagline} light={false} className="" />
        {/* Phone visitors should see Back this without hunting below the fold. */}
        <button type="button" className="mt-5 inline-flex h-12 items-center rounded-full bg-[#231F20] px-6 text-sm font-medium text-white" onClick={run}>{action}</button>
      </div>
    </header>
  );
}

function HeroCopy({ pitch, tagline, light, className }: { pitch: PitchRow; tagline: string; light: boolean; className: string }) {
  const kicker = light ? "text-white/70" : "text-[#231F20]/45";
  const title = light ? "text-white" : "text-[#231F20]";
  const body = light ? "text-white/85" : "text-[#231F20]/70";
  return (
    <div className={className}>
      <p className={`text-[11px] font-medium uppercase tracking-[0.22em] ${kicker}`}>Rhozeland</p>
      <h1 className={`mt-4 max-w-xl font-display text-5xl font-medium leading-[0.92] tracking-[-0.035em] sm:text-7xl ${title}`}>{pitch.title}</h1>
      {tagline && <p className={`mt-5 max-w-md text-base font-light leading-relaxed sm:text-lg ${body}`}>{tagline}</p>}
    </div>
  );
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
  if (poster) return <img src={poster} alt="" className={crop} />;
  if (hero.kind === "video") return <video src={hero.url} poster={hero.poster} muted loop playsInline className={crop} />;
  return <img src={hero.url} alt="" className={crop} />;
}

function heroFocus(hero: PitchMediaItem): string {
  if (hero.id === "cozal-hero" || hero.poster === "/projects/cozal/run/portrait-04.jpg") return "object-top";
  return "object-center";
}

function GoalBar({ pitch, raised, backerCount, canManage, onBack, salesOpen }: { pitch: PitchRow; raised: number; backerCount: number; canManage: boolean; onBack: (minCad?: number) => void; salesOpen: boolean }) {
  const pct = progressPercent(raised, pitch.goal_cad);
  return (
    <div className="mt-8 flex flex-wrap items-end justify-between gap-8 rounded-[28px] bg-white/75 px-8 py-8 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl">
      <div className="min-w-[12rem] flex-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Goal</p>
        <p className="mt-2 font-display text-5xl tabular-nums tracking-tight">{formatCad(pitch.goal_cad)}</p>
        {/* Live CAD raised and the real backer count. Cozal has no coin, so no $0 token stats. */}
        <p className="mt-2 text-sm font-light text-[#231F20]/60">{formatCad(raised)} pledged · {backerCountLabel(backerCount)} · {daysLeftLabel(pitch.deadline)}</p>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-[#231F20]/10"><div className="h-full rounded-full bg-[#231F20]" style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="flex gap-3">
        <Button type="button" className="h-12 rounded-full px-6" onClick={() => onBack()} disabled={!salesOpen}>{salesOpen ? "Back this" : BACKING_OPENS_SOON}</Button>
        {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-12 items-center text-sm underline-offset-4 hover:underline" />}
      </div>
    </div>
  );
}

function BackingNote() {
  return (
    // A first-time visitor should know what backing is before they pick a reward.
    <p className="mt-6 max-w-2xl text-base font-light leading-relaxed text-[#231F20]/75">
      Backing means you pay Rhozeland in Canadian dollars to help this artist make the work. You pick a reward, sign in, then pay by card through Square or with USDC on Solana. If the goal is missed, you are refunded.
    </p>
  );
}

function SupportersList({ count, people, loading, failed }: { count: number; people: PublicBacker[]; loading: boolean; failed: boolean }) {
  return (
    <section className="mt-8 scroll-mt-44 rounded-[28px] bg-white/75 px-6 py-6 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl sm:px-8">
      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Supporters</p>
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

function FaqList({ faq }: { faq: { q: string; a: string }[] }) {
  if (faq.length === 0) return null;
  return (
    <section className="mt-16">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">Questions</p>
      <ul className="mt-6 space-y-6">{faq.map((item) => <li key={item.q}><p className="font-medium">{item.q}</p><p className="mt-2 max-w-xl text-sm font-light leading-relaxed text-[#231F20]/70">{item.a}</p></li>)}</ul>
    </section>
  );
}

function Light({ item, onClose }: { item: PitchMediaItem | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {item && (
        <motion.button type="button" className="fixed inset-0 z-50 grid place-items-center bg-[#231F20]/80 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          {item.kind === "video" ? <video src={item.url} poster={item.poster} controls autoPlay className="max-h-[82vh] w-full max-w-5xl object-contain" onClick={(event) => event.stopPropagation()} /> : <img src={item.url} alt={item.caption} className="max-h-[82vh] w-full max-w-5xl object-contain" />}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
