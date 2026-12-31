import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { dealContentFor, dealFaqFor, LIVE_DEAL_FAQ } from "@/lib/deal-room";
import {
  BACKING_CLOSED_COPY,
  BACKING_OPEN_COPY,
  pitchBackingOpen,
  shareKitAnnouncement,
  shareKitBackingLine,
  shareKitQrAlt,
} from "@/lib/pitch-seller";
import { transferredFromRhozeland } from "@/pages/AccountPage";
import type { PitchRow } from "@/lib/pitch-db";

const draftPitch = {
  id: "805f922a-0000-4000-8000-000000000001",
  creator_id: "creator",
  slug: "rhozeland-01de",
  title: "Rhozeland",
  summary: "A draft from rhozeland.com",
  cover: null,
  goal_cad: 0,
  deadline: "2027-03-31T00:00:00Z",
  rewards: [],
  tokenize_interest: false,
  status: "draft",
  is_demo: false,
  created_at: "2026-12-30T00:00:00Z",
  published_at: null,
  creator_name: null,
  rhozeland_seller: false,
} as PitchRow;

const liveOpenPitch = {
  ...draftPitch,
  status: "live",
  goal_cad: 25000,
  rhozeland_seller: true,
  slug: "cozal-live-run",
} as PitchRow;

describe("closed backing copy", () => {
  it("treats a draft, a missing goal, and a pitch that is not a seller as closed", () => {
    expect(pitchBackingOpen(draftPitch)).toBe(false);
    expect(pitchBackingOpen({ ...liveOpenPitch, goal_cad: 0 })).toBe(false);
    expect(pitchBackingOpen({ ...liveOpenPitch, rhozeland_seller: false })).toBe(false);
    expect(pitchBackingOpen(liveOpenPitch)).toBe(true);
  });

  it("keeps live share-kit copy and uses neutral copy when backing is closed", () => {
    expect(shareKitBackingLine(true)).toBe(BACKING_OPEN_COPY);
    expect(shareKitBackingLine(false)).toBe(BACKING_CLOSED_COPY);
    expect(shareKitAnnouncement("Cozal", "https://rhozeland.app/pitch/cozal", true)).toBe(
      "Cozal is open for backing in Canadian dollars on Rhoze. https://rhozeland.app/pitch/cozal",
    );
    expect(shareKitAnnouncement("Rhozeland", "https://rhozeland.app/pitch/draft", false)).toBe(
      "Rhozeland is not open for backing yet. https://rhozeland.app/pitch/draft",
    );
    expect(shareKitQrAlt(true)).toBe("QR code to scan and back this pitch");
    expect(shareKitQrAlt(false)).toBe("QR code to open this pitch");
  });

  it("keeps the live deal-room FAQ and hides pledge, refund, and invoice answers when backing is closed", () => {
    expect(dealFaqFor(true)).toEqual(LIVE_DEAL_FAQ);
    expect(dealContentFor(liveOpenPitch).faq).toEqual(LIVE_DEAL_FAQ);
    // A live pitch that is not taking pledges still keeps the live FAQ wording.
    expect(dealContentFor({ ...liveOpenPitch, rhozeland_seller: false, slug: "solstalgia-mall" }).faq).toEqual(LIVE_DEAL_FAQ);
    const closed = dealContentFor(draftPitch);
    expect(closed.faq).toEqual(dealFaqFor(false));
    const blob = JSON.stringify(closed.faq);
    expect(blob).toContain(BACKING_CLOSED_COPY);
    expect(blob).not.toMatch(/pledge|refund|invoice/i);
    expect(closed.fans.refund_note).toBe(BACKING_CLOSED_COPY);
  });
});

describe("transferred projects", () => {
  it("lists only pitches imported from rhozeland.com", () => {
    const rows = [
      { id: "1", title: "Solstalgia Mall", cover: null, status: "live", slug: "solstalgia-mall", imported_from: null },
      { id: "2", title: "Imported draft", cover: null, status: "draft", slug: "rhozeland-01de", imported_from: "rhozeland" },
      { id: "3", title: "Other import", cover: null, status: "draft", slug: "other", imported_from: "elsewhere" },
    ];
    expect(transferredFromRhozeland(rows).map((row) => row.id)).toEqual(["2"]);
  });
});
