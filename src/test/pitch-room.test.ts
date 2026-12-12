import { describe, expect, it } from "vitest";
import { MAX_PITCH_MESSAGE, deadlineLabel, openToFor } from "@/lib/pitch-room";

describe("Pitch Room rules", () => {
  it("caps a pitch message at 500 characters", () => {
    expect(MAX_PITCH_MESSAGE).toBe(500);
  });

  it("matches Open to options against categories and tags", () => {
    expect(openToFor(["Sponsorship", "gear rental", "Music"])).toEqual(["sponsorship", "equipment"]);
    expect(openToFor(["Brand partnership", "Distribution"])).toEqual(["brand", "distribution"]);
    expect(openToFor(null)).toEqual([]);
  });

  it("treats a project with a CAD goal as open to funding", () => {
    expect(openToFor([], { hasGoal: true })).toEqual(["funding"]);
  });

  it("reads a deadline from tags, then the description, then the day count", () => {
    expect(deadlineLabel("Due by March 3", ["deadline: Jan 15"], 10)).toBe("Jan 15");
    expect(deadlineLabel("Need a mix. Deadline: March 3. Thanks", [], 10)).toBe("March 3");
    expect(deadlineLabel("Need a mix", [], 10)).toBe("10 days");
    expect(deadlineLabel("Need a mix", [], null)).toBeNull();
  });
});
