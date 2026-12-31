/**
 * The three doors. A block with nothing in it is not drawn.
 */
import { Button } from "@/components/ui/button";
import { formatCadShort } from "@/lib/backer-format";
import { downloadMediaKit } from "@/lib/pitch-media-kit";
import type { DealContent, SourcedNumber } from "@/lib/deal-room";
import { hasText } from "@/lib/deal-room";
import { mediaFocus, type PitchMediaItem } from "@/lib/pitch-demos";
import { CoverFill } from "@/components/media/CoverFill";
import type { PitchRow } from "@/lib/pitch-db";
import { InvestOffer } from "@/components/pitch/InvestOffer";
import { DEFAULT_RAISE } from "@/lib/raise-config";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import type { GatedDeal } from "@/lib/dealroom-file";
import { IncomeBlock } from "@/components/pitch/IncomeBlock";
import { BACKING_OPENS_SOON } from "@/lib/pitch-seller";

const MAIL = "collab@rhozeland.com";

export function FanDoor({ content, gallery, onOpen, onBack, salesOpen = true }: {
  content: DealContent;
  gallery: PitchMediaItem[];
  onOpen: (item: PitchMediaItem) => void;
  onBack: (minCad?: number) => void;
  salesOpen?: boolean;
}) {
  return (
    <div className="space-y-12">
      {hasText(content.overview) && <Block kicker="The work"><p className="max-w-xl text-lg font-light leading-relaxed">{content.overview}</p></Block>}
      {hasText(content.fans.story) && <Block kicker="Story"><p className="max-w-xl text-lg font-light leading-relaxed">{content.fans.story}</p></Block>}
      <FanGallery gallery={gallery} onOpen={onOpen} />
      <FanRewards rewards={content.fans.rewards} salesOpen={salesOpen} onBack={onBack} />
      {salesOpen && hasText(content.fans.refund_note) && <p className="text-sm font-light text-[#231F20]/70">{content.fans.refund_note}</p>}
    </div>
  );
}

export function BrandDoor({ content, pitch, onKit }: { content: DealContent; pitch: PitchRow; onKit: () => void }) {
  const brands = content.brands;
  return (
    <div id="brand-packages" className="space-y-12">
      <IncomeBlock pitchId={pitch.id} slug={pitch.slug} />
      {hasText(brands.audience) && <Block kicker="Audience"><p className="max-w-xl text-base font-light leading-relaxed">{brands.audience}</p></Block>}
      {brands.reach.length > 0 && <Block kicker="Reach"><NumberList items={brands.reach} /></Block>}
      {brands.deliverables.length > 0 && (
        <Block kicker="Deliverables">
          <ul className="space-y-2 text-sm font-light">{brands.deliverables.map((line) => <li key={line}>{line}</li>)}</ul>
        </Block>
      )}
      {brands.packages.length > 0 && (
        <Block kicker="Packages">
          {/* Three packages share one row on a wide screen so the last card is not stranded. */}
          <ul className={`grid gap-4 ${brands.packages.length >= 3 ? "lg:grid-cols-3" : "sm:grid-cols-2"}`}>
            {brands.packages.map((item) => (
              <li key={item.name} className="rounded-[22px] bg-[#F4F6F7] p-5 text-[#231F20]">
                {/* Ink labels remap to off-white once dark mode turns this card ink. */}
                <p className="font-display text-2xl">{item.name}</p>
                <p className="mt-1 text-sm tabular-nums">{item.price === "Custom quote" ? "Custom quote" : formatCadShort(Number(item.price))}</p>
                <ul className="mt-3 space-y-1 text-sm font-light text-[#231F20]/70">{item.deliverables.map((line) => <li key={line}>{line}</li>)}</ul>
                <a className="mt-4 inline-block text-sm underline underline-offset-4" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Book a call: ${item.name}`)}`}>Book a call</a>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {hasText(brands.timeline) && <Block kicker="Timeline"><p className="text-sm font-light leading-relaxed">{brands.timeline}</p></Block>}
      {brands.past_brand_work.length > 0 && (
        <Block kicker="Past work">
          <ul className="grid gap-3 sm:grid-cols-2">
            {brands.past_brand_work.map((item) => (
              <li key={item.url} className="rounded-[22px] bg-[#F4F6F7] p-5 text-[#231F20]">
                {/* Same card remap as the reward tiers: inherited ink would vanish on the dark fill. */}
                <a className="font-medium underline underline-offset-4" href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
                <p className="mt-2 text-xs uppercase tracking-[0.14em] text-[#231F20]/50">Produced with Rhozeland</p>
              </li>
            ))}
          </ul>
        </Block>
      )}
      <div className="flex flex-wrap gap-3">
        <AskCreator pitchId={pitch.id} door="brands" />
        <Button type="button" variant="outline" className="rounded-full" onClick={onKit}>Download media kit</Button>
        <a className="inline-flex h-10 items-center rounded-full bg-[#231F20] px-4 text-sm font-medium text-white" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Book a call: ${pitch.title}`)}`}>Book a call</a>
      </div>
    </div>
  );
}

function openBooks(user: boolean, passed: boolean, gated: GatedDeal | undefined): GatedDeal | null {
  if (!user) return null;
  if (!passed) return null;
  return gated ?? null;
}

export function InvestorDoor({ content, pitch, gated }: { content: DealContent; pitch: PitchRow; gated?: GatedDeal }) {
  const { user } = useAuth();
  const [passed, setPassed] = useState(false);
  const books = openBooks(!!user, passed, gated);
  const door = content.investors;
  const traction = listed(door.traction, books?.traction);
  const funds = listed(door.use_of_funds, books?.funds);
  return (
    <div className="space-y-12">
      <IncomeBlock pitchId={pitch.id} slug={pitch.slug} />
      <Prose kicker="Opportunity" text={door.opportunity} />
      <Prose kicker="How it works" text={door.business_model} />
      <TractionBlock items={traction} />
      <FundBlock items={funds} />
      <MilestoneBlock items={door.milestones} />
      <TeamBlock people={door.team} />
      <RiskBlock lines={door.risks} />
      <Prose kicker="" text={door.terms_note} />
      <OnePager slug={pitch.slug} />
      <a className="inline-flex text-sm font-medium underline underline-offset-4" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Request the deck: ${pitch.title}`)}`}>Request the deck</a>
      <AskCreator pitchId={pitch.id} door="investors" />
      <InvestOffer pitch={pitch} track={[]} terms={DEFAULT_RAISE} onPassed={() => setPassed(true)} />
    </div>
  );
}

function listed<T>(base: T[], extra: T[] | undefined): T[] {
  if (!extra) return base;
  return [...base, ...extra];
}

function Prose({ kicker, text }: { kicker: string; text: string }) {
  if (!hasText(text)) return null;
  if (!kicker) return <p className="text-sm font-light text-[#231F20]/70">{text}</p>;
  return <Block kicker={kicker}><p className="max-w-xl text-base font-light leading-relaxed">{text}</p></Block>;
}

function TractionBlock({ items }: { items: SourcedNumber[] }) {
  if (items.length === 0) return null;
  return <Block kicker="Traction"><NumberList items={items} /></Block>;
}

function FundBlock({ items }: { items: { label: string; amount_cad: number }[] }) {
  if (items.length === 0) return null;
  return <Block kicker="Use of funds"><ul className="space-y-3">{items.map((item) => <li key={item.label} className="flex justify-between gap-4 border-t border-[#231F20]/10 pt-3 text-sm"><span>{item.label}</span><span className="tabular-nums">{formatCadShort(item.amount_cad)}</span></li>)}</ul></Block>;
}

function MilestoneBlock({ items }: { items: { title: string; detail?: string }[] }) {
  if (items.length === 0) return null;
  return <Block kicker="Milestones"><ul className="space-y-3">{items.map((item) => <li key={item.title}><p className="font-medium">{item.title}</p>{item.detail && <p className="text-sm font-light text-[#231F20]/70">{item.detail}</p>}</li>)}</ul></Block>;
}

function TeamBlock({ people }: { people: { name: string; role: string; bio: string }[] }) {
  if (people.length === 0) return null;
  return <Block kicker="Team"><ul className="grid gap-6 sm:grid-cols-2">{people.map((person) => <li key={person.name}><p className="font-medium">{person.name}</p><p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-[#231F20]/45">{person.role}</p><p className="mt-2 text-sm font-light">{person.bio}</p></li>)}</ul></Block>;
}

function RiskBlock({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return <Block kicker="Risks"><ul className="space-y-2 text-sm font-light">{lines.map((line) => <li key={line}>{line}</li>)}</ul></Block>;
}

function OnePager({ slug }: { slug: string }) {
  if (slug === "rhozeland-house") return null;
  return <a className="inline-flex text-sm font-medium underline underline-offset-4" href={`/dealroom/${slug}/onepager.pdf`}>Download one-pager</a>;
}

function AskCreator({ pitchId, door }: { pitchId: string; door: string }) {
  const [email, setEmail] = useState("");
  const [question, setQuestion] = useState("");
  const [note, setNote] = useState("");
  const send = async () => {
    const { data, error } = await supabase.functions.invoke("pitch-question", { body: { pitchId, email, question, door } });
    if (error || !data?.ok) setNote("We could not store that yet. Email collab@rhozeland.com.");
    else setNote("Sent to the person running this project.");
  };
  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void send(); }}>
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">Ask a question</p>
      <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" className="rounded-2xl" />
      <Input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Your question" className="rounded-2xl" />
      <Button type="submit" variant="outline" className="rounded-full">Send</Button>
      {note && <p className="text-sm font-light">{note}</p>}
    </form>
  );
}

function NumberList({ items }: { items: SourcedNumber[] }) {
  const verified = items.filter((item) => item.verified);
  const rest = items.filter((item) => !item.verified);
  return (
    <ul className="grid gap-6 sm:grid-cols-2">
      {[...verified, ...rest].map((item) => (
        <li key={item.label}>
          {item.value && <p className={`font-display tabular-nums tracking-tight ${item.selfReported ? "text-2xl text-[#231F20]/70" : "text-4xl"}`}>{item.value}</p>}
          <p className="mt-2 font-medium">{item.label}</p>
          <p className="mt-1 text-xs text-[#231F20]/50">{[item.source, item.asOf && `checked ${item.asOf}`, item.selfReported && "self-reported"].filter(Boolean).join(" · ")}</p>
          {item.caseStudy && <a className="mt-2 inline-block text-sm underline underline-offset-4" href={item.caseStudy} target="_blank" rel="noreferrer">Produced with Rhozeland</a>}
          {item.verified && <p className="mt-2 text-[11px] uppercase tracking-[0.14em]">Verified</p>}
        </li>
      ))}
    </ul>
  );
}

function Block({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (
    <section className="scroll-mt-44">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/70">{kicker}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function FanGallery({ gallery, onOpen }: { gallery: PitchMediaItem[]; onOpen: (item: PitchMediaItem) => void }) {
  if (gallery.length === 0) return null;
  return (
    <Block kicker="Footage">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {gallery.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onOpen(item)} className="relative block aspect-[3/4] w-full overflow-hidden rounded-[22px]">
              {/* Fill the frame so a portrait does not sit in empty side bars. */}
              <CoverFill src={item.kind === "video" ? item.poster || item.url : item.url} alt={item.caption} position={mediaFocus(item.id)} frameClass="absolute inset-0" />
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
}

function FanRewards({ rewards, salesOpen, onBack }: { rewards: DealContent["fans"]["rewards"]; salesOpen: boolean; onBack: (minCad?: number) => void }) {
  if (rewards.length === 0) return null;
  return (
    <Block kicker="Rewards">
      {/* Three Cozal tiers sit in one row on a wide screen so the last card is not left alone. */}
      <ul className={`grid gap-3 ${rewards.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {rewards.map((reward) => (
          <li key={reward.name}>
            {/* Each tier opens Back this with that amount already filled in. */}
            {/* text-[#231F20] remaps to off-white in dark mode. Glass stays off so the sheen cannot wash the card gray. */}
            <button type="button" data-liquid-glass="off" onClick={() => onBack(reward.min_cad)} disabled={!salesOpen} className="h-full w-full rounded-[22px] bg-[#F4F6F7] p-5 text-left text-[#231F20]">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#231F20]/70">{formatCadShort(reward.min_cad)}</p>
              <p className="mt-2 font-display text-2xl">{reward.name}</p>
              {reward.description && <p className="mt-2 text-sm font-light text-[#231F20]/70">{reward.description}</p>}
              <p className="mt-4 text-sm font-medium">{salesOpen ? "Back this tier" : BACKING_OPENS_SOON}</p>
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
}

export function openMediaKit(pitch: PitchRow, content: DealContent) {
  downloadMediaKit(pitch, content.brands.reach.map((item) => ({
    title: item.label,
    source: item.source,
    as_of: item.asOf || "",
    views: Number(item.value.replace(/[^0-9]/g, "")) || undefined,
    case_study: item.caseStudy,
  })), content.brands.packages.map((item, index) => ({
    id: String(index),
    pitch_id: pitch.id,
    name: item.name,
    amount_cad: Number(item.price) || 0,
    deliverables: item.deliverables,
    sort_order: index,
  })));
}
