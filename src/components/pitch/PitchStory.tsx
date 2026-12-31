/**
 * The public pitch. Proof, the ask, safety, and what a backer gets.
 * A section with nothing real in it is not drawn.
 * The pieces sit in their own functions so one screen does not carry every branch.
 */
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ManagePitchLink } from "@/components/pitch/ManagePitchLink";
import { Button } from "@/components/ui/button";
import { formatCad } from "@/lib/backer-format";
import { downloadMediaKit } from "@/lib/pitch-media-kit";
import { houseCast, mediaFocus, type PitchMediaItem, type TrackWork } from "@/lib/pitch-demos";
import { listMilestones, listPackages, listPitchMedia, listUpdates, loadPitchTrust, type PitchRow, type SponsorPackage } from "@/lib/pitch-db";
import { daysLeftLabel } from "@/lib/pitch-status";
import { BACKING_OPENS_SOON, pitchTakesPayment } from "@/lib/pitch-seller";
import { DEFAULT_RAISE, parseRaiseConfig, type RaiseConfig } from "@/lib/raise-config";
import { supabase } from "@/integrations/supabase/client";
import { IncomeBlock } from "@/components/pitch/IncomeBlock";
import { MISSED_GOAL_REFUND } from "@/lib/legal-copy";
import { CoverFill } from "@/components/media/CoverFill";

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
  const config = useQuery({ queryKey: ["raise-config", pitch.id], queryFn: () => loadRaise(pitch.id) });
  const clips = sortedClips(media.data);
  const hero = pickHero(clips);
  const [open, setOpen] = useState<PitchMediaItem | null>(null);
  const [give, setGive] = useState<"fan" | "brand">("fan");
  const terms = config.data ?? DEFAULT_RAISE;

  return (
    <article className={storyFrame(panel)}>
      <StoryHero pitch={pitch} hero={hero} panel={!!panel} />
      <StoryGoal pitch={pitch} raised={raised} canManage={canManage} onBack={onBack} />
      <IncomeBlock pitchId={pitch.id} slug={pitch.slug} compact />
      <StoryCopy story={pitch.story} />
      <StoryGallery items={otherClips(clips, hero)} onOpen={setOpen} />
      <StoryProof track={proofTrack(trust.data)} press={trust.data?.press ?? []} />
      <StoryAsk pitch={pitch} funded={fundedOf(milestones.data)} />
      <StorySafety phases={milestones.data ?? []} notes={updates.data ?? []} />
      <StoryTeam cast={houseCast(pitch.id)} />
      <StoryOffer give={give} setGive={setGive} pitch={pitch} kits={packages.data ?? []} track={proofTrack(trust.data)} />
      <StoryTerms terms={terms} />
      <StoryLight item={open} onClose={() => setOpen(null)} />
    </article>
  );
}

async function loadRaise(pitchId: string): Promise<RaiseConfig> {
  const { data, error } = await supabase.from("pitches").select("raise_config").eq("id", pitchId).maybeSingle();
  if (error) return DEFAULT_RAISE;
  return parseRaiseConfig((data as { raise_config?: unknown } | null)?.raise_config);
}

function storyFrame(panel: boolean): string {
  if (panel) return "text-[#231F20]";
  return "mx-auto max-w-5xl pb-28 text-[#231F20]";
}

function sortedClips(items: PitchMediaItem[] | undefined): PitchMediaItem[] {
  return (items ?? []).slice().sort((a, b) => a.sort - b.sort);
}

function pickHero(clips: PitchMediaItem[]): PitchMediaItem | undefined {
  return clips.find((item) => item.hero) ?? clips.find((item) => item.kind === "image");
}

function otherClips(clips: PitchMediaItem[], hero: PitchMediaItem | undefined): PitchMediaItem[] {
  return clips.filter((item) => item.id !== hero?.id);
}

function showProof(work: TrackWork): boolean {
  if (work.views != null) return true;
  if (work.impressions != null) return true;
  return !!work.detail;
}

function proofTrack(trust: { track?: TrackWork[]; press?: { title: string; outlet?: string }[] } | undefined): TrackWork[] {
  const rows = trust?.track ?? [];
  return rows.filter(showProof);
}

function fundedOf(phases: { id: string; phase: string; title: string; amount_cad: number | null; status: string }[] | undefined) {
  return (phases ?? []).filter((item) => item.amount_cad != null && item.amount_cad > 0);
}

function frameClass(panel: boolean): string {
  if (panel) return "aspect-[16/10]";
  return "aspect-[16/9] min-h-[32rem]";
}

function showOverlay(hero: PitchMediaItem | undefined): boolean {
  if (!hero) return false;
  return !hero.stack;
}

function StoryHero({ pitch, hero, panel }: { pitch: PitchRow; hero?: PitchMediaItem; panel: boolean }) {
  const overlay = showOverlay(hero);
  const stacked = Boolean(hero?.stack);
  return (
    <header className="overflow-hidden rounded-[36px] bg-[#F4F6F7] shadow-[0_30px_80px_-36px_rgba(35,31,32,0.35)]">
      <div className={`relative bg-[#F4F6F7] ${frameClass(panel)}`}>
        {hero && <HeroFrame item={hero} />}
        {/* Same ink scrim as the deal hero, so white summary text stays readable on a bright frame. */}
        {overlay && <div className="absolute inset-x-0 bottom-0 h-[82%] bg-gradient-to-t from-[#231F20] via-[#231F20]/88 to-transparent" />}
        {overlay && <TitleBlock pitch={pitch} light />}
      </div>
      {stacked && <TitleBlock pitch={pitch} light={false} />}
    </header>
  );
}

function TitleBlock({ pitch, light }: { pitch: PitchRow; light: boolean }) {
  const wrap = light ? "absolute inset-x-0 bottom-0 p-8 text-white sm:p-14" : "px-8 pb-10 pt-2 text-[#231F20] sm:px-14 sm:pb-14";
  const ink = light ? "text-white" : "text-[#231F20]/45";
  const body = light ? "text-white" : "text-[#231F20]/70";
  return (
    <div className={wrap}>
      <p className={`text-[11px] font-medium uppercase tracking-[0.22em] ${ink}`}>Rhozeland</p>
      <h1 className="mt-4 max-w-3xl font-display text-5xl font-medium leading-[0.92] tracking-[-0.035em] sm:text-7xl">{pitch.title}</h1>
      {pitch.summary && <p className={`mt-5 max-w-xl text-base font-light leading-relaxed sm:text-lg ${body}`}>{pitch.summary}</p>}
    </div>
  );
}

function StoryGoal({ pitch, raised, canManage, onBack }: { pitch: PitchRow; raised: number; canManage: boolean; onBack: () => void }) {
  return (
    <div className="mt-10 flex flex-wrap items-end justify-between gap-8 rounded-[28px] bg-white/70 px-8 py-8 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl sm:px-10">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#231F20]/45">Goal</p>
        <p className="mt-2 font-display text-4xl tabular-nums tracking-tight sm:text-5xl">{formatCad(pitch.goal_cad)}</p>
        <p className="mt-2 text-sm font-light text-[#231F20]/60">{formatCad(raised)} pledged · {daysLeftLabel(pitch.deadline)}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="button" className="h-12 rounded-full px-6" onClick={onBack} disabled={!pitchTakesPayment(pitch)}>
          {pitchTakesPayment(pitch) ? "Back this" : BACKING_OPENS_SOON}
        </Button>
        {canManage && <ManagePitchLink pitchId={pitch.id} className="inline-flex h-12 items-center text-sm text-[#231F20]/60 underline-offset-4 hover:underline" />}
      </div>
    </div>
  );
}

function StoryCopy({ story }: { story: string | null }) {
  if (!story) return null;
  return <Section kicker="What it is"><p className="max-w-xl text-base font-light leading-relaxed sm:text-lg">{story}</p></Section>;
}

function stillOf(item: PitchMediaItem): string {
  if (item.kind !== "video") return item.url;
  return item.poster || item.url;
}

function StoryGallery({ items, onOpen }: { items: PitchMediaItem[]; onOpen: (item: PitchMediaItem) => void }) {
  if (items.length === 0) return null;
  return (
    <Section kicker="Footage">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item)} className="relative block aspect-[3/4] w-full overflow-hidden rounded-[22px] text-left transition duration-500 hover:scale-[1.015]">
              <CoverFill src={stillOf(item)} alt={item.caption} position={mediaFocus(item.id)} frameClass="absolute inset-0" />
            </button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function StoryProof({ track, press }: { track: TrackWork[]; press: { title: string; outlet?: string }[] }) {
  if (track.length === 0 && press.length === 0) return null;
  return (
    <Section kicker="Proof">
      {track.length > 0 && <ul className="grid gap-8 sm:grid-cols-2">{track.map((work) => <Proof key={work.title} work={work} />)}</ul>}
      {press.length > 0 && (
        <ul className="mt-8 space-y-3 text-sm font-light">
          {press.map((item) => (
            <li key={item.title}><span className="font-medium">{item.title}</span>{item.outlet ? <span className="text-[#231F20]/60"> · {item.outlet}</span> : null}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function StoryAsk({ pitch, funded }: { pitch: PitchRow; funded: { id: string; phase: string; title: string; amount_cad: number | null }[] }) {
  return (
    <Section kicker="The ask">
      <p className="font-display text-4xl tabular-nums tracking-tight">{formatCad(pitch.goal_cad)}</p>
      <p className="mt-2 text-sm font-light text-[#231F20]/60">Deadline {daysLeftLabel(pitch.deadline)}</p>
      {funded.length > 0 && (
        <ul className="mt-8 space-y-4">
          {funded.map((item) => (
            <li key={item.id} className="flex items-baseline justify-between gap-6 border-t border-[#231F20]/10 pt-4 text-sm">
              <span><span className="font-medium">{item.phase}</span><span className="mt-1 block font-light text-[#231F20]/65">{item.title}</span></span>
              <span className="shrink-0 tabular-nums">{formatCad(item.amount_cad ?? 0)}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function StorySafety({ phases, notes }: { phases: { id: string; phase: string; status: string }[]; notes: { id: string; body: string; created_at: string }[] }) {
  return (
    <Section kicker="Safety">
      {/* Same refund promise as agreement v3, for card and USDC. */}
      <p className="max-w-xl text-base font-light leading-relaxed">Rhozeland is the seller. If the goal is met, Rhozeland pays the artist under its own agreement. {MISSED_GOAL_REFUND}</p>
      {phases.length > 0 && (
        <ul className="mt-8 space-y-3">
          {phases.map((item) => (
            <li key={item.id} className="flex justify-between gap-4 text-sm"><span className="font-medium">{item.phase}</span><span className="text-[#231F20]/50">{item.status.split("_").join(" ")}</span></li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ul className="mt-8 space-y-5">
          {notes.map((note) => (
            <li key={note.id} className="text-sm font-light leading-relaxed"><p>{note.body}</p><p className="mt-1 text-xs text-[#231F20]/45">{new Date(note.created_at).toLocaleDateString("en-CA")}</p></li>
          ))}
        </ul>
      )}
      <p className="mt-8 text-sm font-light leading-relaxed">Michael Lé, Rhozeland Manifesto Design Inc. <a className="underline underline-offset-4" href="mailto:support@rhozeland.com">support@rhozeland.com</a></p>
    </Section>
  );
}

function StoryTeam({ cast }: { cast: { name: string; role: string; bio: string }[] }) {
  if (cast.length === 0) return null;
  return (
    <Section kicker="Team">
      <ul className="grid gap-6 sm:grid-cols-2">
        {cast.map((person) => (
          <li key={person.name}><p className="font-medium">{person.name}</p><p className="mt-1 text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/45">{person.role}</p><p className="mt-2 text-sm font-light text-[#231F20]/70">{person.bio}</p></li>
        ))}
      </ul>
    </Section>
  );
}

function StoryOffer({
  give, setGive, pitch, kits, track,
}: {
  give: "fan" | "brand";
  setGive: (value: "fan" | "brand") => void;
  pitch: PitchRow;
  kits: SponsorPackage[];
  track: TrackWork[];
}) {
  return (
    <Section kicker="What you get">
      {/* Two columns: fan rewards and brand packages. Investor offer stays off this panel. */}
      <div className="grid grid-cols-2 gap-2 rounded-full bg-[#F4F6F7] p-1">
        {(["fan", "brand"] as const).map((key) => (
          <button key={key} type="button" onClick={() => setGive(key)} className={`h-10 rounded-full text-sm capitalize transition ${give === key ? "bg-[#231F20] text-white" : "text-[#231F20]/60"}`}>{key}</button>
        ))}
      </div>
      {give === "fan" && <FanGifts rewards={pitch.rewards} />}
      {give === "brand" && <BrandGifts pitch={pitch} kits={kits} track={track} />}
    </Section>
  );
}

function FanGifts({ rewards }: { rewards: PitchRow["rewards"] }) {
  if (rewards.length === 0) return null;
  return (
    <ul className="mt-8 grid gap-3 sm:grid-cols-2">
      {rewards.map((reward) => (
        <li key={reward.name} className="rounded-[22px] bg-[#F4F6F7] p-5 text-[#231F20]">
          {/* Flow reward names inherit the card color. The ink class remaps them in dark mode. */}
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#231F20]/45">{formatCad(reward.min_cad)}</p>
          <p className="mt-2 font-display text-2xl">{reward.name}</p>
          {reward.description && <p className="mt-2 text-sm font-light leading-relaxed text-[#231F20]/70">{reward.description}</p>}
        </li>
      ))}
    </ul>
  );
}

function BrandGifts({ pitch, kits, track }: { pitch: PitchRow; kits: SponsorPackage[]; track: TrackWork[] }) {
  return (
    <div className="mt-8 space-y-6">
      {kits.map((item) => (
        <div key={item.id}>
          <p className="font-medium">{item.name} · {formatCad(item.amount_cad)}</p>
          <ul className="mt-2 space-y-1 text-sm font-light text-[#231F20]/70">{item.deliverables.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      ))}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" className="rounded-full" onClick={() => downloadMediaKit(pitch, track, kits)}>Download media kit</Button>
        <a className="inline-flex h-10 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Book a call: ${pitch.title}`)}`}>Book a call</a>
      </div>
    </div>
  );
}

function StoryTerms({ terms }: { terms: RaiseConfig }) {
  return (
    <Section kicker="Before you back">
      <p className="max-w-xl whitespace-pre-wrap text-sm font-light leading-relaxed">{terms.agreementBody}</p>
      <p className="mt-4 text-xs font-light text-[#231F20]/45">Standard terms, version {terms.agreementVersion}. A lawyer should review them. This note does not change the promise above.</p>
    </Section>
  );
}

function StoryLight({ item, onClose }: { item: PitchMediaItem | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {item && (
        <motion.button type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-[#231F20]/80 p-6" onClick={onClose}>
          {/* The preview box hugs the picture, so a tall clip does not sit inside black side bars. */}
          {item.kind === "video" ? (
            <video src={item.url} poster={item.poster} controls autoPlay className="max-h-[82vh] max-w-[min(100%,64rem)] rounded-2xl object-contain" onClick={(event) => event.stopPropagation()} />
          ) : (
            <img src={item.url} alt={item.caption} className="max-h-[82vh] max-w-[min(100%,64rem)] rounded-2xl object-contain" onClick={(event) => event.stopPropagation()} />
          )}
        </motion.button>
      )}
    </AnimatePresence>
  );
}

function HeroFrame({ item }: { item: PitchMediaItem }) {
  // Hero media fills the frame. Face-safe position comes from mediaFocus.
  const fit = `object-cover ${mediaFocus(item.id)}`;
  const poster = item.poster ?? "";
  if (item.kind === "video") {
    return (
      <>
        {/* The still is on screen before the video file arrives, so the card is never blank. */}
        {poster ? <img src={poster} alt="" className={`absolute inset-0 h-full w-full ${fit}`} /> : null}
        <video src={item.url} poster={poster || undefined} autoPlay muted loop playsInline className={`absolute inset-0 h-full w-full ${fit}`} />
      </>
    );
  }
  return <CoverFill src={item.url} position={mediaFocus(item.id)} frameClass="absolute inset-0" />;
}

function Section({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <section className="mt-12 rounded-[32px] bg-white/70 px-8 py-10 shadow-[var(--shadow-soft)] ring-1 ring-white backdrop-blur-xl sm:px-12 sm:py-14">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">{kicker}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function Proof({ work }: { work: TrackWork }) {
  const count = work.views ?? work.impressions;
  const unit = work.views != null ? " views" : work.impressions != null ? " impressions" : "";
  return (
    <li>
      {count != null && <p className="font-display text-4xl tabular-nums tracking-tight">{count.toLocaleString("en-CA")}</p>}
      <p className="mt-2 font-medium">{work.title}</p>
      <p className="mt-1 text-xs text-[#231F20]/50">{[work.source, work.as_of].filter(Boolean).join(" · ")}{unit}</p>
      {work.detail && <p className="mt-2 text-sm font-light text-[#231F20]/70">{work.detail}</p>}
      <div className="mt-3 flex flex-wrap gap-4 text-sm">
        {work.url && <a className="underline underline-offset-4" href={work.url} target="_blank" rel="noreferrer">Watch</a>}
        {work.case_study && <a className="underline underline-offset-4" href={work.case_study} target="_blank" rel="noreferrer">Produced with Rhozeland</a>}
      </div>
    </li>
  );
}
