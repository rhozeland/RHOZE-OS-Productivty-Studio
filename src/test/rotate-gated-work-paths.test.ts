import { describe, it, expect } from "vitest";
import {
  planRotation,
  rotateGatedFiles,
  rotatedPath,
} from "../../scripts/rotate-gated-work-paths.mjs";

/**
 * The one-time rotation behind PR review P1: signed links to gated files
 * can't be revoked, so every gated file created before the cutoff moves to a
 * new path. A work must never be left pointing at a deleted file, a failure
 * must leave the old file in place and be reported, and a rerun must finish
 * what an earlier run left without moving anything twice.
 */

type Work = { id: string; user_id: string; gating: Record<string, unknown> | null };

const BEFORE = new Date("2026-12-10T00:00:00Z");
const OLD = "2026-12-01T00:00:00Z"; // created before the cutoff
const RECENT = "2026-12-11T00:00:00Z"; // created after it, like the script's copies

const work = (id: string, userId: string, gatedPath: string | null): Work => ({
  id,
  user_id: userId,
  gating: gatedPath ? { enabled: true, min_tokens: 1, gated_path: gatedPath } : null,
});

// In-memory stand-in for the gated-works bucket and the works table, with the
// same contract as the script's supabaseStore.
function fakeStore(
  works: Work[],
  files: Record<string, string | null>,
  options: {
    failCopy?: string[];
    failRemoveOnce?: string[];
    failRepoint?: string[];
    // Simulates a creator re-saving a work between the listing and the update.
    changeAfterList?: { id: string; gating: Record<string, unknown> };
  } = {},
) {
  const rows = structuredClone(works);
  const stored = new Map(Object.entries(files));
  const failRemoveOnce = new Set(options.failRemoveOnce);
  const copies: string[] = [];
  const store = {
    async listFiles() {
      return [...stored].map(([path, createdAt]) => ({ path, createdAt }));
    },
    async listGatedWorks() {
      const listed = structuredClone(rows.filter((w) => w.gating?.gated_path));
      const change = options.changeAfterList;
      if (change) rows.find((w) => w.id === change.id)!.gating = change.gating;
      return listed;
    },
    async copyFile(from: string, to: string) {
      if (options.failCopy?.includes(from) || !stored.has(from)) {
        return { error: { message: "Object not found" } };
      }
      stored.set(to, RECENT);
      copies.push(to);
      return { error: null };
    },
    async removeFile(path: string) {
      if (failRemoveOnce.delete(path)) return { error: { message: "remove failed" } };
      stored.delete(path);
      return { error: null };
    },
    async repointWork(workId: string, oldPath: string, newPath: string) {
      const row = rows.find((w) => w.id === workId)!;
      if (options.failRepoint?.includes(workId)) {
        return { status: "failed", error: { message: "update refused" } };
      }
      if (row.gating?.gated_path !== oldPath) return { status: "elsewhere" };
      row.gating = { ...row.gating, gated_path: newPath };
      return { status: "moved" };
    },
  };
  const gatingOf = (id: string) => rows.find((w) => w.id === id)!.gating;
  const pathOf = (id: string) => gatingOf(id)?.gated_path;
  const paths = () => [...stored.keys()].sort();
  const setPath = (id: string, path: string) => {
    rows.find((w) => w.id === id)!.gating!.gated_path = path;
  };
  return { store, paths, pathOf, gatingOf, setPath, copies };
}

const run = (store: ReturnType<typeof fakeStore>["store"], apply = true) =>
  rotateGatedFiles({ store, before: BEFORE, apply });

describe("rotatedPath", () => {
  it("puts the file in the owner's folder under a name derived from the old path", () => {
    const path = rotatedPath("creator-1", "creator-1/work-1-123.mp3");

    expect(path).toMatch(/^creator-1\/[0-9a-f]{32}\.mp3$/);
    expect(rotatedPath("creator-1", "creator-1/work-1-123.mp3")).toBe(path);
    expect(rotatedPath("creator-1", "creator-1/work-1-456.mp3")).not.toBe(path);
    expect(rotatedPath("creator-2", "creator-1/work-1-123.mp3")).toMatch(/^creator-2\//);
  });

  it("handles a file without an extension, and one at the bucket root", () => {
    expect(rotatedPath("creator-1", "legacy/no-extension")).toMatch(/^creator-1\/[0-9a-f]{32}$/);
    expect(rotatedPath("", "root.png")).toMatch(/^[0-9a-f]{32}\.png$/);
  });
});

describe("rotateGatedFiles", () => {
  it("changes nothing on a dry run", async () => {
    const { store, paths, pathOf } = fakeStore(
      [work("w1", "creator-1", "creator-1/w1.mp3")],
      { "creator-1/w1.mp3": OLD },
    );
    const lines: string[] = [];

    const summary = await rotateGatedFiles({ store, before: BEFORE, log: (l) => lines.push(l) });

    expect(summary).toEqual({ files: 1, moved: 0, repaired: 0, missing: [], failures: [] });
    expect(lines).toEqual(["would move creator-1/w1.mp3 (used by 1 work(s))"]);
    expect(pathOf("w1")).toBe("creator-1/w1.mp3");
    expect(paths()).toEqual(["creator-1/w1.mp3"]);
  });

  it("moves files created before the cutoff, repoints their works, and leaves newer files alone", async () => {
    const { store, paths, pathOf, gatingOf } = fakeStore(
      [
        work("w1", "creator-1", "creator-1/w1.mp3"),
        work("w2", "creator-2", "creator-2/w2.png"),
        work("w3", "creator-2", "creator-2/new.png"),
      ],
      { "creator-1/w1.mp3": OLD, "creator-2/w2.png": OLD, "creator-2/new.png": RECENT },
    );

    const summary = await run(store);

    const w1 = rotatedPath("creator-1", "creator-1/w1.mp3");
    const w2 = rotatedPath("creator-2", "creator-2/w2.png");
    expect(summary).toMatchObject({ files: 2, moved: 2, failures: [] });
    expect(pathOf("w1")).toBe(w1);
    expect(pathOf("w2")).toBe(w2);
    expect(pathOf("w3")).toBe("creator-2/new.png");
    expect(gatingOf("w1")).toMatchObject({ enabled: true, min_tokens: 1 });
    expect(paths()).toEqual([w1, w2, "creator-2/new.png"].sort());
  });

  it("moves a file no work uses within its folder, so old links die and the upload is kept", async () => {
    const { store, paths } = fakeStore([], { "creator-1/replaced-upload.mp3": OLD });

    const summary = await run(store);

    expect(summary).toMatchObject({ files: 1, moved: 1, failures: [] });
    expect(paths()).toEqual([rotatedPath("creator-1", "creator-1/replaced-upload.mp3")]);
  });

  it("moves a file shared by two of one owner's works once", async () => {
    const { store, paths, pathOf, copies } = fakeStore(
      [work("w1", "creator-1", "creator-1/shared.mp3"), work("w2", "creator-1", "creator-1/shared.mp3")],
      { "creator-1/shared.mp3": OLD },
    );

    await run(store);

    const moved = rotatedPath("creator-1", "creator-1/shared.mp3");
    expect(copies).toEqual([moved]);
    expect(pathOf("w1")).toBe(moved);
    expect(pathOf("w2")).toBe(moved);
    expect(paths()).toEqual([moved]);
  });

  it("gives each owner of a shared file their own copy, then deletes the old file", async () => {
    const { store, paths, pathOf } = fakeStore(
      [work("w1", "creator-1", "legacy/shared.mp3"), work("w2", "creator-2", "legacy/shared.mp3")],
      { "legacy/shared.mp3": OLD },
    );

    const summary = await run(store);

    const forOne = rotatedPath("creator-1", "legacy/shared.mp3");
    const forTwo = rotatedPath("creator-2", "legacy/shared.mp3");
    expect(summary).toMatchObject({ moved: 1, failures: [] });
    expect(pathOf("w1")).toBe(forOne);
    expect(pathOf("w2")).toBe(forTwo);
    expect(paths()).toEqual([forOne, forTwo].sort());
  });

  it("keeps a shared file while one owner's work still uses it, and still moves the other owner", async () => {
    const { store, paths, pathOf } = fakeStore(
      [work("w1", "creator-1", "legacy/shared.mp3"), work("w2", "creator-2", "legacy/shared.mp3")],
      { "legacy/shared.mp3": OLD },
      { failRepoint: ["w1"] },
    );

    const summary = await run(store);

    expect(summary.failures).toEqual([
      { path: "legacy/shared.mp3", step: "repoint", message: "update refused" },
    ]);
    expect(pathOf("w1")).toBe("legacy/shared.mp3");
    expect(pathOf("w2")).toBe(rotatedPath("creator-2", "legacy/shared.mp3"));
    // w1 still needs the old file; its unused copy was dropped.
    expect(paths()).toEqual(["legacy/shared.mp3", rotatedPath("creator-2", "legacy/shared.mp3")].sort());
  });

  it("leaves a work on its old file when the copy fails", async () => {
    const { store, paths, pathOf } = fakeStore(
      [work("w1", "creator-1", "creator-1/w1.mp3")],
      { "creator-1/w1.mp3": OLD },
      { failCopy: ["creator-1/w1.mp3"] },
    );

    const summary = await run(store);

    expect(summary.failures).toEqual([
      { path: "creator-1/w1.mp3", step: "copy", message: "Object not found" },
    ]);
    expect(pathOf("w1")).toBe("creator-1/w1.mp3");
    expect(paths()).toEqual(["creator-1/w1.mp3"]);
  });

  it("still deletes the old file when its work moved to a different file meanwhile", async () => {
    const reuploaded = { enabled: true, min_tokens: 5, gated_path: "creator-1/reuploaded.mp3" };
    const { store, paths, gatingOf } = fakeStore(
      [work("w1", "creator-1", "creator-1/w1.mp3")],
      { "creator-1/w1.mp3": OLD, "creator-1/reuploaded.mp3": RECENT },
      { changeAfterList: { id: "w1", gating: reuploaded } },
    );

    const summary = await run(store);

    expect(summary).toMatchObject({ moved: 1, failures: [] });
    expect(gatingOf("w1")).toEqual(reuploaded);
    // Nothing uses the old file any more, and the unused copy is dropped.
    expect(paths()).toEqual(["creator-1/reuploaded.mp3"]);
  });

  it("does nothing on a second run once everything moved", async () => {
    const { store, paths, copies } = fakeStore(
      [work("w1", "creator-1", "creator-1/w1.mp3")],
      { "creator-1/w1.mp3": OLD, "creator-1/orphan.mp3": OLD },
    );
    await run(store);
    const after = paths();

    const second = await run(store);

    expect(second).toEqual({ files: 0, moved: 0, repaired: 0, missing: [], failures: [] });
    expect(paths()).toEqual(after);
    expect(copies).toHaveLength(2);
  });

  it("finishes an old file a previous run couldn't delete", async () => {
    const { store, paths, pathOf, copies } = fakeStore(
      [work("w1", "creator-1", "creator-1/w1.mp3")],
      { "creator-1/w1.mp3": OLD },
      { failRemoveOnce: ["creator-1/w1.mp3"] },
    );
    const moved = rotatedPath("creator-1", "creator-1/w1.mp3");

    const first = await run(store);
    expect(first.failures).toEqual([
      { path: "creator-1/w1.mp3", step: "delete", message: "remove failed" },
    ]);
    expect(pathOf("w1")).toBe(moved);

    const second = await run(store);
    expect(second).toMatchObject({ files: 1, moved: 1, failures: [] });
    expect(paths()).toEqual([moved]);
    expect(copies).toEqual([moved]);
  });

  it("finishes a shared file a previous run couldn't delete, without copying it again", async () => {
    const { store, paths, pathOf, copies } = fakeStore(
      [work("w1", "creator-1", "legacy/shared.mp3"), work("w2", "creator-2", "legacy/shared.mp3")],
      { "legacy/shared.mp3": OLD },
      { failRemoveOnce: ["legacy/shared.mp3"] },
    );
    const forOne = rotatedPath("creator-1", "legacy/shared.mp3");
    const forTwo = rotatedPath("creator-2", "legacy/shared.mp3");

    const first = await run(store);
    expect(first.failures).toEqual([
      { path: "legacy/shared.mp3", step: "delete", message: "remove failed" },
    ]);

    const second = await run(store);
    expect(second).toMatchObject({ files: 1, moved: 1, failures: [] });
    expect(pathOf("w1")).toBe(forOne);
    expect(pathOf("w2")).toBe(forTwo);
    expect(copies).toEqual([forOne, forTwo]);
    expect(paths()).toEqual([forOne, forTwo].sort());
  });

  it("treats a file without a creation time as old", async () => {
    const { store, paths } = fakeStore([], { "creator-1/unknown-age.mp3": null });

    const summary = await run(store);

    expect(summary).toMatchObject({ files: 1, moved: 1, failures: [] });
    expect(paths()).toEqual([rotatedPath("creator-1", "creator-1/unknown-age.mp3")]);
  });

  it("repairs a work that was pointed back at a moved file", async () => {
    const { store, pathOf, setPath, copies } = fakeStore(
      [work("w1", "creator-1", "creator-1/w1.mp3")],
      { "creator-1/w1.mp3": OLD },
    );
    await run(store);
    // A creator saves an editor opened before the move, restoring the old path.
    setPath("w1", "creator-1/w1.mp3");

    const summary = await run(store);

    expect(summary).toMatchObject({ repaired: 1, missing: [], failures: [] });
    expect(pathOf("w1")).toBe(rotatedPath("creator-1", "creator-1/w1.mp3"));
    expect(copies).toHaveLength(1);
  });

  it("reports works that point at a missing file it can't repair", async () => {
    const { store, pathOf } = fakeStore([work("w1", "creator-1", "creator-1/never-uploaded.mp3")], {});

    const summary = await run(store);

    expect(summary.missing).toEqual([{ workId: "w1", path: "creator-1/never-uploaded.mp3" }]);
    expect(summary.failures).toEqual([]);
    expect(pathOf("w1")).toBe("creator-1/never-uploaded.mp3");
  });
});

describe("planRotation", () => {
  it("ignores works without a gated file", () => {
    const plan = planRotation({
      files: [{ path: "creator-1/w3.mp3", createdAt: OLD }],
      works: [
        work("w1", "creator-1", null),
        { id: "w2", user_id: "creator-1", gating: { enabled: true } },
        work("w3", "creator-1", "creator-1/w3.mp3"),
      ],
      before: BEFORE,
    });

    expect(plan.toMove).toEqual(["creator-1/w3.mp3"]);
    expect([...plan.usedBy.keys()]).toEqual(["creator-1/w3.mp3"]);
    expect(plan.missing).toEqual([]);
  });
});
