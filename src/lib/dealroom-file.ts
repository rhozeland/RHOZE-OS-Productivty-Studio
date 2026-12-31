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

export function isSecretLine(line: { text: string }): boolean {
  return SECRET.test(line.text);
}

/** Drops a sentence that names the private books. */
export function scrubText(line: { text: string }): string {
  const kept: string[] = [];
  for (const part of line.text.split(/(?<=[.!?])\s+/)) {
    if (isSecretLine({ text: part })) continue;
    kept.push(part);
  }
  return kept.join(" ").trim();
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function plain(value: unknown): string {
  return scrubText({ text: text(value) });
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

function sourced(line: { stat: string; source: string }): SourcedNumber {
  return { label: scrubText({ text: line.stat }), value: "", source: line.source };
}

function hideFund(line: { label: string; amount: number }): boolean {
  if (isSecretLine({ text: line.label })) return true;
  if (line.amount === 210000) return true;
  if (line.amount === 98000) return true;
  if (line.amount === 42000) return true;
  return false;
}

function goalTiers(plan: { goal: number }): DealPackage[] {
  return [
    { name: "Supporter", price: String(Math.round(plan.goal * 0.05)), deliverables: ["Logo and a thank-you in the content"] },
    { name: "Feature", price: String(Math.round(plan.goal * 0.15)), deliverables: ["A product or brand integration in 1 or 2 pieces", "Social posts"] },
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

function withServerDates(line: { slug: string; body: string }): string {
  if (line.slug !== "server-incognito") return line.body;
  return `${SERVER_DATES} ${line.body}`.trim();
}

function mapFans(raw: Raw, slug: string) {
  const fans = (raw.fans ?? {}) as Raw;
  // reward_note is owner copy. The public page only prints the refund line.
  const note = text(fans.refund_note);
  return {
    story: withServerDates({ slug, body: plain(fans.story) }),
    rewards: rows(fans.rewards).map(rewardOf),
    refund_note: plain(note),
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
  return sourced({ stat: text(item.stat), source: text(item.source) });
}

function pastWork(item: Raw): { title: string; url: string; detail: string }[] {
  const url = workLink(item);
  if (!url) return [];
  const title = text(item.client) || text(item.what);
  return [{ title, url, detail: text(item.what) }];
}

function storefront(slug: string): DealPackage[] {
  if (slug !== "solstalgia-mall") return [];
  return [{ name: "Rent a storefront in the mall", price: "Custom quote", deliverables: ["A shop inside the mall for an artist or a brand."] }];
}

function mapBrands(raw: Raw) {
  const brands = (raw.brands ?? {}) as Raw;
  const goal = Number(raw.goal_cad) || 0;
  const quoted = rows(brands.packages).map(packageOf);
  return {
    audience: plain(brands.audience),
    reach: rows(brands.reach).map(reachOf).filter((item) => item.label),
    deliverables: strings(brands.deliverables),
    packages: [...quoted, ...goalTiers({ goal }), ...storefront(text(raw.slug))],
    timeline: plain(brands.timeline),
    past_brand_work: rows(brands.past_brand_work).flatMap(pastWork),
    media_kit_points: strings(brands.media_kit_points),
  };
}

function pushStat(stat: string, source: string, open: SourcedNumber[], gated: SourcedNumber[]) {
  if (!stat) return;
  if (/livestream recorded/i.test(stat)) return;
  const row = sourced({ stat, source });
  if (!row.label) return;
  if (isSecretLine({ text: stat })) gated.push(row);
  else open.push(row);
}

function pushFund(item: Raw, open: GatedDeal["funds"], gated: GatedDeal["funds"]) {
  const label = text(item.item);
  const amount = Number(item.amount_cad) || 0;
  if (!label) return;
  if (hideFund({ label, amount })) gated.push({ label, amount_cad: amount });
  else open.push({ label: plain(label), amount_cad: amount });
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
      opportunity: plain(door.opportunity),
      business_model: plain(businessText(door.business_model)),
      traction,
      use_of_funds: funds,
      milestones: rows(door.milestones).map(milestoneOf),
      team: rows(door.team).map(personOf),
      risks: strings(door.risks).map((line) => plain(line)),
      terms_note: plain(door.terms_note),
    },
    gated: { traction: gatedTraction, funds: gatedFunds },
  };
}

function milestoneOf(item: Raw) {
  return { title: text(item.when) || text(item.what), detail: text(item.what) };
}

function personOf(item: Raw) {
  return { name: text(item.name), role: text(item.role), bio: plain(item.bio) };
}

function faqOf(item: Raw): { q: string; a: string }[] {
  const q = plain(item.q);
  const a = plain(item.a);
  if (!q || !a) return [];
  // Investor questions stay in the source file and stay off the public room.
  if (/investor/i.test(q) || /investor/i.test(a)) return [];
  return [{ q, a }];
}

export function contentFromFile(raw: Raw): { public: DealContent; gated: GatedDeal } {
  const slug = text(raw.slug);
  const money = mapInvestors(raw);
  return {
    public: {
      tagline: plain(raw.tagline),
      overview: withServerDates({ slug, body: plain(raw.overview) }),
      fans: mapFans(raw, slug),
      brands: mapBrands(raw),
      investors: money.public,
      faq: rows(raw.faq).flatMap(faqOf),
      sources: [],
    },
    gated: money.gated,
  };
}

export function fileContent(ref: { slug: string }): { public: DealContent; gated: GatedDeal } | null {
  const raw = FILES[ref.slug];
  if (!raw) return null;
  return contentFromFile(raw);
}
