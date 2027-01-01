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
  mockBacker("mock-1", "11111111-1111-4111-8111-111111111111", "Maya Chen", true, "Front Row", "Backer Pass", 75, null, "CAD", "Square", "paid", "2026-12-28T18:04:00.000Z"),
  mockBacker("mock-2", "22222222-2222-4222-8222-222222222222", "Jordan Hale", true, "Live Session", null, 40, 29.12, "USDC", "USDC", "paid", "2026-12-29T02:11:00.000Z"),
  mockBacker("mock-3", "33333333-3333-4333-8333-333333333301", "Backer", false, "Thank-you note", null, 20, null, "CAD", "Square", "pending", "2026-12-30T15:40:00.000Z"),
];

function mockBacker(
  row_id: string,
  backer_id: string,
  display_name: string,
  profile_public: boolean,
  reward_tier: string | null,
  pass_label: string | null,
  amount_cad: number,
  usdc_received: number | null,
  currency: string,
  payment_rail: string,
  status: string,
  backed_at: string,
): TeamBacker {
  return { row_id, backer_id, display_name, avatar_url: null, profile_public, reward_tier, pass_label, amount_cad, usdc_received, currency, payment_rail, status, backed_at };
}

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

export function isLocalStudioPreview(hostname: string, preview: string | null): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const local = host === "localhost" || host === "127.0.0.1" || host === "::1";
  return local && (preview === "1" || preview === "empty");
}

export function localPreviewMock(localPreview: boolean, preview: string | null): "filled" | "empty" | null {
  if (!localPreview) return null;
  return preview === "empty" ? "empty" : "filled";
}

export function localPreviewNote(mock: "filled" | "empty" | null): string {
  if (mock === "empty") return "Local preview of the empty backer list. Live Manage stays closed unless you run the project.";
  if (mock === "filled") return "Local preview with sample backers. Live Manage stays closed unless you run the project.";
  return "";
}
