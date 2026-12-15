import { describe, expect, it } from "vitest";
import {
  gestureFromDrag,
  gestureFromKey,
  gestureFromWheel,
  indexAfter,
  stepPanel,
} from "@/lib/pitch-flow";

describe("pitch flow gestures", () => {
  it("reads a drag by the stronger axis", () => {
    expect(gestureFromDrag({ x: 10, y: -100 })).toBe("up");
    expect(gestureFromDrag({ x: 4, y: 90 })).toBe("down");
    expect(gestureFromDrag({ x: 120, y: 10 })).toBe("right");
    expect(gestureFromDrag({ x: -90, y: 8 })).toBe("left");
    expect(gestureFromDrag({ x: 10, y: 10 })).toBeNull();
  });

  it("reads a trackpad wheel and the arrow keys the same way", () => {
    expect(gestureFromWheel(0, 40)).toBe("up");
    expect(gestureFromWheel(0, -40)).toBe("down");
    expect(gestureFromWheel(50, 4)).toBe("right");
    expect(gestureFromWheel(-50, 2)).toBe("left");
    expect(gestureFromKey("ArrowUp")).toEqual({ kind: "deck", action: "next" });
    expect(gestureFromKey("ArrowDown")).toEqual({ kind: "deck", action: "previous" });
    expect(gestureFromKey("ArrowLeft")).toEqual({ kind: "panel", direction: "left" });
    expect(gestureFromKey("ArrowRight")).toEqual({ kind: "panel", direction: "right" });
    expect(gestureFromKey("Enter")).toBeNull();
    expect(gestureFromKey("a")).toBeNull();
  });

  it("steps left to the project and right to the people", () => {
    expect(stepPanel("pitch", "left")).toBe("project");
    expect(stepPanel("pitch", "right")).toBe("people");
    expect(stepPanel("project", "left")).toBe("project");
    expect(stepPanel("people", "right")).toBe("people");
    expect(stepPanel("project", "right")).toBe("pitch");
    expect(stepPanel("people", "left")).toBe("pitch");
  });

  it("wraps the deck on next and previous", () => {
    expect(indexAfter(0, 3, "next")).toBe(1);
    expect(indexAfter(2, 3, "next")).toBe(0);
    expect(indexAfter(0, 3, "previous")).toBe(2);
    expect(indexAfter(4, 0, "next")).toBe(0);
  });
});
