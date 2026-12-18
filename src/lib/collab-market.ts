/**
 * Collab board. Listings live in marketplace_listings.
 * New posts store an explicit collab_* category. Older rows are filed from
 * the listing type the product already uses, never from guessed copy.
 */
import { formatCad, formatUsd } from "@/lib/backer-format";
import { isBlockedPublicCopy, publicPersonName } from "@/lib/public-showcase";

export const COLLAB_TAG = "rhoze-collab";

export type CollabCategoryKey = "jobs" | "brand" | "partners" | "creative" | "looking";
export type CollabIntent = "offering" | "looking";

export interface CollabCategory {
  key: CollabCategoryKey;
  label: string;
  /** Value stored on marketplace_listings.category */
  category: `collab_${CollabCategoryKey}`;
  hint: string;
}

export const COLLAB_CATEGORIES: readonly CollabCategory[] = [
  { key: "jobs", label: "Jobs & Opportunities", category: "collab_jobs", hint: "A role, gig, or paid opening." },
  { key: "brand", label: "Brand Collaborations", category: "collab_brand", hint: "A campaign or partnership with a brand." },
  { key: "partners", label: "Business Partners", category: "collab_partners", hint: "A co-founder, operator, or business partner." },
  { key: "creative", label: "Creative Collaborations", category: "collab_creative", hint: "A track, shoot, design, or other creative project." },
  { key: "looking", label: "Looking For", category: "collab_looking", hint: "An offer or a role you are looking for." },
] as const;

const LIVE_MS = 14 * 24 * 60 * 60 * 1000;
const PRIVATE_CONTACT = /@|https?:\/\/|www\.|\b\d{3}[-.\s)]*\d{3}[-.\s]*\d{4}\b/i;

export interface CollabListingShape {
  category: string | null;
  tags: string[] | null;
  listing_type: string | null;
}

export function collabCategoryByKey(key: string | null | undefined): CollabCategory | null {
  return COLLAB_CATEGORIES.find((category) => category.key === key) ?? null;
}

/** Human label for a stored collab_* category. Null for shop categories. */
export function collabCategoryLabel(category: string | null | undefined): string | null {
  return COLLAB_CATEGORIES.find((item) => item.category === category)?.label ?? null;
}

/**
 * Which board section a listing belongs to.
 * Explicit category and collab: tags win. Exact tags "brand" / "partner"
 * are the only free-form signals. Otherwise:
 *   service → Jobs & Opportunities
 *   collaboration → Creative Collaborations
 *   project_request → Looking For
 * Shop products are not on this board.
 */
export function classifyCollabListing(row: CollabListingShape): CollabCategoryKey | null {
  const explicit = COLLAB_CATEGORIES.find((item) => item.category === row.category);
  if (explicit) return explicit.key;

  const tags = (row.tags ?? []).map((tag) => tag.toLowerCase());
  for (const item of COLLAB_CATEGORIES) {
    if (tags.includes(`collab:${item.key}`)) return item.key;
  }
  if (tags.includes("brand")) return "brand";
  if (tags.includes("partner") || tags.includes("partners")) return "partners";

  if (row.listing_type === "service") return "jobs";
  if (row.listing_type === "collaboration") return "creative";
  if (row.listing_type === "project_request") return "looking";
  return null;
}

export function listingTypeFor(category: CollabCategoryKey, intent: CollabIntent): "service" | "project_request" | "collaboration" {
  if (intent === "looking") return "project_request";
  if (category === "jobs") return "service";
  return "collaboration";
}

export function intentLabel(listingType: string | null | undefined): "Offering" | "Looking for" {
  return listingType === "project_request" ? "Looking for" : "Offering";
}

/** Exchange note safe to print. Emails, links, and phone numbers stay off the card. */
export function exchangeTerms(contact: string | null | undefined): string | null {
  const text = contact?.replace(/\s+/g, " ").trim() ?? "";
  if (!text || PRIVATE_CONTACT.test(text)) return null;
  return text.length > 140 ? `${text.slice(0, 137)}…` : text;
}

export function compensationLabel(
  price: number | string | null | undefined,
  currency: string | null | undefined,
  contact: string | null | undefined,
): string | null {
  const amount = price == null || price === "" ? NaN : Number(price);
  const money = Number.isFinite(amount) && amount > 0 ? formatMoney(amount, currency) : null;
  const terms = exchangeTerms(contact);
  if (money && terms) return `${money} · ${terms}`;
  return money ?? terms;
}

function formatMoney(amount: number, currency: string | null | undefined): string {
  const code = (currency || "CAD").toUpperCase();
  if (code === "CAD") return formatCad(amount);
  if (code === "USD") return formatUsd(amount);
  try {
    return new Intl.NumberFormat("en-CA", { style: "currency", currency: code }).format(amount);
  } catch {
    return `${amount.toLocaleString("en-CA")} ${code}`;
  }
}

export function collabRecency(iso: string, now = Date.now()): { label: string; live: boolean } {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return { label: "Open", live: false };
  const delta = Math.max(0, now - then);
  const live = delta <= LIVE_MS;
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return { label: "Just now", live };
  if (minutes < 60) return { label: `${minutes}m ago`, live };
  if (minutes < 60 * 24) return { label: `${Math.floor(minutes / 60)}h ago`, live };
  if (minutes < 60 * 24 * 30) return { label: `${Math.floor(minutes / (60 * 24))}d ago`, live };
  return {
    label: new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric" }).format(then),
    live,
  };
}

export function collabStamp(createdAt: string, updatedAt: string): string {
  const created = Date.parse(createdAt);
  const updated = Date.parse(updatedAt);
  if (!Number.isFinite(updated)) return createdAt;
  if (!Number.isFinite(created)) return updatedAt;
  return updated > created ? updatedAt : createdAt;
}

export interface CollabBoardRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  category: string;
  tags: string[] | null;
  price: number | string | null;
  currency: string | null;
  listing_type: string;
  terms: string | null;
  created_at: string;
  updated_at: string;
  cover_url: string | null;
  poster_name: string | null;
  poster_avatar: string | null;
}

export interface CollabCardModel {
  id: string;
  userId: string;
  title: string;
  summary: string;
  category: CollabCategoryKey;
  categoryLabel: string;
  intent: "Offering" | "Looking for";
  terms: string | null;
  posterName: string;
  posterAvatar: string | null;
  cover: string | null;
  stamp: string;
}

export function toCollabCard(row: CollabBoardRow): CollabCardModel | null {
  if (isBlockedPublicCopy(row.title) || isBlockedPublicCopy(row.description)) return null;
  const category = classifyCollabListing(row);
  const meta = collabCategoryByKey(category);
  if (!category || !meta) return null;
  const summary = (row.description ?? "").replace(/\s+/g, " ").trim();
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title.replace(/\s+/g, " ").trim(),
    summary,
    category,
    categoryLabel: meta.label,
    intent: intentLabel(row.listing_type),
    terms: compensationLabel(row.price, row.currency, row.terms),
    posterName: publicPersonName(row.poster_name ?? "", "Member"),
    posterAvatar: row.poster_avatar,
    cover: row.cover_url,
    stamp: collabStamp(row.created_at, row.updated_at),
  };
}

export interface CollabDraft {
  userId: string;
  category: CollabCategoryKey;
  intent: CollabIntent;
  title: string;
  summary: string;
  price: number | null;
  currency: string;
  exchange: string;
}

export interface CollabInsert {
  user_id: string;
  title: string;
  description: string;
  category: string;
  listing_type: "service" | "project_request" | "collaboration";
  price: number | null;
  currency: string;
  contact_info: string | null;
  tags: string[];
  is_active: true;
}

export function collabListingInsert(draft: CollabDraft): { ok: true; row: CollabInsert } | { ok: false; error: string } {
  const title = draft.title.replace(/\s+/g, " ").trim();
  const summary = draft.summary.replace(/\s+/g, " ").trim();
  const exchange = draft.exchange.replace(/\s+/g, " ").trim();
  if (title.length < 3) return { ok: false, error: "Add a title." };
  if (title.length > 120) return { ok: false, error: "Keep the title under 120 characters." };
  if (summary.length < 8) return { ok: false, error: "Add a short summary of the scope." };
  if (summary.length > 800) return { ok: false, error: "Keep the summary under 800 characters." };
  if (exchange.length > 160) return { ok: false, error: "Keep the terms under 160 characters." };
  if (draft.price != null && (!Number.isFinite(draft.price) || draft.price < 0)) {
    return { ok: false, error: "Enter a budget of zero or more, or leave it blank." };
  }
  const meta = collabCategoryByKey(draft.category);
  if (!meta) return { ok: false, error: "Pick a category." };
  const currency = (draft.currency || "CAD").toUpperCase();
  if (currency !== "CAD" && currency !== "USD") return { ok: false, error: "Use CAD or USD." };
  return {
    ok: true,
    row: {
      user_id: draft.userId,
      title,
      description: summary,
      category: meta.category,
      listing_type: listingTypeFor(draft.category, draft.intent),
      price: draft.price != null && draft.price > 0 ? Math.round(draft.price * 100) / 100 : null,
      currency,
      contact_info: exchange || null,
      tags: [COLLAB_TAG, `collab:${draft.category}`],
      is_active: true,
    },
  };
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function asTags(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const tags = value.filter((tag): tag is string => typeof tag === "string");
  return tags.length ? tags : null;
}

/** Accept either the public board function or a marketplace_listings row. */
export function parseCollabBoardRow(value: unknown): CollabBoardRow | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = asString(row.id);
  const userId = asString(row.user_id);
  const title = asString(row.title);
  if (!id || !userId || !title) return null;
  const terms = asString(row.terms) ?? asString(row.contact_info);
  const poster = asString(row.poster_name) ?? asString(row.display_name) ?? asString(row.username);
  return {
    id,
    user_id: userId,
    title,
    description: asString(row.description),
    category: asString(row.category) ?? "",
    tags: asTags(row.tags),
    price: typeof row.price === "number" || typeof row.price === "string" ? row.price : null,
    currency: asString(row.currency),
    listing_type: asString(row.listing_type) ?? "",
    terms,
    created_at: asString(row.created_at) ?? "",
    updated_at: asString(row.updated_at) ?? asString(row.created_at) ?? "",
    cover_url: asString(row.cover_url),
    poster_name: poster,
    poster_avatar: asString(row.poster_avatar) ?? asString(row.avatar_url),
  };
}

export function missingCollabBoardRpc(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const message = error.message ?? "";
  return error.code === "PGRST202" || error.code === "42883" || /collab_board|schema cache|could not find the function/i.test(message);
}
