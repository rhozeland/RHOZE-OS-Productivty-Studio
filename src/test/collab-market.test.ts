import { describe, expect, it } from "vitest";
import {
  classifyCollabListing,
  collabListingInsert,
  collabRecency,
  compensationLabel,
  exchangeTerms,
  listingTypeFor,
  missingCollabBoardRpc,
  parseCollabBoardRow,
  toCollabCard,
} from "@/lib/collab-market";

describe("Collab board classification", () => {
  it("keeps an explicit category ahead of the listing type", () => {
    expect(classifyCollabListing({
      category: "collab_brand",
      tags: ["collab:jobs"],
      listing_type: "service",
    })).toBe("brand");
  });

  it("reads a collab tag when the category is still a shop value", () => {
    expect(classifyCollabListing({
      category: "design",
      tags: ["Collab:Partners"],
      listing_type: "service",
    })).toBe("partners");
  });

  it("files older rows from the listing type, and leaves products off the board", () => {
    expect(classifyCollabListing({ category: "audio", tags: [], listing_type: "service" })).toBe("jobs");
    expect(classifyCollabListing({ category: "video", tags: null, listing_type: "collaboration" })).toBe("creative");
    expect(classifyCollabListing({ category: "talent", tags: [], listing_type: "project_request" })).toBe("looking");
    expect(classifyCollabListing({ category: "design", tags: [], listing_type: "digital_product" })).toBeNull();
    expect(classifyCollabListing({ category: "design", tags: ["brand"], listing_type: "service" })).toBe("brand");
  });
});

describe("Collab terms", () => {
  it("prints a budget and exchange note, and hides contact details", () => {
    expect(compensationLabel(1500, "CAD", "Rev share after costs")).toMatch(/1,500/);
    expect(compensationLabel(1500, "CAD", "Rev share after costs")).toContain("Rev share after costs");
    expect(compensationLabel(null, "CAD", "Trade for a feature")).toBe("Trade for a feature");
    expect(compensationLabel(0, "USD", null)).toBeNull();
    expect(exchangeTerms("book me at ada@rhozeland.com")).toBeNull();
    expect(exchangeTerms("https://rhozeland.com/deck")).toBeNull();
    expect(exchangeTerms("Call 416-555-0199")).toBeNull();
  });

  it("marks a listing live for two weeks, then drops the pulse", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    expect(collabRecency("2026-12-18T11:30:00Z", now)).toEqual({ label: "30m ago", live: true });
    expect(collabRecency("2026-11-01T12:00:00Z", now).live).toBe(false);
  });
});

describe("Collab posts", () => {
  it("maps an offer and a search onto the existing listing types", () => {
    expect(listingTypeFor("jobs", "offering")).toBe("service");
    expect(listingTypeFor("jobs", "looking")).toBe("project_request");
    expect(listingTypeFor("creative", "offering")).toBe("collaboration");
    expect(listingTypeFor("looking", "looking")).toBe("project_request");
  });

  it("rejects a thin post and stores a real one on marketplace_listings", () => {
    expect(collabListingInsert({
      userId: "user-1",
      category: "creative",
      intent: "offering",
      title: "Hi",
      summary: "Too short",
      price: null,
      currency: "CAD",
      exchange: "",
    }).ok).toBe(false);

    const saved = collabListingInsert({
      userId: "user-1",
      category: "looking",
      intent: "looking",
      title: "Editor for a short doc",
      summary: "Three weeks, remote, first cut in week two.",
      price: 2000,
      currency: "cad",
      exchange: "Half on start",
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.row.category).toBe("collab_looking");
    expect(saved.row.listing_type).toBe("project_request");
    expect(saved.row.currency).toBe("CAD");
    expect(saved.row.tags).toEqual(["rhoze-collab", "collab:looking"]);
    expect(saved.row.contact_info).toBe("Half on start");
    expect(saved.row.is_active).toBe(true);
  });
});

describe("Collab board rows", () => {
  it("drops blocked copy and keeps a readable card", () => {
    expect(toCollabCard({
      id: "1",
      user_id: "u",
      title: "Night Market set",
      description: "A live set.",
      category: "collab_creative",
      tags: [],
      price: null,
      currency: "CAD",
      listing_type: "collaboration",
      terms: null,
      created_at: "2026-12-18T00:00:00Z",
      updated_at: "2026-12-18T00:00:00Z",
      cover_url: null,
      poster_name: "Ada",
      poster_avatar: null,
    })).toBeNull();

    const card = toCollabCard({
      id: "2",
      user_id: "u2",
      title: "Mix engineer for an EP",
      description: "Four songs, notes back in a week.",
      category: "audio",
      tags: [],
      price: "800",
      currency: "CAD",
      listing_type: "service",
      terms: null,
      created_at: "2026-12-17T00:00:00Z",
      updated_at: "2026-12-18T00:00:00Z",
      cover_url: null,
      poster_name: "",
      poster_avatar: null,
    });
    expect(card?.category).toBe("jobs");
    expect(card?.posterName).toBe("Member");
    expect(card?.terms).toMatch(/800/);
    expect(card?.stamp).toBe("2026-12-18T00:00:00Z");
  });

  it("parses a board row and recognises a missing function", () => {
    const row = parseCollabBoardRow({
      id: "3",
      user_id: "u3",
      title: "Brand film",
      category: "collab_brand",
      listing_type: "collaboration",
      price: 500,
      created_at: "2026-12-01T00:00:00Z",
    });
    expect(row?.title).toBe("Brand film");
    expect(parseCollabBoardRow({ title: "No id" })).toBeNull();
    expect(missingCollabBoardRpc({ code: "PGRST202", message: "Could not find the function public.collab_board" })).toBe(true);
    expect(missingCollabBoardRpc({ message: "permission denied" })).toBe(false);
  });
});
