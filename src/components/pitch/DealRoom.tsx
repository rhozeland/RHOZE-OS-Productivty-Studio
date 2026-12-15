/**
 * One pitch, three doors. Fans, brands, and investors share the film and the goal.
 */
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { BrandDoor, FanDoor, InvestorDoor, openMediaKit } from "@/components/pitch/DealDoors";
import { formatCad } from "@/lib/backer-format";
import { dealContentFor, doorFromQuery, type DealContent, type DealDoor } from "@/lib/deal-room";
import { fileContent } from "@/lib/dealroom-file";
import { listPitchMedia, type PitchRow } from "@/lib/pitch-db";
import { daysLeftLabel, progressPercent } from "@/lib/pitch-status";
import type { PitchMediaItem } from "@/lib/pitch-demos";

const DOORS: { id: DealDoor; label: string }[] = [
  { id: "fans", label: "Fans" },
  { id: "brands", label: "Brands" },
  { id: "investors", label: "Investors" },
];

export function DealRoom({
  pitch, raised, canManage, onBack, contentOverride, mediaOverride,
}: {
  pitch: PitchRow;
  raised: number;
  canManage: boolean;
  onBack: () => void;
  contentOverride?: ReturnType<typeof dealContentFor>;
  mediaOverride?: PitchMediaItem[];
}) {
  const [params, setParams] = useSearchParams();
  const door = doorFromQuery(params.get("for"));
  const media = useQuery({ queryKey: ["pitch-media", pitch.id], queryFn: () => listPitchMedia(pitch.id), enabled: !mediaOverride });
  const clips = (mediaOverride ?? media.data ?? []).slice().sort((a, b) => a.sort - b.sort);
  const hero = clips.find((item) => item.hero) ?? clips[0];
  const gallery = clips.filter((item) => item.id !== hero?.id);
  const loaded = fileContent(pitch.slug);
  const content: DealContent = contentOverride ?? loaded?.public ?? dealContentFor(pitch);
  const gated = contentOverride ? undefined : loaded?.gated;
  const [open, setOpen] = useState<PitchMediaItem | null>(null);
  const confirmed = params.get("pledged") === "1";
  const pct = progressPercent(raised, pitch.goal_cad);

  const choose = (next: DealDoor) => {
    setParams((prev) => {
      const out = new URLSearchParams(prev);
      if (next === "fans") out.delete("for");
      else out.set("for", next);
      return out;
    }, { replace: true });
  };

  return (
    <article className="mx-auto max-w-5xl pb-28 text-[#231F20]">
      {confirmed && (
        <p className="mb-6 rounded-[24px] bg-white px-5 py-4 text-sm font-light shadow-sm ring-1 ring-[#231F20]/10" role="status">
          Payment sent to Square. This pledge counts after Square confirms it. You will get a receipt by email when that happens.
        </p>
      )}
      <header className="overflow-hidden rounded-[36px] bg-[#231F20] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.4)]">
        <div className="relative aspect-[16/9] min-h-[22rem] bg-[#231F20] sm:min-h-[32rem]">
          {hero?.kind === "video" && hero.poster ? (
            // The still is the bright frame. The film stays in the gallery so the first paint is not a dark frame.
            <img src={hero.poster} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : hero?.kind === "video" ? (
            <video src={hero.url} poster={hero.poster} muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />
          ) : hero ? (
            <img src={hero.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-8 sm:p-14">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/70">Rhozeland</p>
            <h1 className="mt-4 max-w-3xl font-display text-5xl font-medium leading-[0.92] tracking-[-0.035em] text-white sm:text-7xl">{pitch.title}</h1>
            {content.tagline && <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-white/80 sm:text-lg">{content.tagline}</p>}
          </div>
        </div>
      </header>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-8 rounded-[28px] bg-white/75 px-8 py-8 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl">
        <div className="min-w-[12rem] flex-1">
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Goal</p>
          <p className="mt-2 font-display text-5xl tabular-nums tracking-tight">{formatCad(pitch.goal_cad)}</p>
          <p className="mt-2 text-sm font-light text-[#231F20]/60">{formatCad(raised)} pledged · {daysLeftLabel(pitch.deadline)}</p>
          <div className="mt-4 h-1 overflow-hidden rounded-full bg-[#231F20]/10">
            <div className="h-full rounded-full bg-[#231F20]" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="flex gap-3">
          <Button type="button" className="h-12 rounded-full px-6" onClick={onBack}>Back this</Button>
          {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-12 items-center text-sm underline-offset-4 hover:underline" />}
        </div>
      </div>

      <div className="sticky top-14 z-20 mt-8 flex justify-center">
        <div role="tablist" aria-label="Who is this for" className="grid w-full max-w-md grid-cols-3 rounded-full bg-white/80 p-1 shadow-sm ring-1 ring-white backdrop-blur-xl">
          {DOORS.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={door === item.id} onClick={() => choose(item.id)} className={`h-11 rounded-full text-sm transition ${door === item.id ? "bg-[#231F20] text-white" : "text-[#231F20]/60"}`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-12">
        {door === "fans" && <FanDoor content={content} gallery={gallery} onOpen={setOpen} onBack={onBack} />}
        {door === "brands" && <BrandDoor content={content} pitch={pitch} onKit={() => openMediaKit(pitch, content)} />}
        {door === "investors" && <InvestorDoor content={content} pitch={pitch} gated={gated} />}
      </div>

      {content.faq.length > 0 && (
        <section className="mt-16">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">Questions</p>
          <ul className="mt-6 space-y-6">
            {content.faq.map((item) => (
              <li key={item.q}>
                <p className="font-medium">{item.q}</p>
                <p className="mt-2 max-w-xl text-sm font-light leading-relaxed text-[#231F20]/70">{item.a}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <AnimatePresence>
        {open && (
          <motion.button type="button" className="fixed inset-0 z-50 grid place-items-center bg-[#231F20]/80 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            {open.kind === "video" ? (
              <video src={open.url} poster={open.poster} controls autoPlay className="max-h-[82vh] w-full max-w-5xl object-contain" onClick={(event) => event.stopPropagation()} />
            ) : (
              <img src={open.url} alt={open.caption} className="max-h-[82vh] w-full max-w-5xl object-contain" />
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </article>
  );
}
