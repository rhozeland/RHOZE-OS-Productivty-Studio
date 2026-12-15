/**
 * Gesture map for the pitch Flow deck.
 * Up and down move through pitches. Left skips. Right saves.
 */

export type SwipeDirection = "up" | "down" | "left" | "right";
export type PitchFlowAction = "next" | "previous" | "skip" | "save" | "pledge";

export function actionForDirection(direction: SwipeDirection): PitchFlowAction {
  if (direction === "up") return "next";
  if (direction === "down") return "previous";
  if (direction === "left") return "skip";
  return "save";
}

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

export function gestureFromKey(key: string): PitchFlowAction | null {
  if (key === "ArrowUp") return "next";
  if (key === "ArrowDown") return "previous";
  if (key === "ArrowLeft") return "skip";
  if (key === "ArrowRight") return "save";
  if (key === "Enter") return "pledge";
  return null;
}

export function indexAfter(index: number, length: number, action: PitchFlowAction): number {
  if (length <= 0) return 0;
  if (action === "previous") return (index - 1 + length) % length;
  if (action === "next" || action === "skip" || action === "save") return (index + 1) % length;
  return index;
}
