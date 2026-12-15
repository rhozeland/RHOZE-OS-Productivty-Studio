/**
 * The three doors. A block with nothing in it is not drawn.
 */
import { Button } from "@/components/ui/button";
import { formatCad } from "@/lib/backer-format";
import { downloadMediaKit } from "@/lib/pitch-media-kit";
import type { DealContent, SourcedNumber } from "@/lib/deal-room";
import { hasText } from "@/lib/deal-room";
import type { PitchMediaItem } from "@/lib/pitch-demos";
import type { PitchRow } from "@/lib/pitch-db";
import { InvestOffer } from "@/components/pitch/InvestOffer";
import { DEFAULT_RAISE } from "@/lib/raise-config";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import type { GatedDeal } from "@/lib/dealroom-file";

const MAIL = "collab@rhozeland.com";

export function FanDoor({ content, gallery, onOpen, onBack }: {
  content: DealContent;
  gallery: PitchMediaItem[];
  onOpen: (item: PitchMediaItem) => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-12">
      {hasText(content.overview) && <Block kicker="The work"><p className="max-w-xl text-lg font-light leading-relaxed">{content.overview}</p></Block>}
      {hasText(content.fans.story) && <Block kicker="Story"><p className="max-w-xl text-lg font-light leading-relaxed">{content.fans.story}</p></Block>}
      {gallery.length > 0 && (
        <Block kicker="Footage">
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {gallery.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => onOpen(item)} className="grid aspect-[3/4] w-full place-items-center overflow-hidden rounded-[22px] bg-[#F4F6F7]">
                  <img src={item.kind === "video" ? item.poster || item.url : item.url} alt={item.caption} className={`h-full w-full ${item.fit === "cover" ? "object-cover" : "object-contain p-3"}`} />
                </button>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {content.fans.rewards.length > 0 && (
        <Block kicker="Rewards">
          <ul className="grid gap-3 sm:grid-cols-2">
            {content.fans.rewards.map((reward) => (
              <li key={reward.name} className="rounded-[22px] bg-[#F4F6F7] p-5">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#231F20]/45">{formatCad(reward.min_cad)}</p>
                <p className="mt-2 font-display text-2xl">{reward.name}</p>
                {reward.description && <p className="mt-2 text-sm font-light text-[#231F20]/70">{reward.description}</p>}
              </li>
            ))}
          </ul>
        </Block>
      )}
      {hasText(content.fans.refund_note) && <p className="text-sm font-light text-[#231F20]/70">{content.fans.refund_note}</p>}
      <Button type="button" className="h-12 rounded-full px-6" onClick={onBack}>Back this</Button>
    </div>
  );
}

export function BrandDoor({ content, pitch, onKit }: { content: DealContent; pitch: PitchRow; onKit: () => void }) {
  const brands = content.brands;
  return (
    <div className="space-y-12">
      {hasText(brands.audience) && <Block kicker="Audience"><p className="max-w-xl text-base font-light leading-relaxed">{brands.audience}</p></Block>}
      {brands.reach.length > 0 && <Block kicker="Reach"><NumberList items={brands.reach} /></Block>}
      {brands.deliverables.length > 0 && (
        <Block kicker="Deliverables">
          <ul className="space-y-2 text-sm font-light">{brands.deliverables.map((line) => <li key={line}>{line}</li>)}</ul>
        </Block>
      )}
      {brands.packages.length > 0 && (
        <Block kicker="Packages">
          <ul className="grid gap-4 sm:grid-cols-2">
            {brands.packages.map((item) => (
              <li key={item.name} className="rounded-[22px] bg-[#F4F6F7] p-5">
                <p className="font-display text-2xl">{item.name}</p>
                <p className="mt-1 text-sm tabular-nums">{item.price === "Custom quote" ? "Custom quote" : formatCad(Number(item.price))}</p>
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
              <li key={item.url} className="rounded-[22px] bg-[#F4F6F7] p-5">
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
  const traction = books ? [...door.traction, ...books.traction] : door.traction;
  const funds = books ? [...door.use_of_funds, ...books.funds] : door.use_of_funds;
  return (
    <div className="space-y-12">
      {hasText(door.opportunity) && <Block kicker="Opportunity"><p className="max-w-xl text-base font-light leading-relaxed">{door.opportunity}</p></Block>}
      {hasText(door.business_model) && <Block kicker="How it works"><p className="max-w-xl text-base font-light leading-relaxed">{door.business_model}</p></Block>}
      {traction.length > 0 && <Block kicker="Traction"><NumberList items={traction} /></Block>}
      {funds.length > 0 && (
        <Block kicker="Use of funds">
          <ul className="space-y-3">{funds.map((item) => (
            <li key={item.label} className="flex justify-between gap-4 border-t border-[#231F20]/10 pt-3 text-sm"><span>{item.label}</span><span className="tabular-nums">{formatCad(item.amount_cad)}</span></li>
          ))}</ul>
        </Block>
      )}
      {door.milestones.length > 0 && (
        <Block kicker="Milestones">
          <ul className="space-y-3">{door.milestones.map((item) => <li key={item.title}><p className="font-medium">{item.title}</p>{item.detail && <p className="text-sm font-light text-[#231F20]/70">{item.detail}</p>}</li>)}</ul>
        </Block>
      )}
      {door.team.length > 0 && (
        <Block kicker="Team">
          <ul className="grid gap-6 sm:grid-cols-2">{door.team.map((person) => (
            <li key={person.name}><p className="font-medium">{person.name}</p><p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-[#231F20]/45">{person.role}</p><p className="mt-2 text-sm font-light">{person.bio}</p></li>
          ))}</ul>
        </Block>
      )}
      {door.risks.length > 0 && <Block kicker="Risks"><ul className="space-y-2 text-sm font-light">{door.risks.map((line) => <li key={line}>{line}</li>)}</ul></Block>}
      {hasText(door.terms_note) && <p className="text-sm font-light text-[#231F20]/70">{door.terms_note}</p>}
      {pitch.slug !== "rhozeland-house" && <a className="inline-flex text-sm font-medium underline underline-offset-4" href={`/dealroom/${pitch.slug}/onepager.pdf`}>Download one-pager</a>}
      <a className="inline-flex text-sm font-medium underline underline-offset-4" href={`mailto:${MAIL}?subject=${encodeURIComponent(`Request the deck: ${pitch.title}`)}`}>Request the deck</a>
      <AskCreator pitchId={pitch.id} door="investors" />
      <InvestOffer pitch={pitch} track={[]} terms={DEFAULT_RAISE} onPassed={() => setPassed(true)} />
    </div>
  );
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
    <section>
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#231F20]/40">{kicker}</p>
      <div className="mt-5">{children}</div>
    </section>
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
