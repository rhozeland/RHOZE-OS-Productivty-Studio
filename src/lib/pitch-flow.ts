/**
 * Gesture map for Flow Mode inside the Pitch tab.
 * Up and down move through pitches. Left opens the project panel.
 * Right opens the people panel. Like, save, and follow are buttons.
 */

export type SwipeDirection = "up" | "down" | "left" | "right";
export type FlowPanel = "project" | "pitch" | "people";

const PANELS: FlowPanel[] = ["project", "pitch", "people"];

export type KeyGesture =
  | { kind: "deck"; action: "next" | "previous" }
  | { kind: "panel"; direction: "left" | "right" };

export function gestureFromDrag(
  offset: { x: number; y: number },
  threshold = 72,
): SwipeDirection | null {
  const absX = Math.abs(offset.x);
  const absY = Math.abs(offset.y);
  if (absX < threshold && absY < threshold) return null;
  if (absX > absY) return offset.x > 0 ? "right" : "left";
  // A finger moving up gives a negative y.
  return offset.y < 0 ? "up" : "down";
}

/** Trackpad wheel. Scrolling down moves to the next pitch, like a swipe up. */
export function gestureFromWheel(
  deltaX: number,
  deltaY: number,
  threshold = 28,
): SwipeDirection | null {
  if (Math.abs(deltaX) < threshold && Math.abs(deltaY) < threshold) return null;
  if (Math.abs(deltaX) > Math.abs(deltaY)) return deltaX > 0 ? "right" : "left";
  return deltaY > 0 ? "up" : "down";
}

export function gestureFromKey(key: string): KeyGesture | null {
  if (key === "ArrowUp") return { kind: "deck", action: "next" };
  if (key === "ArrowDown") return { kind: "deck", action: "previous" };
  if (key === "ArrowLeft") return { kind: "panel", direction: "left" };
  if (key === "ArrowRight") return { kind: "panel", direction: "right" };
  return null;
}

/** Left steps toward the project. Right steps toward the people. */
export function stepPanel(current: FlowPanel, direction: "left" | "right"): FlowPanel {
  const index = PANELS.indexOf(current);
  const next = direction === "left" ? index - 1 : index + 1;
  return PANELS[Math.max(0, Math.min(PANELS.length - 1, next))];
}

export function indexAfter(index: number, length: number, action: "next" | "previous"): number {
  if (length <= 0) return 0;
  if (action === "previous") return (index - 1 + length) % length;
  return (index + 1) % length;
}
