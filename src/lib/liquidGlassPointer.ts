/**
 * One pointer tracker for Liquid Glass surfaces.
 *
 * Writes --mx, --my, --pointer-active, and --border-angle on interactive
 * glass and on every real button. Motion is a damped lerp on
 * requestAnimationFrame. At rest the highlight drifts slowly.
 * prefers-reduced-motion snaps and does not drift.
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
  ".collab-post",
  ".collab-cta",
  ".collab-submit",
  ".btn-editorial",
  ".rhoze-liquid-btn",
  "button",
  "[role='tab']",
  "[role='button']",
  "a.rhoze-liquid-btn",
  "a.collab-cta",
  "a.collab-submit",
  "a.collab-post",
  "a.btn-editorial",
  "a[class*='rounded']",
].join(",");

const LEGACY_SURFACE = [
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

/** Checkbox, radio, and switch keep their own stroke. The spotlight still follows. */
const NATIVE_CHROME_ROLES = new Set(["checkbox", "radio", "switch"]);

export type LiquidTone = "ink" | "glass" | "unknown";

const hasButtonChrome = (cls: string) =>
  /rounded|border-(?!0\b)|(?:^|\s)bg-|shadow|rhoze-|collab-|btn-|inline-flex|(?:^|\s)px-|(?:^|\s)py-|(?:^|\s)p[trblxy]?-\d|(?:^|\s)min-h-|(?:^|\s)h-\d|(?:^|\s)w-\d|(?:^|\s)grid(?:\s|$)/.test(
    cls,
  );

const isAnchorCta = (cls: string) => {
  if (/(?:^|\s)(?:rhoze-liquid-btn|btn-editorial|collab-cta|collab-submit|collab-post)(?:\s|$)/.test(cls)) return true;
  if (!/rounded-(?:full|lg|xl|md|2xl|3xl|\[)/.test(cls)) return false;
  const restingFill = /(?:^|\s)bg-(?!transparent\b)/.test(cls);
  const buttonLayout = /(?:^|\s)inline-flex(?:\s|$)/.test(cls) && /(?:^|\s)(?:h-|min-h-|px-|py-)/.test(cls);
  return restingFill || buttonLayout;
};

/**
 * Class-name tone. "unknown" means the tracker should read computed color
 * (toggles, data-state fills). Dark theme flips primary / foreground.
 */
export function liquidControlTone(className: string, dark = false): LiquidTone {
  const cls = className || "";
  if (/(?:^|\s)rhoze-liquid-ink(?:\s|$)/.test(cls)) return "ink";
  if (/(?:^|\s)bg-destructive(?:[\s/]|$)/.test(cls)) return "ink";
  if (/(?:^|\s)bg-black(?:[\s/]|$)/.test(cls)) return "ink";
  if (/bg-\[#231[fF]20\]/.test(cls)) return "ink";
  if (/(?:^|\s)(?:btn-editorial|collab-submit|collab-post|collab-cta-solid)(?:\s|$)/.test(cls)) return "ink";
  if (/(?:^|\s)bg-foreground(?:[\s/]|$)/.test(cls)) return dark ? "glass" : "ink";
  if (/(?:^|\s)bg-primary(?:[\s/]|$)/.test(cls)) return dark ? "glass" : "ink";
  if (/(?:^|\s)bg-(?:white|card|secondary|muted|background|popover)(?:[\s/]|$)/.test(cls)) return "glass";
  if (/bg-\[#(?:f|F)/.test(cls)) return "glass";
  return "unknown";
}

function toneFromComputed(el: HTMLElement): "ink" | "glass" {
  const bg = getComputedStyle(el).backgroundColor;
  const match = bg.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/);
  if (!match) return "glass";
  const alpha = match[4] === undefined ? 1 : Number(match[4]);
  if (alpha < 0.45) return "glass";
  const lum = (0.2126 * Number(match[1]) + 0.7152 * Number(match[2]) + 0.0722 * Number(match[3])) / 255;
  return lum < 0.45 ? "ink" : "glass";
}

export function isLegacyLiquidSurface(el: HTMLElement): boolean {
  return el.matches(LEGACY_SURFACE);
}

/**
 * Real buttons, tab triggers, and link-pills. Skips disabled controls,
 * opt-outs, and unstyled structural wrappers (bare underline / text actions).
 */
export function isTrackableLiquidControl(el: HTMLElement): boolean {
  if (el.matches(":disabled, [disabled], [aria-disabled='true'], [data-liquid-glass='off']")) return false;
  const cls = el.getAttribute("class") || "";
  if (/(?:^|\s)contents(?:\s|$)/.test(cls) || /(?:^|\s)sr-only(?:\s|$)/.test(cls)) return false;
  if (/\bafter:/.test(cls)) return false;
  if (el.classList.contains("rhoze-liquid-btn")) return true;
  const role = el.getAttribute("role");
  const tag = el.tagName;
  if (tag === "BUTTON" || role === "tab" || role === "button") {
    if (role === "tab") return true;
    return hasButtonChrome(cls);
  }
  if (tag === "A" || el.classList.contains("collab-submit") || el.classList.contains("collab-cta") || el.classList.contains("collab-post") || el.classList.contains("btn-editorial")) {
    return isAnchorCta(cls) || el.classList.contains("collab-submit") || el.classList.contains("collab-cta") || el.classList.contains("collab-post") || el.classList.contains("btn-editorial");
  }
  return false;
}

export function shouldPaintLiquidGlass(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  if (el.matches(":disabled, [disabled], [aria-disabled='true'], [data-liquid-glass='off'], [hidden]")) return false;
  if (isLegacyLiquidSurface(el)) return true;
  return isTrackableLiquidControl(el);
}

function clearLiquidMark(el: HTMLElement) {
  if (el.dataset.liquidGlass === "on") delete el.dataset.liquidGlass;
  if (el.dataset.liquidTone) delete el.dataset.liquidTone;
  if (el.dataset.liquidKeep) delete el.dataset.liquidKeep;
  if (el.dataset.liquidSig) delete el.dataset.liquidSig;
}

function dedicatedPaint(el: HTMLElement): boolean {
  return (
    el.classList.contains("rhoze-glass-interactive") ||
    el.classList.contains("rhoze-gradient") ||
    el.classList.contains("rhoze-gradient-soft") ||
    el.classList.contains("rhoze-glass-dock") ||
    el.classList.contains("rhoze-nav-lens") ||
    el.classList.contains("rz-liquid") ||
    el.classList.contains("collab-pill") ||
    el.classList.contains("collab-badge")
  );
}

function markLiquidControl(el: HTMLElement) {
  if (el.dataset.liquidGlass === "off" || dedicatedPaint(el)) {
    if (el.dataset.liquidGlass === "on") delete el.dataset.liquidGlass;
    return;
  }
  const dark = document.documentElement.classList.contains("dark");
  const sig = `${el.getAttribute("class") || ""}|${el.getAttribute("data-state") || ""}|${dark ? "d" : "l"}`;
  if (el.dataset.liquidSig !== sig || (el.dataset.liquidTone !== "ink" && el.dataset.liquidTone !== "glass")) {
    const hinted = liquidControlTone(el.getAttribute("class") || "", dark);
    const tone = hinted === "unknown" ? toneFromComputed(el) : hinted;
    el.dataset.liquidSig = sig;
    el.dataset.liquidTone = tone;
  }
  const role = el.getAttribute("role");
  if (role && NATIVE_CHROME_ROLES.has(role)) el.dataset.liquidKeep = "native";
  else if (el.dataset.liquidKeep) delete el.dataset.liquidKeep;
  if (el.dataset.liquidGlass !== "on") el.dataset.liquidGlass = "on";
}

/** Collects legacy glass plus every trackable button, and marks button chrome. */
export function collectLiquidGlassElements(root: ParentNode = document): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();
  for (const el of root.querySelectorAll<HTMLElement>(LIQUID_GLASS_SELECTOR)) {
    if (seen.has(el)) continue;
    seen.add(el);
    if (!shouldPaintLiquidGlass(el)) {
      clearLiquidMark(el);
      continue;
    }
    nodes.push(el);
    if (isTrackableLiquidControl(el)) markLiquidControl(el);
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-liquid-glass='on']")) {
    if (!seen.has(el) || !shouldPaintLiquidGlass(el)) clearLiquidMark(el);
  }
  return nodes;
}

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
    nodes = collectLiquidGlassElements(document);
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
