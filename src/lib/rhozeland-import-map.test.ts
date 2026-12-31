import { describe, expect, it } from "vitest";
import { goalFrom, mapHandoffImport, mergeImportFiles } from "../../supabase/functions/_shared/rhozeland-import-map";

const snapshot = {
  source_ref: "rel-1",
  project: {
    title: "Rhozeland",
    summary: "We're making a brand campaign for Rhozeland, a Toronto creative studio.",
    cover_url: "https://rhozeland.com/cover.jpg",
    video_url: "https://rhozeland.com/film.mp4",
  },
  pitch: { goal_cad: null, deadline_at: "2027-03-31" },
  roadmap: [
    { title: "Concept", deliverable: "Mood boards", due_on: "2027-01-10", status: "planned" },
    { title: "Shoot", due_on: "2027-02-01", status: "in_progress", percent: 20 },
    { title: "Edit", due_on: "2027-03-01", status: "planned" },
    { title: "Launch", due_on: "2027-03-31", status: "planned" },
  ],
  team: [{ name: "Rhozeland", role: "Creative house" }],
  roles: [{ name: "Model" }, { name: "Photographer" }],
  files: [{ id: "f1", name: "brief.pdf", kind: "pdf" }],
};

describe("rhozeland import mapping", () => {
  it("keeps the creator's original description and does not invent a CA$1 goal", () => {
    const mapped = mapHandoffImport(snapshot, {});
    expect(mapped.summary).toBe("We're making a brand campaign for Rhozeland, a Toronto creative studio.");
    expect(mapped.goal_cad).toBeNull();
    expect(goalFrom({ pitch: { goal_cad: 0 } })).toBeNull();
    expect(goalFrom({ pitch: { goal_cad: 5000 } })).toBe(5000);
  });

  it("maps cover, video, four roadmap milestones, open roles, and files", () => {
    const mapped = mapHandoffImport(snapshot, {
      files: [{ id: "f1", name: "brief.pdf", kind: "pdf", url: "https://files.example/brief.pdf", size: 1200 }],
      project: { cover_url: "https://rhozeland.com/cover.jpg" },
    });
    expect(mapped.cover).toBe("https://rhozeland.com/cover.jpg");
    expect(mapped.video).toBe("https://rhozeland.com/film.mp4");
    expect(mapped.milestones).toHaveLength(4);
    expect(mapped.milestones[1]?.percent_of_goal).toBe(20);
    expect(mapped.milestones[1]?.status).toBe("in_progress");
    expect(mapped.members.map((row) => row.display_name)).toEqual(["Rhozeland", "Model", "Photographer"]);
    expect(mapped.milestones[0]?.title).toBe("Concept");
    expect(mapped.milestones[0]?.deliverable).toBe("Mood boards");
    expect(mapped.files[0]?.url).toBe("https://files.example/brief.pdf");
    expect(mapped.media.some((item) => item.kind === "video")).toBe(true);
  });

  it("uses a video cover when the project cover is a film", () => {
    const mapped = mapHandoffImport({
      project: { title: "Film", summary: "Original line", cover_url: "https://rhozeland.com/spot.mp4" },
      pitch: {},
    });
    expect(mapped.video).toBe("https://rhozeland.com/spot.mp4");
    expect(mapped.cover).toBe("https://rhozeland.com/spot.mp4");
  });

  it("keeps the full milestone deliverable instead of cutting it at 180 characters", () => {
    const deliverable = "One six-page PDF presenting an open-invitation campaign concept, Toronto texture references, typography, and proposed audience priorities for client confirmation; includes one revision and concept approval checkpoint.";
    const mapped = mapHandoffImport({
      project: { title: "Rhozeland", summary: "Original line" },
      roadmap: [{ title: "Define the Campaign Invitation", deliverable }],
    });
    expect(mapped.milestones[0]?.title).toBe("Define the Campaign Invitation");
    expect(mapped.milestones[0]?.deliverable).toBe(deliverable);
    expect(mapped.milestones[0]?.deliverable?.length).toBeGreaterThan(180);
  });

  it("adds the owner as creator when the snapshot only has open roles", () => {
    const mapped = mapHandoffImport({
      account: { name: "Michael" },
      project: { title: "Rhozeland", summary: "Original line" },
      roles: [{ name: "Model" }, { name: "Photographer" }],
    });
    expect(mapped.members.map((row) => [row.display_name, row.role])).toEqual([
      ["Michael", "Creator"],
      ["Model", "Open role"],
      ["Photographer", "Open role"],
    ]);
  });

  it("keeps snapshot files when handoff-files returns an empty list", () => {
    const files = mergeImportFiles(
      { files: [{ id: "f2", name: "still.jpg", kind: "image" }] },
      { files: [] },
    );
    expect(files).toHaveLength(1);
    expect(files[0]?.name).toBe("still.jpg");
  });
});
