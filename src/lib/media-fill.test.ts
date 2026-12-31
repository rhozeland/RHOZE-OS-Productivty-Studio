import { describe, expect, it } from "vitest";
import { COZAL_MEDIA, FUS_PITCH_ID, SERVER_PITCH_ID, houseMedia, mediaFocus } from "@/lib/pitch-demos";
import { projectPreviewVideo } from "@/lib/project-preview-video";
import { workspaceCoverFit } from "@/lib/workspace-projects";

describe("media frames fill", () => {
  it("keeps every house gallery item on cover, never contain", () => {
    const items = [...COZAL_MEDIA, ...houseMedia(FUS_PITCH_ID), ...houseMedia(SERVER_PITCH_ID)];
    expect(items.every((item) => item.fit !== "contain")).toBe(true);
  });

  it("keeps faces in the crop for Holy Water art and the festival clip", () => {
    expect(mediaFocus("cozal-holy-art")).toContain("32%");
    expect(mediaFocus("si-film")).toContain("78%");
    expect(mediaFocus("fus-ep3")).toContain("78%");
    expect(mediaFocus("fus-hero")).toContain("57%");
  });

  it("does not hover a clip that cannot fill the project card", () => {
    expect(projectPreviewVideo(FUS_PITCH_ID)).toBeNull();
    expect(projectPreviewVideo(SERVER_PITCH_ID)).toBeNull();
  });

  it("fills workspace covers instead of padding titled art", async () => {
    expect(workspaceCoverFit("/projects/cozal/holy-water.jpg")).toBe("cover");
    const { readFileSync } = await import("node:fs");
    const card = readFileSync("src/components/workspace/WorkspaceProjectCard.tsx", "utf8");
    // Titled art uses the shared fill, which paints a blurred copy behind the whole square.
    expect(card).toContain("CoverFill");
  });

  it("keeps the trimmed Solstalgia gallery stills on the showcase page", async () => {
    const { readFileSync } = await import("node:fs");
    const art = readFileSync("src/lib/showcase-art.ts", "utf8");
    // Gallery tiles use these files. The black bars were cropped out of the stills themselves.
    expect(art).toContain("/solstalgia/stills/blackout-flashlight.webp");
    expect(art).toContain("/solstalgia/stills/corkboard-clues.webp");
  });
});

describe("smartboard and feed media fill", () => {
  it("covers a resized SmartBoard frame instead of leaving the picture at its own size", async () => {
    const { readFileSync } = await import("node:fs");
    const detail = readFileSync("src/pages/SmartboardDetailPage.tsx", "utf8");
    const presentation = readFileSync("src/pages/SmartboardPresentationPage.tsx", "utf8");
    const feed = readFileSync("src/pages/PersonalFeedPage.tsx", "utf8");
    // Resized cards fill the frame. Feed clips use the same cover as stills.
    expect(detail).toContain("absolute inset-0 h-full w-full object-cover");
    expect(detail).toContain("min-h-0 w-full flex-1 object-cover");
    expect(presentation).toContain("object-cover");
    expect(feed).toContain("object-cover");
  });

  it("fills the admin work preview instead of letterboxing the submitted file", async () => {
    const { readFileSync } = await import("node:fs");
    const admin = readFileSync("src/components/admin/AdminWorkVerifications.tsx", "utf8");
    // The review frame covers the picture or clip. Contain left empty bands around the work.
    expect(admin).toContain('className="h-full w-full object-cover"');
    expect(admin).not.toContain("object-contain");
  });
});
