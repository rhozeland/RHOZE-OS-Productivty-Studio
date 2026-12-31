import { describe, expect, it } from "vitest";
import { DEPTH_DIVE_LINES } from "@/lib/depth-dive";

describe("home entrance copy", () => {
  it("tells a first-time visitor what backing an artist is", () => {
    expect(DEPTH_DIVE_LINES).toEqual([
      "Back an artist",
      "Pay in Canadian dollars",
      "Get the listed reward",
    ]);
    expect(DEPTH_DIVE_LINES.join(" ")).not.toMatch(/mint|coin|token/i);
  });
});
