import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MOCK_TEAM_BACKERS,
  TEAM_BACKERS_EMPTY,
  isLocalStudioPreview,
  teamBackerAmountLabel,
  teamBackerFrom,
  teamBackerProfileHref,
  teamBackerRewardLabel,
  teamBackerStatusLabel,
} from "@/lib/pitch-team-backers";
import { backQrFilename, backQrSvgMarkup, BACK_QR_PNG_SIZE, BACK_QR_QUIET_ZONE } from "@/lib/pitch-qr";
import { pitchQrUrl, pitchShareUrl } from "@/lib/pitch-studio";

describe("team backer list", () => {
  it("maps a safe row and never invents a name", () => {
    expect(teamBackerFrom({
      row_id: "p1",
      backer_id: "u1",
      display_name: "  Maya  ",
      profile_public: true,
      amount_cad: 75,
      currency: "CAD",
      payment_rail: "Square",
      status: "paid",
      backed_at: "2026-12-28T18:04:00.000Z",
    }).display_name).toBe("Maya");
    expect(teamBackerFrom({ display_name: null }).display_name).toBe("Backer");
    expect(teamBackerFrom({ display_name: "maya@example.com" }).display_name).toBe("Backer");
  });

  it("links a public profile and keeps a private backer unlinked", () => {
    expect(teamBackerProfileHref({ backer_id: "u1", profile_public: true })).toBe("/profiles/u1");
    expect(teamBackerProfileHref({ backer_id: "u1", profile_public: false })).toBeNull();
  });

  it("prints reward, amount, rail, and payment status", () => {
    expect(teamBackerRewardLabel({ reward_tier: "Front Row", pass_label: "Backer Pass" })).toBe("Front Row · Backer Pass");
    expect(teamBackerAmountLabel({ amount_cad: 75, currency: "CAD", payment_rail: "Square", usdc_received: null })).toContain("CAD card via Square");
    expect(teamBackerAmountLabel({ amount_cad: 40, currency: "USDC", payment_rail: "USDC", usdc_received: 29.12 })).toContain("USDC");
    expect(teamBackerStatusLabel("paid")).toBe("Paid");
    expect(teamBackerStatusLabel("pending")).toBe("Pending");
    expect(TEAM_BACKERS_EMPTY).toMatch(/No backers yet/);
    expect(MOCK_TEAM_BACKERS).toHaveLength(3);
  });

  it("opens a local preview only on localhost", () => {
    expect(isLocalStudioPreview({ hostname: "localhost", preview: "1" })).toBe(true);
    expect(isLocalStudioPreview({ hostname: "127.0.0.1", preview: "empty" })).toBe(true);
    expect(isLocalStudioPreview({ hostname: "rhozeland.app", preview: "1" })).toBe(false);
    expect(isLocalStudioPreview({ hostname: "localhost", preview: null })).toBe(false);
  });

  it("keeps emails, wallets, and payment ids out of the team backer function", () => {
    const sql = readFileSync("supabase/migrations/20270101180000_pitch_team_backers.sql", "utf8");
    expect(sql).toContain("can_view_pitch_backers");
    expect(sql).toContain("owner', 'manager', 'editor'");
    expect(sql).toContain("has_role(auth.uid(), 'admin'");
    const returned = sql.slice(sql.indexOf("returns table"), sql.indexOf("language plpgsql"));
    expect(returned).not.toMatch(/email/i);
    expect(returned).not.toMatch(/payer_wallet/i);
    expect(returned).not.toMatch(/square_payment_id/i);
    expect(sql).not.toMatch(/pl\.payer_wallet/);
    expect(sql).not.toMatch(/pl\.square_payment_id/);
    expect(sql).toContain("grant execute on function public.pitch_team_backers(uuid) to authenticated, service_role");
    expect(sql).toContain("pitch_safe_backer_name");
    expect(sql).toContain("position('@' in p_display_name)");
  });

  it("masks email-like names in the public backer function too", () => {
    const sql = readFileSync("supabase/migrations/20270101190000_mask_email_backer_names.sql", "utf8");
    expect(sql).toContain("create or replace function public.pitch_public_backers(p_pitch_id uuid)");
    expect(sql).toContain("pitch_safe_backer_name(pr.display_name, pr.username)");
    expect(sql).toContain("position('@' in p_username)");
    expect(sql).not.toMatch(/drop function/i);
    expect(sql).not.toMatch(/drop table/i);
  });
});

describe("scan-to-back QR downloads", () => {
  it("names files after the project slug", () => {
    expect(backQrFilename("cozal-live-run", "png")).toBe("cozal-live-run-back-qr.png");
    expect(backQrFilename("cozal-live-run", "svg")).toBe("cozal-live-run-back-qr.svg");
  });

  it("uses a high-res PNG size and a quiet zone", () => {
    expect(BACK_QR_PNG_SIZE).toBeGreaterThanOrEqual(1024);
    expect(BACK_QR_QUIET_ZONE).toBeGreaterThanOrEqual(4);
  });

  it("encodes the same scan-to-back URL as the on-page QR", async () => {
    const share = pitchShareUrl("cozal-live-run", { hostname: "rhozeland.app", origin: "https://rhozeland.app" });
    const payload = pitchQrUrl(share);
    expect(payload).toBe("https://rhozeland.app/pitch/cozal-live-run?back=1");
    const svg = await backQrSvgMarkup(payload);
    expect(svg).toContain("<svg");
    expect(svg).toContain("viewBox");
    const shareKit = readFileSync("src/components/pitch/ShareKit.tsx", "utf8");
    expect(shareKit).toContain("pitchQrUrl(shareUrl)");
    expect(shareKit).toContain("backQrPngDataUrl(payload)");
    expect(shareKit).toContain("backQrSvgMarkup(payload)");
    expect(shareKit).toContain("Download PNG");
    expect(shareKit).toContain("Download SVG");
    expect(shareKit).toContain('font-display text-2xl leading-tight text-[#231F20]">{row.title}');
  });
});
