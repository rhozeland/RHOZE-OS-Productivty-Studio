/**
 * One pointer tracker for Liquid Glass surfaces.
 *
 * Writes --mx, --my, --pointer-active, and --border-angle on interactive
 * glass. Motion is a damped lerp on requestAnimationFrame. At rest the
 * highlight drifts slowly. prefers-reduced-motion snaps and does not drift.
 * No transforms: depth stays in the paint (spotlight, rim, shadow).
 */

export const LIQUID_GLASS_SELECTOR = [
  ".rhoze-gradient",
  ".rhoze-gradient-soft",
  ".rhoze-gradient-active[data-state='active']",
  ".rhoze-glass-interactive",
  ".rhoze-glass-dock",
  ".rhoze-nav-lens",
  ".rz-liquid",
  ".collab-pill",
  ".collab-badge",
].join(",");

const PROXIMITY = 88;
const EASE_MS = 90;

export type GlassPointer = {
  x: number;
  y: number;
  /** True while a pointer is over the page. False returns surfaces to ambient drift. */
  engaged: boolean;
};

type Sample = { x: number; y: number; active: number };

const samples = new WeakMap<HTMLElement, Sample>();

export function pointerBorderAngle(cx: number, cy: number, x: number, y: number): number {
  return Math.atan2(y - cy, x - cx) * (180 / Math.PI) + 90;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function updateLiquidGlassElements(
  elements: Iterable<HTMLElement>,
  pointer: GlassPointer,
  blend = 0.18,
  now = 0,
): void {
  const viewW = window.innerWidth || 0;
  const viewH = window.innerHeight || 0;
  const t = now / 1000;
  const measured: { el: HTMLElement; rect: DOMRect }[] = [];

  for (const el of elements) {
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    if (
      rect.bottom < -PROXIMITY ||
      rect.top > viewH + PROXIMITY ||
      rect.right < -PROXIMITY ||
      rect.left > viewW + PROXIMITY
    ) {
      continue;
    }
    measured.push({ el, rect });
  }

  const k = clamp(blend, 0, 1);
  for (const { el, rect } of measured) {
    const near =
      pointer.engaged &&
      pointer.x >= rect.left - PROXIMITY &&
      pointer.x <= rect.right + PROXIMITY &&
      pointer.y >= rect.top - PROXIMITY &&
      pointer.y <= rect.bottom + PROXIMITY;

    const phase = rect.left * 0.002 + rect.top * 0.002;
    const ambientX = 50 + Math.sin(t * 0.12 + phase) * 14;
    const ambientY = 44 + Math.cos(t * 0.09 + phase) * 10;
    const targetX = near ? clamp(((pointer.x - rect.left) / rect.width) * 100, -30, 130) : ambientX;
    const targetY = near ? clamp(((pointer.y - rect.top) / rect.height) * 100, -40, 140) : ambientY;
    const targetActive = near ? 1 : 0;

    const prev = samples.get(el);
    const x = prev ? prev.x + (targetX - prev.x) * k : targetX;
    const y = prev ? prev.y + (targetY - prev.y) * k : targetY;
    const active = prev ? prev.active + (targetActive - prev.active) * k : targetActive;
    samples.set(el, { x, y, active });

    const angle = pointerBorderAngle(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      near ? pointer.x : rect.left + (ambientX / 100) * rect.width,
      near ? pointer.y : rect.top + (ambientY / 100) * rect.height,
    );

    el.style.setProperty("--mx", `${x.toFixed(2)}%`);
    el.style.setProperty("--my", `${y.toFixed(2)}%`);
    el.style.setProperty("--pointer-active", active.toFixed(3));
    el.style.setProperty("--border-angle", `${angle.toFixed(1)}deg`);
  }
}

let users = 0;
let teardown: (() => void) | null = null;

export function startLiquidGlassPointer(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  users += 1;
  if (!teardown) teardown = mount();
  return () => {
    users = Math.max(0, users - 1);
    if (users === 0 && teardown) {
      teardown();
      teardown = null;
    }
  };
}

function mount(): () => void {
  const pointer: GlassPointer = {
    x: window.innerWidth * 0.5,
    y: window.innerHeight * 0.38,
    engaged: false,
  };
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let nodes: HTMLElement[] = [];
  let refreshAt = 0;
  let frame = 0;
  let running = true;
  let last = performance.now();

  const refresh = () => {
    nodes = Array.from(document.querySelectorAll<HTMLElement>(LIQUID_GLASS_SELECTOR));
    refreshAt = performance.now() + 420;
  };

  const paint = (blend: number, now: number) => {
    if (now >= refreshAt) refresh();
    updateLiquidGlassElements(nodes, pointer, blend, now);
  };

  const onMove = (event: PointerEvent) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.engaged = true;
    if (reduce.matches) paint(1, performance.now());
  };

  const onLeave = () => {
    pointer.engaged = false;
    if (reduce.matches) paint(1, performance.now());
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") pointer.engaged = false;
  };

  const loop = (now: number) => {
    if (!running) return;
    const dt = Math.min(40, now - last);
    last = now;
    if (!document.hidden && !reduce.matches) {
      paint(1 - Math.exp(-dt / EASE_MS), now);
    }
    frame = requestAnimationFrame(loop);
  };

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", onLeave);

  const onReduce = () => {
    if (reduce.matches) paint(1, performance.now());
  };
  reduce.addEventListener?.("change", onReduce);

  const observer = new MutationObserver(() => {
    refreshAt = 0;
  });
  if (document.body) observer.observe(document.body, { childList: true, subtree: true });

  refresh();
  paint(1, performance.now());
  if (!reduce.matches) frame = requestAnimationFrame(loop);

  return () => {
    running = false;
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("blur", onLeave);
    reduce.removeEventListener?.("change", onReduce);
    observer.disconnect();
  };
}
