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
import { listPitchMedia, listProgress, type PitchRow } from "@/lib/pitch-db";
import { backerSeatLabel } from "@/lib/usdc-pledge";
import { BackstageCut } from "@/components/pitch/BackstageCut";
import { daysLeftLabel, progressPercent } from "@/lib/pitch-status";
import type { PitchMediaItem } from "@/lib/pitch-demos";

export function DealRoom({
  pitch, raised, canManage, onBack, contentOverride, mediaOverride, backstageOpen = false,
}: {
  pitch: PitchRow;
  raised: number;
  canManage: boolean;
  onBack: () => void;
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
  const clips = orderedClips(mediaOverride, media.data);
  const hero = clips.find((item) => item.hero) ?? clips[0];
  const gallery = clips.filter((item) => item.id !== hero?.id);
  const picked = roomCopy(pitch, contentOverride);
  const [open, setOpen] = useState<PitchMediaItem | null>(null);
  const confirmed = params.get("pledged") === "1";

  return (
    <article className="mx-auto max-w-5xl pb-28 text-[#231F20]">
      <PaidNote show={confirmed} />
      <DealHero pitch={pitch} hero={hero} tagline={picked.content.tagline} />
      <GoalBar pitch={pitch} raised={liveRaised} backerCount={backerCount} canManage={canManage} onBack={onBack} />
      {door === "fans" && <IncomeBlock pitchId={pitch.id} slug={pitch.slug} compact />}
      <DoorTabs door={door} onChoose={(next) => setParams((prev) => nextDoorParams(prev, next), { replace: true })} />
      <DoorBody door={door} content={picked.content} gallery={gallery} pitch={pitch} onOpen={setOpen} onBack={onBack} />
      {pitch.slug === "cozal-live-run" && door === "fans" && <BackstageCut unlocked={backstageOpen} onBack={onBack} />}
      <FaqList faq={picked.content.faq} />
      <Light item={open} onClose={() => setOpen(null)} />
    </article>
  );
}

function orderedClips(override: PitchMediaItem[] | undefined, data: PitchMediaItem[] | undefined): PitchMediaItem[] {
  const source = override ?? data ?? [];
  return source.slice().sort((a, b) => a.sort - b.sort);
}

function roomCopy(pitch: PitchRow, override: DealContent | undefined): { content: DealContent } {
  if (override) return { content: override };
  const loaded = fileContent({ slug: pitch.slug });
  if (!loaded) return { content: dealContentFor(pitch) };
  return { content: loaded.public };
}

function nextDoorParams(prev: URLSearchParams, next: DealDoor): URLSearchParams {
  const out = new URLSearchParams(prev);
  if (next === "fans") out.delete("for");
  else out.set("for", next);
  return out;
}

function PaidNote({ show }: { show: boolean }) {
  if (!show) return null;
  return <p className="mb-6 rounded-[24px] bg-white px-5 py-4 text-sm font-light shadow-sm ring-1 ring-[#231F20]/10" role="status">Payment sent to Square. This pledge counts after Square confirms it. You will get a receipt by email when that happens.</p>;
}

function DealHero({ pitch, hero, tagline }: { pitch: PitchRow; hero?: PitchMediaItem; tagline: string }) {
  return (
    <header className="overflow-hidden rounded-[36px] bg-[#231F20] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.4)]">
      <div className="relative aspect-[16/9] min-h-[22rem] bg-[#231F20] sm:min-h-[32rem]">
        <HeroStill hero={hero} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-8 sm:p-14">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/70">Rhozeland</p>
          <h1 className="mt-4 max-w-3xl font-display text-5xl font-medium leading-[0.92] tracking-[-0.035em] text-white sm:text-7xl">{pitch.title}</h1>
          {tagline && <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-white/80 sm:text-lg">{tagline}</p>}
        </div>
      </div>
    </header>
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
  if (poster) return <img src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" />;
  if (hero.kind === "video") return <video src={hero.url} poster={hero.poster} muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />;
  return <img src={hero.url} alt="" className="absolute inset-0 h-full w-full object-cover" />;
}

function GoalBar({ pitch, raised, backerCount, canManage, onBack }: { pitch: PitchRow; raised: number; backerCount: number; canManage: boolean; onBack: () => void }) {
  const pct = progressPercent(raised, pitch.goal_cad);
  return (
    <div className="mt-8 flex flex-wrap items-end justify-between gap-8 rounded-[28px] bg-white/75 px-8 py-8 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl">
      <div className="min-w-[12rem] flex-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Goal</p>
        <p className="mt-2 font-display text-5xl tabular-nums tracking-tight">{formatCad(pitch.goal_cad)}</p>
        {/* Live CAD raised and Backer #N. Cozal has no coin, so no $0 token stats. */}
        <p className="mt-2 text-sm font-light text-[#231F20]/60">{formatCad(raised)} pledged · {backerSeatLabel(backerCount)} · {daysLeftLabel(pitch.deadline)}</p>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-[#231F20]/10"><div className="h-full rounded-full bg-[#231F20]" style={{ width: `${pct}%` }} /></div>
      </div>
      <div className="flex gap-3">
        <Button type="button" className="h-12 rounded-full px-6" onClick={onBack}>Back this</Button>
        {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-12 items-center text-sm underline-offset-4 hover:underline" />}
      </div>
    </div>
  );
}

function DoorTabs({ door, onChoose }: { door: DealDoor; onChoose: (next: DealDoor) => void }) {
  return (
    <div className="sticky top-14 z-20 mt-8 flex justify-center">
      {/* Two columns: Fans and Brands. Investor links already fell back to Fans. */}
      <div role="tablist" aria-label="Who is this for" className="grid w-full max-w-md grid-cols-2 rounded-full bg-white/80 p-1 shadow-sm ring-1 ring-white backdrop-blur-xl">
        {PUBLIC_DEAL_DOORS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={door === item.id} onClick={() => onChoose(item.id)} className={`h-11 rounded-full text-sm transition ${door === item.id ? "bg-[#231F20] text-white" : "text-[#231F20]/60"}`}>{item.label}</button>
        ))}
      </div>
    </div>
  );
}

function DoorBody({ door, content, gallery, pitch, onOpen, onBack }: { door: DealDoor; content: DealContent; gallery: PitchMediaItem[]; pitch: PitchRow; onOpen: (item: PitchMediaItem) => void; onBack: () => void }) {
  if (door === "brands") return <BrandDoor content={content} pitch={pitch} onKit={() => openMediaKit(pitch, content)} />;
  return <FanDoor content={content} gallery={gallery} onOpen={onOpen} onBack={onBack} />;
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
