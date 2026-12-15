/**
 * The public pitch. Proof, the ask, safety, and what a backer gets.
 * A section with nothing real in it is not drawn.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { Button } from "@/components/ui/button";
import { formatCad } from "@/lib/backer-format";
import { downloadMediaKit } from "@/lib/pitch-media-kit";
import {
  houseCast,
  type PitchMediaItem,
  type TrackWork,
} from "@/lib/pitch-demos";
import {
  listMilestones,
  listPackages,
  listPitchMedia,
  listUpdates,
  loadPitchTrust,
  type PitchRow,
} from "@/lib/pitch-db";
import { daysLeftLabel } from "@/lib/pitch-status";
import { DEFAULT_RAISE, parseRaiseConfig } from "@/lib/raise-config";
import { supabase } from "@/integrations/supabase/client";
import { InvestOffer } from "@/components/pitch/InvestOffer";

const MAIL = "collab@rhozeland.com";

export function PitchStory({
  pitch, raised, canManage, onBack, panel = false,
}: {
  pitch: PitchRow;
  raised: number;
  canManage: boolean;
  onBack: () => void;
  panel?: boolean;
}) {
  const media = useQuery({ queryKey: ["pitch-media", pitch.id], queryFn: () => listPitchMedia(pitch.id) });
  const trust = useQuery({ queryKey: ["pitch-trust", pitch.id], queryFn: () => loadPitchTrust(pitch.id) });
  const milestones = useQuery({ queryKey: ["pitch-story-miles", pitch.id], queryFn: () => listMilestones(pitch.id) });
  const updates = useQuery({ queryKey: ["pitch-story-updates", pitch.id], queryFn: () => listUpdates(pitch.id) });
  const packages = useQuery({ queryKey: ["sponsor-packages", pitch.id], queryFn: () => listPackages(pitch.id) });
  const config = useQuery({
    queryKey: ["raise-config", pitch.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("pitches").select("raise_config").eq("id", pitch.id).maybeSingle();
      if (error) return DEFAULT_RAISE;
      return parseRaiseConfig((data as { raise_config?: unknown } | null)?.raise_config);
    },
  });
  const clips = (media.data ?? []).slice().sort((a, b) => a.sort - b.sort);
  const hero = clips.find((item) => item.hero) ?? clips.find((item) => item.kind === "image");
  const gallery = clips.filter((item) => item.id !== hero?.id);
  const track = (trust.data?.track ?? []).filter((work) => work.views != null || work.impressions != null || work.detail);
  const press = trust.data?.press ?? [];
  const phases = milestones.data ?? [];
  const funded = phases.filter((item) => item.amount_cad != null && item.amount_cad > 0);
  const cast = houseCast(pitch.id);
  const kits = packages.data ?? [];
  const notes = updates.data ?? [];
  const terms = config.data ?? DEFAULT_RAISE;
  const [open, setOpen] = useState<PitchMediaItem | null>(null);
  const [give, setGive] = useState<"fan" | "brand" | "investor">("fan");

  return (
    <article className={`text-[#231F20] ${panel ? "" : "mx-auto max-w-5xl pb-28"}`}>
      <header className="overflow-hidden rounded-[36px] bg-[#F4F6F7] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.35)]">
        <div className={`relative bg-[#F4F6F7] ${hero?.fit === "contain" ? (panel ? "aspect-[4/5]" : "aspect-[4/3]") : panel ? "aspect-[16/10]" : "aspect-[16/9] min-h-[32rem]"}`}>
          {hero && <HeroFrame item={hero} />}
          {hero?.fit !== "contain" && !hero?.stack && <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />}
          {hero?.fit !== "contain" && !hero?.stack && (
            <div className="absolute inset-x-0 bottom-0 p-8 sm:p-14">
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/70">Rhozeland</p>
              <h1 className="mt-4 max-w-3xl font-display text-5xl font-medium leading-[0.92] tracking-[-0.035em] text-white sm:text-7xl">{pitch.title}</h1>
              {pitch.summary && <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-white/80 sm:text-lg">{pitch.summary}</p>}
            </div>
          )}
        </div>
        {(hero?.fit === "contain" || hero?.stack) && (
          <div className="px-8 pb-10 pt-2 sm:px-14 sm:pb-14">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#231F20]/45">Rhozeland</p>
            <h1 className="mt-4 max-w-3xl font-display text-5xl font-medium leading-[0.92] tracking-[-0.035em] text-[#231F20] sm:text-7xl">{pitch.title}</h1>
            {pitch.summary && <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-[#231F20]/70 sm:text-lg">{pitch.summary}</p>}
          </div>
        )}
      </header>

      <div className="mt-10 flex flex-wrap items-end justify-between gap-8 rounded-[28px] bg-white/70 px-8 py-8 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl sm:px-10">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Goal</p>
          <p className="mt-2 font-display text-4xl tabular-nums tracking-tight sm:text-5xl">{formatCad(pitch.goal_cad)}</p>
          <p className="mt-2 text-sm font-light text-[#231F20]/60">{formatCad(raised)} pledged · {daysLeftLabel(pitch.deadline)}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" className="h-12 rounded-full px-6" onClick={onBack}>Back this</Button>
          {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-12 items-center text-sm text-[#231F20]/60 underline-offset-4 hover:underline" />}
        </div>
      </div>

      {pitch.story && (
        <Section kicker="What it is">
          <p className="max-w-xl text-base font-light leading-relaxed sm:text-lg">{pitch.story}</p>
        </Section>
      )}

      {gallery.length > 0 && (
        <Section kicker="Footage">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {gallery.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => setOpen(item)} className="grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-[22px] bg-[#F4F6F7] text-left transition duration-500 hover:scale-[1.015]">
                  <img
                    src={item.kind === "video" ? item.poster || item.url : item.url}
                    alt={item.caption}
                    className={`h-full w-full ${item.fit === "cover" ? "object-cover" : "object-contain p-3"}`}
                  />
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(track.length > 0 || press.length > 0) && (
        <Section kicker="Proof">
          {track.length > 0 && (
            <ul className="grid gap-8 sm:grid-cols-2">
              {track.map((work) => <Proof key={work.title} work={work} />)}
            </ul>
          )}
          {press.length > 0 && (
            <ul className="mt-8 space-y-3 text-sm font-light">
              {press.map((item) => (
                <li key={item.title}>
                  <span className="font-medium">{item.title}</span>
                  {item.outlet ? <span className="text-[#231F20]/60"> · {item.outlet}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <Section kicker="The ask">
        <p className="font-display text-4xl tabular-nums tracking-tight">{formatCad(pitch.goal_cad)}</p>
        <p className="mt-2 text-sm font-light text-[#231F20]/60">Deadline {daysLeftLabel(pitch.deadline)}</p>
        {funded.length > 0 && (
          <ul className="mt-8 space-y-4">
            {funded.map((item) => (
              <li key={item.id} className="flex items-baseline justify-between gap-6 border-t border-[#231F20]/10 pt-4 text-sm">
                <span>
                  <span className="font-medium">{item.phase}</span>
                  <span className="mt-1 block font-light text-[#231F20]/65">{item.title}</span>
                </span>
                <span className="shrink-0 tabular-nums">{formatCad(item.amount_cad ?? 0)}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section kicker="Safety">
        <p className="max-w-xl text-base font-light leading-relaxed">Funds are released milestone by milestone, with receipts and updates. If the goal is not met, you are fully refunded. Nobody keeps the money.</p>
        {phases.length > 0 && (
          <ul className="mt-8 space-y-3">
            {phases.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 text-sm">
                <span className="font-medium">{item.phase}</span>
                <span className="text-[#231F20]/50">{item.status.split("_").join(" ")}</span>
              </li>
            ))}
          </ul>
        )}
        {notes.length > 0 && (
          <ul className="mt-8 space-y-5">
            {notes.map((note) => (
              <li key={note.id} className="text-sm font-light leading-relaxed">
                <p>{note.body}</p>
                <p className="mt-1 text-xs text-[#231F20]/45">{new Date(note.created_at).toLocaleDateString("en-CA")}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-8 text-sm font-light leading-relaxed">
          Michael Lé, Rhozeland Manifesto Design Inc. <a className="underline underline-offset-4" href="mailto:support@rhozeland.com">support@rhozeland.com</a>
        </p>
      </Section>

      {cast.length > 0 && (
        <Section kicker="Team">
          <ul className="grid gap-6 sm:grid-cols-2">
            {cast.map((person) => (
              <li key={person.name}>
                <p className="font-medium">{person.name}</p>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/45">{person.role}</p>
                <p className="mt-2 text-sm font-light text-[#231F20]/70">{person.bio}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section kicker="What you get">
        <div className="flex gap-2 rounded-full bg-[#F4F6F7] p-1">
          {(["fan", "brand", "investor"] as const).map((key) => (
            <button key={key} type="button" onClick={() => setGive(key)} className={`h-10 flex-1 rounded-full text-sm capitalize transition ${give === key ? "bg-[#231F20] text-white" : "text-[#231F20]/60"}`}>
              {key}
            </button>
          ))}
        </div>
        {give === "fan" && pitch.rewards.length > 0 && (
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {pitch.rewards.map((reward) => (
              <li key={reward.name} className="rounded-[22px] bg-[#F4F6F7] p-5">
                <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/45">{formatCad(reward.min_cad)}</p>
                <p className="mt-2 font-display text-2xl">{reward.name}</p>
                {reward.description && <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/70">{reward.description}</p>}
              </li>
            ))}
          </ul>
        )}
        {give === "brand" && (
          <div className="mt-8 space-y-6">
            {kits.map((item) => (
              <div key={item.id}>
                <p className="font-medium">{item.name} · {formatCad(item.amount_cad)}</p>
                <ul className="mt-2 space-y-1 text-sm font-light text-[#231F20]/70">
                  {item.deliverables.map((line) => <li key={line}>{line}</li>)}
                </ul>
              </div>
            ))}
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="outline" className="rounded-full" onClick={() => downloadMediaKit(pitch, track, kits)}>Download media kit</Button>
              <a className="inline-flex h-10 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Book a call: ${pitch.title}`)}`}>Book a call</a>
            </div>
          </div>
        )}
        {give === "investor" && (
          <InvestOffer pitch={pitch} track={track} terms={terms} />
        )}
      </Section>

      <Section kicker="Before you back">
        <p className="max-w-xl whitespace-pre-wrap text-sm font-light leading-relaxed">{terms.agreementBody}</p>
        <p className="mt-4 text-xs font-light text-[#231F20]/45">Standard terms, version {terms.agreementVersion}. A lawyer should review them. This note does not change the promise above.</p>
      </Section>

      <AnimatePresence>
        {open && (
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-[#231F20]/80 p-6"
            onClick={() => setOpen(null)}
          >
            {open.kind === "video" ? (
              <video src={open.url} poster={open.poster} controls autoPlay className="max-h-[82vh] w-full max-w-5xl rounded-2xl bg-black object-contain" onClick={(event) => event.stopPropagation()} />
            ) : (
              <img src={open.url} alt={open.caption} className="max-h-[82vh] w-full max-w-5xl rounded-2xl object-contain" onClick={(event) => event.stopPropagation()} />
            )}
          </motion.button>
        )}
      </AnimatePresence>
    </article>
  );
}

function HeroFrame({ item }: { item: PitchMediaItem }) {
  const fit = item.fit === "contain" ? "object-contain p-8 sm:p-14" : "object-cover";
  if (item.kind === "video") {
    return <video src={item.url} poster={item.poster} autoPlay muted loop playsInline className={`absolute inset-0 h-full w-full ${fit}`} />;
  }
  return <img src={item.url} alt="" className={`absolute inset-0 h-full w-full ${fit}`} />;
}

function Section({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (
    <section className="mt-12 rounded-[32px] bg-white/70 px-8 py-10 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl sm:px-12 sm:py-14">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">{kicker}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Proof({ work }: { work: TrackWork }) {
  const count = work.views ?? work.impressions;
  return (
    <li>
      {count != null && <p className="font-display text-4xl tabular-nums tracking-tight">{count.toLocaleString("en-CA")}</p>}
      <p className="mt-2 font-medium">{work.title}</p>
      <p className="mt-1 text-xs text-[#231F20]/50">{[work.source, work.as_of].filter(Boolean).join(" · ")}{work.views != null ? " views" : work.impressions != null ? " impressions" : ""}</p>
      {work.detail && <p className="mt-2 text-sm font-light text-[#231F20]/70">{work.detail}</p>}
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        {work.url && <a className="underline underline-offset-4" href={work.url} target="_blank" rel="noreferrer">Watch</a>}
        {work.case_study && <a className="underline underline-offset-4" href={work.case_study} target="_blank" rel="noreferrer">Produced with Rhozeland</a>}
      </div>
    </li>
  );
}
