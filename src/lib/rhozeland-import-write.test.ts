import { describe, expect, it } from "vitest";
import {
  canRefreshImportedSummary,
  fillDraft,
  importedMilestoneNeedsRefill,
  summaryHash,
} from "../../supabase/functions/_shared/rhozeland-import-write";
import type { MappedImport } from "../../supabase/functions/_shared/rhozeland-import-map";

const imported = "We're making a brand campaign.";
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
  it("refreshes only an unedited draft description", async () => {
    const hash = await summaryHash(imported);
    const cases = [
      { pitch: { status: "draft", summary: imported, imported_summary_hash: hash }, want: true },
      { pitch: { status: "draft", summary: "My own rewrite of the project.", imported_summary_hash: hash }, want: false },
      { pitch: { status: "draft", summary: "  " }, want: true },
      { pitch: { status: "live", summary: mapped.summary, imported_summary_hash: await summaryHash(mapped.summary) }, want: false },
      { pitch: { status: "draft", summary: imported, imported_summary_hash: null }, want: false },
    ];
    for (const item of cases) {
      expect(await canRefreshImportedSummary(item.pitch, mapped)).toBe(item.want);
    }
  });
});

describe("imported milestone refill", () => {
  it("refills a truncated or joined import and leaves a creator edit alone", () => {
    const mapped = {
      title: "Define the Campaign Invitation",
      deliverable: "One six-page PDF presenting an open-invitation campaign concept, Toronto texture references, typography, and proposed audience priorities for client confirmation; includes one revision and concept approval checkpoint.",
    };
    const joined = `${mapped.title}: ${mapped.deliverable}`;
    expect(importedMilestoneNeedsRefill({ title: joined.slice(0, 180), deliverable: "" }, mapped)).toBe(true);
    expect(importedMilestoneNeedsRefill({ title: joined, deliverable: "" }, mapped)).toBe(true);
    expect(importedMilestoneNeedsRefill({ title: mapped.title, deliverable: "" }, mapped)).toBe(true);
    expect(importedMilestoneNeedsRefill({ title: mapped.title, deliverable: mapped.deliverable }, mapped)).toBe(false);
    expect(importedMilestoneNeedsRefill({ title: "My own milestone title", deliverable: "" }, mapped)).toBe(false);
  });
});

describe("fillDraft", () => {
  it("writes a new snapshot only when the draft description is still the last import", async () => {
    const hash = await summaryHash(imported);
    const kept = await refill({ summary: "My own rewrite of the project.", hash });
    const refreshed = await refill({ summary: imported, hash });
    expect(kept.summary).toBeUndefined();
    expect(refreshed.summary).toBe(mapped.summary);
    expect(refreshed.imported_summary_hash).toBe(await summaryHash(mapped.summary));
  });
});

async function refill(draft: { summary: string; hash: string }) {
  const updates: Record<string, unknown>[] = [];
  const pitch = {
    id: "pitch-1",
    status: "draft",
    cover: null,
    summary: draft.summary,
    creator_id: "user-1",
    goal_cad: null,
    imported_summary_hash: draft.hash,
  };
  await fillDraft({ admin: fakeAdmin(pitch, updates) as never, userId: "user-1", pitchId: "pitch-1", mapped });
  return updates[0] ?? {};
}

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
