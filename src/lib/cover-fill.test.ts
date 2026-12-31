import { describe, expect, it } from "vitest";
import { coverSlot, isTitledCover } from "@/lib/cover-fill";

describe("titled covers", () => {
  it("marks square album art whose titles sit on the edges", () => {
    expect(isTitledCover("/projects/cozal/holy-water.jpg")).toBe(true);
    expect(isTitledCover("/projects/cozal/run/holy-water-art.jpg")).toBe(true);
    expect(isTitledCover("/rz/cozal-holy-water-cover.jpg")).toBe(true);
    expect(isTitledCover("/projects/cozal/lisa.jpg")).toBe(true);
    expect(isTitledCover("/projects/cozal/angels-in-the-snow.jpg")).toBe(true);
    expect(isTitledCover("/projects/cozal/greatest-gift.jpg")).toBe(true);
  });

  it("gives titled covers a square slot and leaves other pictures on the wide frame", () => {
    expect(coverSlot("/projects/cozal/lisa.jpg", "aspect-[4/3]")).toBe("aspect-square");
    expect(coverSlot("/projects/cozal/studio.jpg", "aspect-[4/3]")).toBe("aspect-[4/3]");
  });

  it("leaves portraits and session stills on the face-safe crop", () => {
    expect(isTitledCover("/rz/cozal-holy-water-cozal.jpg")).toBe(false);
    expect(isTitledCover("/projects/cozal/studio.jpg")).toBe(false);
    expect(isTitledCover("/projects/fus/fus-card.jpg")).toBe(false);
  });

  it("keeps the sharp cover above the scaled blur so titles stay whole", async () => {
    const { readFileSync } = await import("node:fs");
    const fill = readFileSync("src/components/media/CoverFill.tsx", "utf8");
    // The blur uses scale-110, which paints above a later image unless the sharp cover has a higher z-index.
    expect(fill).toContain("z-0 h-full w-full scale-110 object-cover blur-2xl");
    expect(fill).toContain("z-10 h-full w-full");
    expect(fill).toContain('titled ? "object-contain"');
  });
});

describe("pitch trust read", () => {
  it("does not ask the live pitches table for columns that return 400", async () => {
    const { readFileSync } = await import("node:fs");
    const db = readFileSync("src/lib/pitch-db.ts", "utf8");
    // The project panel used to select track_record, press, and audience. Those columns are not on the live table.
    expect(db).not.toContain('select("track_record, press, audience")');
    expect(db).toContain("House pitches already carry their published track and press");
  });
});

describe("pitch quote on load", () => {
  it("asks CoinGecko for the SOL rate only after the pledge sheet opens", async () => {
    const { readFileSync } = await import("node:fs");
    const sheet = readFileSync("src/components/pitch/PledgeSheet.tsx", "utf8");
    const hook = readFileSync("src/hooks/useCoinGecko.ts", "utf8");
    // A closed sheet used to fetch on /pitch load. CoinGecko then logged a CORS error in the console.
    expect(sheet).toContain("useSolCadQuote(open)");
    expect(hook).toContain("enabled,");
    const record = readFileSync("src/components/pitch/PitchRecordView.tsx", "utf8");
    // The Cozal deal room mounts PitchRecordView. Its closed sheet must not fetch either.
    expect(record).toContain("useSolCadQuote(pledgeOpen)");
  });
});

describe("flow panel dots", () => {
  it("keeps inactive dots solid so they stay visible on light and dark glass", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync("src/pages/PitchFlowPage.tsx", "utf8");
    const css = readFileSync("src/index.css", "utf8");
    // The old 30% ink dots measured under 3:1 on the light glass.
    expect(page).toContain("rz-flow-dot");
    expect(page).toContain("function PanelTabs");
    expect(page).not.toContain("bg-[#231F20]/30");
    expect(css).toContain(".rz-flow-dot");
    expect(css).toContain("html.dark .rz-flow-dot");
  });
});
