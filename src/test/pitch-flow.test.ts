import { describe, expect, it } from "vitest";
import {
  actionForDirection,
  gestureFromDrag,
  gestureFromKey,
  gestureFromWheel,
  indexAfter,
} from "@/lib/pitch-flow";

describe("pitch flow gestures", () => {
  it("maps swipes to next, previous, skip, and save", () => {
    expect(actionForDirection("up")).toBe("next");
    expect(actionForDirection("down")).toBe("previous");
    expect(actionForDirection("left")).toBe("skip");
    expect(actionForDirection("right")).toBe("save");
  });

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
    expect(gestureFromKey("ArrowUp")).toBe("next");
    expect(gestureFromKey("ArrowDown")).toBe("previous");
    expect(gestureFromKey("ArrowLeft")).toBe("skip");
    expect(gestureFromKey("ArrowRight")).toBe("save");
    expect(gestureFromKey("Enter")).toBe("pledge");
    expect(gestureFromKey("a")).toBeNull();
  });

  it("advances on next, skip, and save, and wraps the deck", () => {
    expect(indexAfter(0, 3, "next")).toBe(1);
    expect(indexAfter(0, 3, "skip")).toBe(1);
    expect(indexAfter(2, 3, "save")).toBe(0);
    expect(indexAfter(0, 3, "previous")).toBe(2);
    expect(indexAfter(1, 3, "pledge")).toBe(1);
    expect(indexAfter(4, 0, "next")).toBe(0);
  });
});
