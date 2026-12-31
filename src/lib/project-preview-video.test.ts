import { describe, expect, it } from "vitest";
import { projectPreviewVideo } from "./project-preview-video";
import { COZAL_PITCH_ID, FUS_PITCH_ID, RHOZELAND_PITCH_ID, SERVER_PITCH_ID, SOLSTALGIA_PITCH_ID } from "./pitch-demos";

describe("project hover videos", () => {
  it("uses each house project's own clip", () => {
    expect(projectPreviewVideo(COZAL_PITCH_ID)).toBe("/projects/cozal/run/loop-holy-water-cozal.mp4");
    // FUS and Server clips cannot fill the card without bars or a cut face, so hover keeps the still.
    expect(projectPreviewVideo(FUS_PITCH_ID)).toBeNull();
    expect(projectPreviewVideo(RHOZELAND_PITCH_ID)).toBe("/projects/rhozeland/house/loop-runners-club-16x9.mp4");
    expect(projectPreviewVideo(SERVER_PITCH_ID)).toBeNull();
    expect(projectPreviewVideo(SOLSTALGIA_PITCH_ID)).toBe("/projects/solstalgia/play/loop-mall-exterior-night.mp4");
  });
  it("keeps a project without a known clip as a still", () => {
    expect(projectPreviewVideo("unrelated-project")).toBeNull();
  });
});