import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadFeedNetwork, loadPersonalFeed, feedAuthors, mergeFeedItems, type FeedNetwork, type PersonalFeedItem } from "./personal-feed";

const { db, reads } = vi.hoisted(() => ({ db: {} as Record<string, any[]>, reads: [] as any[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => {
  const filters: ((row: any) => boolean)[] = [];
  let start = 0, end = Infinity;
  const call = { table, filters: [] as any[] }; reads.push(call);
  const query: any = {
    select: () => query,
    eq: (key: string, value: any) => { filters.push((r) => r[key] === value); call.filters.push([key, value]); return query; },
    in: (key: string, value: any[]) => { filters.push((r) => value.includes(r[key])); return query; },
    is: (key: string, value: any) => { filters.push((r) => (r[key] ?? null) === value); return query; },
    order: () => query,
    or: () => query,
    limit: (n: number) => { end = n - 1; return query; },
    range: (a: number, b: number) => { start = a; end = b; return query; },
    then: (resolve: any) => resolve({ data: (db[table] ?? []).filter((row) => filters.every((f) => f(row))).slice(start, end + 1), error: null }),
  };
  return query;
} } }));
const network: FeedNetwork = { following: ["artist-a"], supporting: ["artist-b"], pitchIds: ["pitch-b"], followedPitchIds: [], supportedPitchIds: ["pitch-b"], projectIds: ["release-b"], profiles: [] };
const item = (id: string, at: string): PersonalFeedItem => ({ id, rowId: id, at, authorId: "artist-a", title: id, type: "work", body: null, href: "/", media: null, image: null, mediaType: null, following: true, supporting: false });
beforeEach(() => { Object.keys(db).forEach((key) => delete db[key]); reads.length = 0; });

describe("Personal Feed", () => {
  it("uses only followed and supported authors, and isolates the two filters", () => {
    expect(feedAuthors(network, "all")).toEqual(["artist-a", "artist-b"]);
    expect(feedAuthors(network, "following")).toEqual(["artist-a"]);
    expect(feedAuthors(network, "supporting")).toEqual(["artist-b"]);
  });
  it("shows followed and supported works but never unrelated or archived works", async () => {
    db.works = ["artist-a", "artist-b", "stranger"].map((user_id, i) => ({ id: `${i}`, user_id, title: user_id, kind: "photo", created_at: "2026-12-21T00:00:00Z", archived_at: null }));
    db.works.push({ ...db.works[0], id: "archived", archived_at: "2026-12-22" });
    const page = await loadPersonalFeed(network, "all", "works");
    expect(page.items.map((r) => r.authorId).sort()).toEqual(["artist-a", "artist-b"]);
    expect(page.items.find((r) => r.authorId === "artist-b")?.supporting).toBe(true);
  });
  it("includes project updates but excludes private stories and unrelated pitches", async () => {
    db.pitches = [{ id: "pitch-b", creator_id: "artist-b", title: "Supported pitch", slug: "supported" }, { id: "stranger", creator_id: "stranger" }];
    db.pitch_updates = [{ id: "u1", pitch_id: "pitch-b", creator_id: "artist-b", audience: "public", body: "Recording", created_at: "2026-12-22T00:00:00Z" }, { id: "u2", pitch_id: "stranger", audience: "public" }, { id: "u3", pitch_id: "pitch-b", audience: "holders" }];
    db.projects = [{ id: "release-b", user_id: "artist-b", title: "Release", is_public: true, public_slug: "release" }];
    db.project_story_updates = [true, false].map((is_public, i) => ({ id: `s${i}`, project_id: "release-b", user_id: "artist-b", title: "Journal", is_public, created_at: "2026-12-21T00:00:00Z" }));
    const page = await loadPersonalFeed(network, "supporting", "updates");
    expect(page.items.map((r) => r.id)).toEqual(["pitch-update-u1", "story-s0"]);
    expect(page.items[0].href).toBe("/pitch/supported");
  });
  it("does not duplicate a linked work through the public flow table", async () => {
    db.flow_items = [{ id: "flow", user_id: "artist-a", work_id: "hidden-work", created_at: "2026-12-21T00:00:00Z" }];
    expect((await loadPersonalFeed(network, "following", "works")).items).toEqual([]);
  });
  it("loads backer-only updates only for a paid supported pitch and never holder updates", async () => {
    db.pitches = [{ id: "pitch-b", creator_id: "artist-b", title: "Supported" }];
    db.pitch_updates = ["backers", "holders"].map((audience) => ({ id: audience, pitch_id: "pitch-b", creator_id: "artist-b", audience, created_at: "2026-12-21" }));
    expect((await loadPersonalFeed(network, "supporting", "updates")).items.map((r) => r.id)).toEqual(["pitch-update-backers"]);
    const unpaid = { ...network, supporting: [], supportedPitchIds: [], following: ["artist-b"] };
    expect((await loadPersonalFeed(unpaid, "following", "updates")).items).toEqual([]);
  });
  it("keeps a pitch both followed and supported in both relationship filters", async () => {
    db.follows = [];
    db.pitch_follows = [{ user_id: "viewer", pitch_id: "pitch-b" }];
    db.pledges = [{ id: "paid", backer_id: "viewer", pitch_id: "pitch-b", status: "paid" }];
    db.pitches = [{ id: "pitch-b", creator_id: "artist-b" }];
    const result = await loadFeedNetwork("viewer");
    expect(result.following).toEqual(["artist-b"]);
    expect(result.supporting).toEqual(["artist-b"]);
    expect(result.followedPitchIds).toEqual(["pitch-b"]);
  });
  it("sorts across sources newest-first, deduplicates and respects the pagination cursor", () => {
    const a = item("a", "2026-12-20"), b = item("b", "2026-12-21"), c = item("c", "2026-12-21");
    expect(mergeFeedItems([a, b, c, b]).map((r) => r.id)).toEqual(["c", "b", "a"]);
    expect(mergeFeedItems([a, b, c], { at: "2026-12-21", rowId: "c" }).map((r) => r.id)).toEqual(["b", "a"]);
  });
  it("returns a cursor rather than silently stopping at the first 20 posts", async () => {
    db.works = Array.from({ length: 21 }, (_, i) => ({ id: `${i}`.padStart(2, "0"), user_id: "artist-a", created_at: "2026-12-21", kind: "photo" }));
    const page = await loadPersonalFeed(network, "following", "works");
    expect(page.items).toHaveLength(20);
    expect(page.next).toEqual({ at: "2026-12-21", rowId: "01" });
  });
  it("maps active subscription profile ids to creators and ignores pending payments", async () => {
    db.profiles = [{ id: "viewer-profile", user_id: "viewer" }, { id: "creator-profile", user_id: "artist-b" }];
    db.creator_subscriptions = [{ id: "sub", subscriber_id: "viewer-profile", creator_id: "creator-profile", status: "active" }, { id: "cancelled", subscriber_id: "viewer-profile", creator_id: "other", status: "cancelled" }];
    db.pledges = [{ id: "pending", backer_id: "viewer", pitch_id: "stranger", status: "pending" }];
    const result = await loadFeedNetwork("viewer");
    expect(result.supporting).toEqual(["artist-b"]);
    expect(result.pitchIds).toEqual([]);
    expect(reads.find((r) => r.table === "creator_subscriptions")?.filters).toContainEqual(["subscriber_id", "viewer-profile"]);
  });
  it("keeps an empty network empty without querying global works", async () => {
    const empty = { ...network, following: [], supporting: [], pitchIds: [], followedPitchIds: [], supportedPitchIds: [], projectIds: [] };
    expect((await loadPersonalFeed(empty, "all", "all")).items).toEqual([]);
    expect(reads.some((r) => r.table === "works" || r.table === "flow_items")).toBe(false);
  });
});