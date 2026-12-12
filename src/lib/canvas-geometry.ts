/** Pure geometry and pointer helpers shared by the canvas surfaces. */
export type ResizeDir = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export interface Rect { x: number; y: number; w: number; h: number }

/** Resize from any edge or corner; the opposite edge stays put and the size never drops below the minimum. */
export function resizeRect(dir: ResizeDir, start: Rect, dx: number, dy: number, minW = 80, minH = 60): Rect {
  let { x, y, w, h } = start;
  if (dir.includes("e")) w = Math.max(minW, start.w + dx);
  if (dir.includes("s")) h = Math.max(minH, start.h + dy);
  if (dir.includes("w")) { w = Math.max(minW, start.w - dx); x = start.x + start.w - w; }
  if (dir.includes("n")) { h = Math.max(minH, start.h - dy); y = start.y + start.h - h; }
  return { x, y, w, h };
}

/** Corner radius from a diagonal drag, capped at a full pill for the card's size. */
export function dragRadius(start: number, dx: number, dy: number, w: number, h: number) {
  return Math.round(Math.min(Math.max(0, start + (dx + dy) / 2), Math.min(w, h) / 2));
}

/** Follow the pointer from a press until release, reporting the distance moved. */
export function trackPointer(
  start: { clientX: number; clientY: number },
  onMove: (dx: number, dy: number) => void,
  onEnd: (dx: number, dy: number, ev: PointerEvent) => void,
) {
  const delta = (ev: PointerEvent) => [ev.clientX - start.clientX, ev.clientY - start.clientY] as const;
  const move = (ev: PointerEvent) => { const [dx, dy] = delta(ev); onMove(dx, dy); };
  const end = (ev: PointerEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    const [dx, dy] = delta(ev);
    onEnd(dx, dy, ev);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}
