import { describe, expect, it } from "vitest";
import { acknowledgement, instrumentForSlug, investPath } from "@/lib/pitch-invest";

describe("investment eligibility", () => {
  it("keeps everyone else on the interest list", () => {
    expect(investPath({ accredited: false, ffba: false })).toBe("interest");
    expect(investPath({ accredited: true, ffba: false })).toBe("accredited");
    expect(investPath({ accredited: false, ffba: true })).toBe("ffba");
  });

  it("uses a SAFE only for the house pitch", () => {
    expect(instrumentForSlug("rhozeland-house")).toBe("safe");
    expect(instrumentForSlug("cozal-live-run")).toBe("revenue");
  });

  it("names the risk acknowledgement and does not charge a card", () => {
    const text = acknowledgement("ffba", "A revenue-participation agreement for this project.");
    expect(text).toContain("Michael Lé");
    expect(text).toContain("No card is charged");
    expect(text).not.toMatch(/—|–/);
  });
});
