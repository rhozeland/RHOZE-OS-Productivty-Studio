/**
 * Turns a dealroom.json file into the three doors.
 * Private house figures stay off the public object. The livestream date is dropped.
 */
import cozal from "@/content/dealrooms/cozal-live-run.json";
import fus from "@/content/dealrooms/fus-freestyles-season-2.json";
import house from "@/content/dealrooms/rhozeland-house.json";
import server from "@/content/dealrooms/server-incognito.json";
import sol from "@/content/dealrooms/solstalgia-mall.json";
import type { DealContent, DealPackage, SourcedNumber } from "@/lib/deal-room";

type Raw = Record<string, unknown>;
export type GatedDeal = {
  traction: SourcedNumber[];
  funds: { label: string; amount_cad: number }[];
};

const FILES: Record<string, Raw> = {
  "cozal-live-run": cozal as Raw,
  "fus-freestyles-season-2": fus as Raw,
  "rhozeland-house": house as Raw,
  "server-incognito": server as Raw,
  "solstalgia-mall": sol as Raw,
};

const SERVER_DATES = "Server Incognito Window Activation, presented with LIFT, July 10 to August 9, 2025, Liaison of Independent Filmmakers of Toronto (1137 Dupont St), part of Vector Festival 2025: 404_not_found. Festival programming ran July 10 to 20.";
const SECRET = /tripl|42 paying|19 of them|350,000|\$350/i;

export function isSecretLine(text: string): boolean {
  return SECRET.test(text);
}

/** Drops a sentence that names the private books. */
export function scrubText(text: string): string {
  const kept: string[] = [];
  for (const part of text.split(/(?<=[.!?])\s+/)) {
    if (isSecretLine(part)) continue;
    kept.push(part);
  }
  return kept.join(" ").trim();
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function rows(value: unknown): Raw[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRow);
}

function isRow(item: unknown): item is Raw {
  return !!item && typeof item === "object";
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const kept: string[] = [];
  for (const item of value) {
    if (typeof item === "string") kept.push(item);
  }
  return kept;
}

function sourced(stat: string, source: string): SourcedNumber {
  return { label: scrubText(stat), value: "", source };
}

function hideFund(label: string, amount: number): boolean {
  if (isSecretLine(label)) return true;
  if (amount === 210000) return true;
  if (amount === 98000) return true;
  if (amount === 42000) return true;
  return false;
}

function goalTiers(goal: number): DealPackage[] {
  return [
    { name: "Supporter", price: String(Math.round(goal * 0.05)), deliverables: ["Logo and a thank-you in the content"] },
    { name: "Feature", price: String(Math.round(goal * 0.15)), deliverables: ["A product or brand integration in 1 or 2 pieces", "Social posts"] },
    { name: "Title partner", price: "Custom quote", deliverables: ["Naming", "An activation", "The full set of deliverables"] },
  ];
}

function workLink(item: Raw): string {
  const link = text(item.link);
  if (link) return link;
  const slug = text(item.case_slug);
  if (!slug) return "";
  return `https://rhozeland.com/work/${slug}`;
}

function rewardOf(item: Raw) {
  return { name: text(item.name), min_cad: Number(item.amount_cad) || 0, description: text(item.what_you_get) };
}

function withServerDates(slug: string, body: string): string {
  if (slug !== "server-incognito") return body;
  return `${SERVER_DATES} ${body}`.trim();
}

function mapFans(raw: Raw, slug: string) {
  const fans = (raw.fans ?? {}) as Raw;
  const note = [text(fans.refund_note), text(fans.reward_note)].filter(Boolean).join(" ");
  return {
    story: withServerDates(slug, scrubText(text(fans.story))),
    rewards: rows(fans.rewards).map(rewardOf),
    refund_note: scrubText(note),
  };
}

function packagePrice(item: Raw): string {
  if (item.price_cad == null) return "Custom quote";
  if (item.price_cad === "") return "Custom quote";
  return String(item.price_cad);
}

function packageOf(item: Raw): DealPackage {
  const includes = text(item.includes);
  const deliverables = includes ? [includes] : [];
  return { name: text(item.name), price: packagePrice(item), deliverables };
}

function reachOf(item: Raw): SourcedNumber {
  return sourced(text(item.stat), text(item.source));
}

function pastWork(item: Raw): { title: string; url: string; detail: string }[] {
  const url = workLink(item);
  if (!url) return [];
  const title = text(item.client) || text(item.what);
  return [{ title, url, detail: text(item.what) }];
}

function mapBrands(raw: Raw) {
  const brands = (raw.brands ?? {}) as Raw;
  const goal = Number(raw.goal_cad) || 0;
  const quoted = rows(brands.packages).map(packageOf);
  return {
    audience: scrubText(text(brands.audience)),
    reach: rows(brands.reach).map(reachOf).filter((item) => item.label),
    deliverables: strings(brands.deliverables),
    packages: [...quoted, ...goalTiers(goal)],
    timeline: scrubText(text(brands.timeline)),
    past_brand_work: rows(brands.past_brand_work).flatMap(pastWork),
    media_kit_points: strings(brands.media_kit_points),
  };
}

function pushStat(stat: string, source: string, open: SourcedNumber[], gated: SourcedNumber[]) {
  if (!stat) return;
  if (/livestream recorded/i.test(stat)) return;
  const row = sourced(stat, source);
  if (!row.label) return;
  if (isSecretLine(stat)) gated.push(row);
  else open.push(row);
}

function pushFund(item: Raw, open: GatedDeal["funds"], gated: GatedDeal["funds"]) {
  const label = text(item.item);
  const amount = Number(item.amount_cad) || 0;
  if (!label) return;
  if (hideFund(label, amount)) gated.push({ label, amount_cad: amount });
  else open.push({ label: scrubText(label), amount_cad: amount });
}

function businessText(value: unknown): string {
  if (Array.isArray(value)) return strings(value).join(" ");
  return text(value);
}

function mapInvestors(raw: Raw): { public: DealContent["investors"]; gated: GatedDeal } {
  const door = (raw.investors ?? {}) as Raw;
  const traction: SourcedNumber[] = [];
  const gatedTraction: SourcedNumber[] = [];
  for (const item of rows(door.traction)) pushStat(text(item.stat), text(item.source), traction, gatedTraction);
  const funds: GatedDeal["funds"] = [];
  const gatedFunds: GatedDeal["funds"] = [];
  for (const item of rows(door.use_of_funds)) pushFund(item, funds, gatedFunds);
  return {
    public: {
      opportunity: scrubText(text(door.opportunity)),
      business_model: scrubText(businessText(door.business_model)),
      traction,
      use_of_funds: funds,
      milestones: rows(door.milestones).map(milestoneOf),
      team: rows(door.team).map(personOf),
      risks: strings(door.risks).map(scrubText),
      terms_note: scrubText(text(door.terms_note)),
    },
    gated: { traction: gatedTraction, funds: gatedFunds },
  };
}

function milestoneOf(item: Raw) {
  return { title: text(item.when) || text(item.what), detail: text(item.what) };
}

function personOf(item: Raw) {
  return { name: text(item.name), role: text(item.role), bio: scrubText(text(item.bio)) };
}

function faqOf(item: Raw): { q: string; a: string }[] {
  const q = scrubText(text(item.q));
  const a = scrubText(text(item.a));
  if (!q || !a) return [];
  return [{ q, a }];
}

export function contentFromFile(raw: Raw): { public: DealContent; gated: GatedDeal } {
  const slug = text(raw.slug);
  const money = mapInvestors(raw);
  return {
    public: {
      tagline: scrubText(text(raw.tagline)),
      overview: withServerDates(slug, scrubText(text(raw.overview))),
      fans: mapFans(raw, slug),
      brands: mapBrands(raw),
      investors: money.public,
      faq: rows(raw.faq).flatMap(faqOf),
      sources: [],
    },
    gated: money.gated,
  };
}

export function fileContent(slug: string): { public: DealContent; gated: GatedDeal } | null {
  const raw = FILES[slug];
  if (!raw) return null;
  return contentFromFile(raw);
}
