import { describe, expect, it } from "vitest";
import {
  canRefreshImportedSummary,
  fillDraft,
  summaryHash,
} from "../../supabase/functions/_shared/rhozeland-import-write";
import type { MappedImport } from "../../supabase/functions/_shared/rhozeland-import-map";

const mapped: MappedImport = {
  title: "Rhozeland",
  summary: "The original description from rhozeland.com.",
  cover: null,
  video: null,
  goal_cad: null,
  deadline: "2027-03-31T00:00:00Z",
  milestones: [],
  members: [],
  files: [],
  media: [],
};

describe("imported description refresh", () => {
  it("overwrites a draft description that still matches the last import", async () => {
    const imported = "We're making a brand campaign.";
    const pitch = {
      status: "draft",
      summary: imported,
      imported_summary_hash: await summaryHash(imported),
    };
    expect(await canRefreshImportedSummary(pitch, mapped)).toBe(true);
  });

  it("never overwrites a creator edit", async () => {
    const imported = "We're making a brand campaign.";
    const pitch = {
      status: "draft",
      summary: "My own rewrite of the project.",
      imported_summary_hash: await summaryHash(imported),
    };
    expect(await canRefreshImportedSummary(pitch, mapped)).toBe(false);
  });

  it("fills a blank draft and leaves a live pitch alone", async () => {
    expect(await canRefreshImportedSummary({ status: "draft", summary: "  " }, mapped)).toBe(true);
    expect(await canRefreshImportedSummary({
      status: "live",
      summary: mapped.summary,
      imported_summary_hash: await summaryHash(mapped.summary),
    }, mapped)).toBe(false);
  });

  it("does not overwrite when the last imported hash is missing", async () => {
    expect(await canRefreshImportedSummary({
      status: "draft",
      summary: "We're making a brand campaign.",
      imported_summary_hash: null,
    }, mapped)).toBe(false);
  });
});

describe("fillDraft", () => {
  it("writes the new snapshot description onto an unedited draft", async () => {
    const imported = "We're making a brand campaign.";
    const updates: Record<string, unknown>[] = [];
    const admin = fakeAdmin({
      id: "pitch-1",
      status: "draft",
      cover: null,
      summary: imported,
      creator_id: "user-1",
      goal_cad: null,
      imported_summary_hash: await summaryHash(imported),
    }, updates);

    await fillDraft({ admin: admin as never, userId: "user-1", pitchId: "pitch-1", mapped });
    expect(updates[0]?.summary).toBe(mapped.summary);
    expect(updates[0]?.imported_summary_hash).toBe(await summaryHash(mapped.summary));
  });

  it("keeps a creator edit on refill", async () => {
    const imported = "We're making a brand campaign.";
    const updates: Record<string, unknown>[] = [];
    const admin = fakeAdmin({
      id: "pitch-1",
      status: "draft",
      cover: null,
      summary: "My own rewrite of the project.",
      creator_id: "user-1",
      goal_cad: null,
      imported_summary_hash: await summaryHash(imported),
    }, updates);

    await fillDraft({ admin: admin as never, userId: "user-1", pitchId: "pitch-1", mapped });
    expect(updates[0]?.summary).toBeUndefined();
  });
});

/** Minimal pitches client for fillDraft. Counts stay at 0 so missing pieces can insert. */
function fakeAdmin(pitch: Record<string, unknown>, updates: Record<string, unknown>[]) {
  return {
    from(table: string) {
      let mode: "select" | "count" | "update" = "select";
      const query = {
        select(_columns?: string, options?: { head?: boolean }) {
          mode = options?.head ? "count" : "select";
          return query;
        },
        insert() { return Promise.resolve({ error: null }); },
        update(patch: Record<string, unknown>) {
          if (table === "pitches") updates.push(patch);
          mode = "update";
          return query;
        },
        eq() {
          // Updates are awaited at eq(). Counts are awaited on the query itself.
          if (mode === "update") return Promise.resolve({ error: null });
          return query;
        },
        maybeSingle: async () => ({ data: table === "pitches" ? pitch : null, error: null }),
        then(resolve: (value: { count: number; error: null }) => unknown) {
          return Promise.resolve({ count: 0, error: null }).then(resolve);
        },
      };
      return query;
    },
  };
}
