/**
 * Condensed light-mode entrance. Scroll carries the headline into the
 * project flow. Skip remembers this session and never traps the visitor.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { spring, springSnap } from "@/lib/motion";
import { SHOWCASE_PROJECTS } from "@/lib/rhozeland-projects";

const STORAGE_KEY = "rhoze-depth-dive-dismissed";
const LINES = [
  "Five Rhozeland projects",
  "Back the work, or the mint",
  "A creative hub, held in the open",
];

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
    // carries a strike, so the comma in "Back the work, or the mint" stays clear.
    const draw = window.setTimeout(() => setStrike(true), 700);
    const lift = window.setTimeout(() => setStrike(false), 1400);
    const next = window.setTimeout(() => setIndex((current) => (current + 1) % LINES.length), 1750);
    return () => {
      window.clearTimeout(draw);
      window.clearTimeout(lift);
      window.clearTimeout(next);
    };
  }, [index, reduce]);

  const line = LINES[reduce ? 0 : index];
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

/** Short hero, then the five projects as the flow. */
export function CampaignHub() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, -36]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.4]);

  return (
    <section ref={ref} aria-label="Rhozeland campaigns" className="relative mb-6 overflow-hidden rounded-[2rem] bg-[#F4F6F7] px-4 py-6 text-[#231F20] sm:px-6">
      <div className="rhoze-spectral pointer-events-none absolute inset-0" aria-hidden />
      <motion.div style={{ y, opacity }} className="relative">
        <p className="text-center text-[11px] font-medium uppercase tracking-[0.22em] text-[#231F20]/55">Rhozeland creative hub</p>
        <div className="mt-2 flex justify-center">
          <div aria-hidden className="grid h-12 w-12 place-items-center rounded-full border border-white/80 bg-white/70 text-2xl font-light backdrop-blur">+</div>
        </div>
        <HeadlineCarousel />
      </motion.div>
      <ul className="relative mt-4 flex snap-x gap-3 overflow-x-auto pb-2">
        {SHOWCASE_PROJECTS.map((project, index) => (
          <motion.li
            key={project.id}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ ...spring, delay: index * 0.05 }}
            className="w-[78%] shrink-0 snap-start sm:w-[46%] lg:w-[31%]"
          >
            <Link to={`/project/${project.id}`} className="group block min-h-11 overflow-hidden rounded-3xl border border-white/80 bg-white/75 shadow-sm">
              {project.image && <img src={project.image} alt="" className="h-28 w-full object-cover transition duration-500 group-hover:scale-105" />}
              <div className="p-4">
                <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{project.badge}</p>
                <h3 className="mt-1 text-xl font-medium">{project.name}{project.symbol ? ` ${project.symbol}` : ""}</h3>
                <p className="mt-1 line-clamp-3 text-sm font-light text-[#231F20]/75">{project.oneLiner}</p>
              </div>
            </Link>
          </motion.li>
        ))}
      </ul>
    </section>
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
    <div className="fixed inset-0 z-[80] overflow-hidden bg-[#F4F6F7] text-[#231F20]">
      <div className="rhoze-spectral pointer-events-none absolute inset-0" aria-hidden />
      <button type="button" onClick={skip} className="absolute right-4 top-4 z-20 inline-flex min-h-11 items-center rounded-full bg-white/90 px-4 text-sm font-medium">
        Skip to workspace
      </button>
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
          <p className="text-[11px] font-medium uppercase tracking-[0.22em]">Rhozeland creative hub</p>
          <div className="mt-4"><HeadlineCarousel /></div>
        </div>
        <button type="button" onClick={enter} aria-label="Swipe up to enter" className="relative grid h-40 w-40 place-items-center overflow-visible">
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
