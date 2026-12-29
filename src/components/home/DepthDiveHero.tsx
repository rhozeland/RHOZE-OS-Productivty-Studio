/**
 * Condensed light-mode entrance. Scroll carries the headline into the
 * project flow. Skip remembers this session and never traps the visitor.
 */
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
// Shared with the entrance test so the first screen keeps explaining backing.
import { DEPTH_DIVE_LINES } from "@/lib/depth-dive";
import { spring, springSnap } from "@/lib/motion";

const STORAGE_KEY = "rhoze-depth-dive-dismissed";

function alreadyDismissed() {
  if (typeof sessionStorage === "undefined") return true;
  return sessionStorage.getItem(STORAGE_KEY) === "1";
}

function rememberDismissal() {
  sessionStorage.setItem(STORAGE_KEY, "1");
}

function HeadlineCarousel() {
  const [index, setIndex] = useState(0);
  const [strike, setStrike] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    // Draw the line, pull it back, then change words. The flip never
    // carries a strike, so each backing line stays readable.
    const draw = window.setTimeout(() => setStrike(true), 700);
    const lift = window.setTimeout(() => setStrike(false), 1400);
    const next = window.setTimeout(() => setIndex((current) => (current + 1) % DEPTH_DIVE_LINES.length), 1750);
    return () => {
      window.clearTimeout(draw);
      window.clearTimeout(lift);
      window.clearTimeout(next);
    };
  }, [index, reduce]);

  const line = DEPTH_DIVE_LINES[reduce ? 0 : index];
  return (
    <div className="relative mx-auto h-14 w-full overflow-visible [perspective:800px]">
      <AnimatePresence mode="wait">
        <motion.h2
          key={line}
          initial={reduce ? false : { rotateX: 70, opacity: 0 }}
          animate={{ rotateX: 0, opacity: 1 }}
          exit={reduce ? undefined : { rotateX: -70, opacity: 0 }}
          transition={spring}
          className="absolute inset-x-0 top-1 text-center text-[clamp(1.35rem,4vw,2.15rem)] font-light leading-none tracking-tight text-[#231F20] whitespace-nowrap"
        >
          <span className="relative inline-block px-2">
            {line}
            <motion.span
              aria-hidden
              className="pointer-events-none absolute left-0 right-0 top-[58%] h-px origin-left bg-[#231F20]"
              initial={false}
              animate={{ scaleX: strike ? 1 : 0 }}
              transition={{ duration: 0.28 }}
            />
          </span>
        </motion.h2>
      </AnimatePresence>
    </div>
  );
}

/** Full-screen cue. Skip and a finished dive both dismiss for this session. */
export function DepthDiveGate() {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<"cue" | "dive" | "done">(() => (alreadyDismissed() ? "done" : "cue"));

  const skip = useCallback(() => {
    rememberDismissal();
    setPhase("done");
  }, []);

  const enter = useCallback(() => {
    setPhase((current) => {
      if (current !== "cue") return current;
      if (reduce) {
        rememberDismissal();
        return "done";
      }
      return "dive";
    });
  }, [reduce]);

  useEffect(() => {
    if (phase === "done") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") skip();
      if (event.key === "Enter" || event.key === " ") enter();
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (event.deltaY > 0) enter();
    };
    let startY = 0;
    const onTouchStart = (event: TouchEvent) => {
      startY = event.touches[0]?.clientY ?? 0;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const endY = event.changedTouches[0]?.clientY ?? startY;
      if (startY - endY > 36) enter();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [phase, enter, skip]);

  if (phase === "done" || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] overflow-hidden bg-transparent text-[#231F20]">
      <div className="rhoze-spectral pointer-events-none absolute inset-0" aria-hidden />
      <motion.div
        className="relative flex h-full flex-col items-center justify-between px-6 pb-10 pt-24"
        animate={phase === "dive" ? { scale: 2.4, opacity: 0 } : { scale: 1, opacity: 1 }}
        transition={phase === "dive" ? { duration: 0.8, ease: [0.22, 0.8, 0.2, 1] } : springSnap}
        style={{ transformOrigin: "50% 78%" }}
        onAnimationComplete={() => {
          if (phase !== "dive") return;
          rememberDismissal();
          setPhase("done");
        }}
      >
        <div className="w-full max-w-lg text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.22em]">RhozeOS</p>
          <div className="mt-4"><HeadlineCarousel /></div>
        </div>
        <button type="button" onClick={enter} aria-label="Swipe up to enter" data-liquid-glass="off" className="relative grid h-40 w-40 place-items-center overflow-visible rounded-full border-0 bg-transparent shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground">
          {/* Shallow arc with padding in the viewBox so every letter stays inside the box. */}
          <svg viewBox="0 0 280 84" className="pointer-events-none absolute left-1/2 top-1 w-64 -translate-x-1/2 overflow-visible" aria-hidden>
            <path id="rhoze-enter-arc" d="M 16 68 Q 140 22 264 68" fill="none" />
            <text fill="#231F20" fontSize="16" fontFamily="Inter, system-ui, sans-serif">
              <textPath href="#rhoze-enter-arc" startOffset="50%" textAnchor="middle">Swipe up to enter</textPath>
            </text>
          </svg>
          <span className="rhoze-sphere mt-10 block h-24 w-24 rounded-full" />
        </button>
      </motion.div>
    </div>,
    document.body,
  );
}
