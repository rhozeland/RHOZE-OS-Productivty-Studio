/**
 * Team backer list for Manage. Names, amounts, and payment status only.
 * Emails, wallets, and payment ids never belong on this list.
 */

import { formatCad } from "@/lib/backer-format";
import { publicBackerName } from "@/lib/pitch-backers";

export type TeamBacker = {
  row_id: string;
  backer_id: string;
  display_name: string;
  avatar_url: string | null;
  profile_public: boolean;
  reward_tier: string | null;
  pass_label: string | null;
  amount_cad: number;
  usdc_received: number | null;
  currency: string;
  payment_rail: string;
  status: string;
  backed_at: string;
};

export const TEAM_BACKERS_EMPTY = "No backers yet. When someone backs this project, they will show up here with the reward, amount, and payment status.";

/** Local screenshot rows. Production never reads this list. */
export const MOCK_TEAM_BACKERS: TeamBacker[] = [
  {
    row_id: "mock-1",
    backer_id: "11111111-1111-4111-8111-111111111111",
    display_name: "Maya Chen",
    avatar_url: null,
    profile_public: true,
    reward_tier: "Front Row",
    pass_label: "Backer Pass",
    amount_cad: 75,
    usdc_received: null,
    currency: "CAD",
    payment_rail: "Square",
    status: "paid",
    backed_at: "2026-12-28T18:04:00.000Z",
  },
  {
    row_id: "mock-2",
    backer_id: "22222222-2222-4222-8222-222222222222",
    display_name: "Jordan Hale",
    avatar_url: null,
    profile_public: true,
    reward_tier: "Live Session",
    pass_label: null,
    amount_cad: 40,
    usdc_received: 29.12,
    currency: "USDC",
    payment_rail: "USDC",
    status: "paid",
    backed_at: "2026-12-29T02:11:00.000Z",
  },
  {
    row_id: "mock-3",
    backer_id: "33333333-3333-4333-8333-333333333301",
    display_name: "Backer",
    avatar_url: null,
    profile_public: false,
    reward_tier: "Thank-you note",
    pass_label: null,
    amount_cad: 20,
    usdc_received: null,
    currency: "CAD",
    payment_rail: "Square",
    status: "pending",
    backed_at: "2026-12-30T15:40:00.000Z",
  },
];

export function teamBackerFrom(row: Record<string, unknown>): TeamBacker {
  return {
    row_id: String(row.row_id ?? ""),
    backer_id: String(row.backer_id ?? ""),
    display_name: publicBackerName(typeof row.display_name === "string" ? row.display_name : null),
    avatar_url: typeof row.avatar_url === "string" && row.avatar_url ? row.avatar_url : null,
    profile_public: row.profile_public === true,
    reward_tier: typeof row.reward_tier === "string" && row.reward_tier ? row.reward_tier : null,
    pass_label: typeof row.pass_label === "string" && row.pass_label ? row.pass_label : null,
    amount_cad: Number(row.amount_cad) || 0,
    usdc_received: row.usdc_received == null || row.usdc_received === "" ? null : Number(row.usdc_received),
    currency: typeof row.currency === "string" && row.currency ? row.currency : "CAD",
    payment_rail: typeof row.payment_rail === "string" && row.payment_rail ? row.payment_rail : "Square",
    status: typeof row.status === "string" && row.status ? row.status : "pending",
    backed_at: typeof row.backed_at === "string" ? row.backed_at : "",
  };
}

export function teamBackerProfileHref(backer: Pick<TeamBacker, "backer_id" | "profile_public">): string | null {
  if (!backer.profile_public || !backer.backer_id) return null;
  return `/profiles/${backer.backer_id}`;
}

export function teamBackerRewardLabel(backer: Pick<TeamBacker, "reward_tier" | "pass_label">): string {
  const tier = (backer.reward_tier ?? "").trim();
  const pass = (backer.pass_label ?? "").trim();
  if (tier && pass && tier !== pass) return `${tier} · ${pass}`;
  return tier || pass || "Pledge";
}

export function teamBackerAmountLabel(backer: Pick<TeamBacker, "amount_cad" | "currency" | "payment_rail" | "usdc_received">): string {
  const cad = formatCad(backer.amount_cad);
  if (backer.currency === "USDC" || backer.payment_rail === "USDC") {
    const usdc = backer.usdc_received != null && Number.isFinite(backer.usdc_received)
      ? ` · ${backer.usdc_received.toLocaleString("en-CA", { maximumFractionDigits: 2 })} USDC`
      : " · USDC";
    return `${cad}${usdc}`;
  }
  if (backer.currency === "SOL" || backer.payment_rail === "SOL") return `${cad} · SOL`;
  return `${cad} · CAD card via Square`;
}

export function teamBackerStatusLabel(status: string): string {
  const clean = status.trim().toLowerCase();
  if (clean === "paid" || clean === "verified" || clean === "fulfilled") return "Paid";
  if (clean === "pending" || clean === "pledged") return "Pending";
  if (clean === "refunded") return "Refunded";
  if (clean === "refund_due") return "Refund due";
  if (clean === "cancelled") return "Cancelled";
  return status || "Pending";
}

export function teamBackerDateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" });
}

export function isLocalStudioPreview(hostname: string, preview: string | null): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  return local && (preview === "1" || preview === "empty");
}
