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

const STATUS_LABEL: Record<string, string> = {
  paid: "Paid",
  verified: "Paid",
  fulfilled: "Paid",
  pending: "Pending",
  pledged: "Pending",
  refunded: "Refunded",
  refund_due: "Refund due",
  cancelled: "Cancelled",
};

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

function textField(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function filledText(value: unknown): string | null {
  const text = textField(value).trim();
  return text || null;
}

function optionalNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function teamBackerFrom(row: Record<string, unknown>): TeamBacker {
  return {
    row_id: textField(row.row_id),
    backer_id: textField(row.backer_id),
    display_name: publicBackerName(filledText(row.display_name)),
    avatar_url: filledText(row.avatar_url),
    profile_public: row.profile_public === true,
    reward_tier: filledText(row.reward_tier),
    pass_label: filledText(row.pass_label),
    amount_cad: Number(row.amount_cad) || 0,
    usdc_received: optionalNumber(row.usdc_received),
    currency: filledText(row.currency) || "CAD",
    payment_rail: filledText(row.payment_rail) || "Square",
    status: filledText(row.status) || "pending",
    backed_at: textField(row.backed_at),
  };
}

export function teamBackerProfileHref(backer: Pick<TeamBacker, "backer_id" | "profile_public">): string | null {
  if (!backer.profile_public || !backer.backer_id) return null;
  return `/profiles/${backer.backer_id}`;
}

export function teamBackerRewardLabel(backer: Pick<TeamBacker, "reward_tier" | "pass_label">): string {
  const parts = [backer.reward_tier, backer.pass_label].map((value) => (value ?? "").trim()).filter(Boolean);
  return [...new Set(parts)].join(" · ") || "Pledge";
}

export function teamBackerAmountLabel(backer: Pick<TeamBacker, "amount_cad" | "currency" | "payment_rail" | "usdc_received">): string {
  const cad = formatCad(backer.amount_cad);
  if (isUsdc(backer)) return `${cad}${usdcSuffix(backer.usdc_received)}`;
  if (isSol(backer)) return `${cad} · SOL`;
  return `${cad} · CAD card via Square`;
}

function isUsdc(backer: Pick<TeamBacker, "currency" | "payment_rail">): boolean {
  return backer.currency === "USDC" || backer.payment_rail === "USDC";
}

function isSol(backer: Pick<TeamBacker, "currency" | "payment_rail">): boolean {
  return backer.currency === "SOL" || backer.payment_rail === "SOL";
}

function usdcSuffix(amount: number | null): string {
  if (amount == null || !Number.isFinite(amount)) return " · USDC";
  return ` · ${amount.toLocaleString("en-CA", { maximumFractionDigits: 2 })} USDC`;
}

export function teamBackerStatusLabel(status: string): string {
  return STATUS_LABEL[status.trim().toLowerCase()] ?? (status || "Pending");
}

export function teamBackerDateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { year: "numeric", month: "short", day: "numeric" });
}

export function isLocalStudioPreview(input: { hostname: string; preview: string | null }): boolean {
  const host = input.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  return local && (input.preview === "1" || input.preview === "empty");
}

export function localPreviewMock(input: { localPreview: boolean; preview: string | null }): "filled" | "empty" | null {
  if (!input.localPreview) return null;
  return input.preview === "empty" ? "empty" : "filled";
}

export function localPreviewNote(mock: "filled" | "empty" | null): string {
  if (mock === "empty") return "Local preview of the empty backer list. Live Manage stays closed unless you run the project.";
  if (mock === "filled") return "Local preview with sample backers. Live Manage stays closed unless you run the project.";
  return "";
}
