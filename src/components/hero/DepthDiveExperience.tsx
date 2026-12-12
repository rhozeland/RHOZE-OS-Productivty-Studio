/**
 * Light-mode Z-axis dive for the RhozeOS home screen.
 * The sphere is the doorbell. Swipe, tap, click, or scroll and the headline
 * flies past the camera so the glass + hub and the real initiatives can appear.
 * A skip control is always on screen so a return visit is never stuck here.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { RHOZE_INITIATIVES } from "@/lib/rhoze-catalog";
import { SPRING_BOUNCE, SPRING_SNAP } from "@/lib/motion-springs";

const ENTERED_KEY = "rhozeos.depthDive.entered";

type Phase = "gate" | "dive" | "hub" | "done";

const LINES: { before: string; strike: string; after: string }[] = [
  { before: "Create and back", strike: "projects", after: "culture on-chain" },
  { before: "Turn", strike: "mood boards", after: "funded campaigns" },
];

const CARD_SPOTS: { top: string; left?: string; right?: string; blur: boolean }[] = [
  { top: "16%", left: "6%", blur: false },
  { top: "20%", right: "5%", blur: false },
  { top: "54%", left: "3%", blur: true },
  { top: "58%", right: "4%", blur: true },
  { top: "36%", left: "34%", blur: true },
];

function readEntered(): boolean {
  try {
    return localStorage.getItem(ENTERED_KEY) === "1";
  } catch {
    return false;
  }
}

function markEntered() {
  try {
    localStorage.setItem(ENTERED_KEY, "1");
  } catch {
    /* private mode can block storage; the skip button still works */
  }
}

function HeadlineCarousel() {
  const [index, setIndex] = useState(0);
  const [struck, setStruck] = useState(false);

  useEffect(() => {
    const strikeTimer = window.setTimeout(() => setStruck(true), 900);
    const nextTimer = window.setTimeout(() => {
      setStruck(false);
      setIndex((value) => (value + 1) % LINES.length);
    }, 2800);
    return () => {
      window.clearTimeout(strikeTimer);
      window.clearTimeout(nextTimer);
    };
  }, [index]);

  const line = LINES[index];

  return (
    <p className="mx-auto max-w-xs text-center text-lg font-light leading-snug text-[#231F20] sm:max-w-md sm:text-2xl">
      <span>{line.before} </span>
      <span className="relative inline-block">
        <motion.span
          key={`${line.strike}-old`}
          animate={{ x: struck ? -28 : 0, opacity: struck ? 0 : 1 }}
          transition={SPRING_BOUNCE}
          className="inline-block"
        >
          {line.strike}
        </motion.span>
        <motion.span
          aria-hidden
          className="absolute left-0 top-1/2 h-px w-full origin-left bg-[#231F20]"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: struck ? 1 : 0 }}
          transition={SPRING_SNAP}
        />
      </span>
      <AnimatePresence mode="wait">
        {struck && (
          <motion.span
            key={line.after}
            initial={{ x: 36, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={SPRING_BOUNCE}
            className="ml-2 inline-block font-medium"
          >
            {line.after}
          </motion.span>
        )}
      </AnimatePresence>
    </p>
  );
}

export default function DepthDiveExperience({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(() => (readEntered() ? "done" : "gate"));
  const touchY = useRef<number | null>(null);

  const enter = () => {
    if (phase === "dive" || phase === "hub" || phase === "done") return;
    setPhase("dive");
    window.setTimeout(() => setPhase("hub"), 780);
  };

  const finish = () => {
    markEntered();
    setPhase("done");
  };

  useEffect(() => {
    if (phase !== "gate") return;
    const onWheel = (event: WheelEvent) => {
      if (event.deltaY > 8) enter();
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, [phase]);

  const diving = phase === "dive" || phase === "hub";

  return (
    <div className="relative min-w-0">
      {children}
      <AnimatePresence>
        {phase !== "done" && (
          <motion.div
            key="depth-dive"
            className="fixed inset-0 z-[60] overflow-hidden text-[#231F20]"
            style={{ background: "#F4F6F7", fontFamily: "Inter, sans-serif" }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            onTouchStart={(event) => {
              touchY.current = event.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(event) => {
              const start = touchY.current;
              const end = event.changedTouches[0]?.clientY;
              if (start != null && end != null && start - end > 36) enter();
            }}
          >
            {/* Slow spectral wash. The five brand colors drift, they do not strobe. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-80"
              style={{
                background:
                  "linear-gradient(120deg, #F4F6F7 0%, rgba(242,76,174,0.28) 18%, rgba(124,213,240,0.32) 38%, rgba(247,141,17,0.24) 58%, rgba(112,205,169,0.28) 76%, rgba(250,231,4,0.3) 100%)",
                backgroundSize: "420% 420%",
                animation: "rhoze-spectral 32s ease-in-out infinite",
              }}
            />

            <div className="absolute right-4 top-4 z-20 flex gap-2">
              <button
                type="button"
                onClick={finish}
                className="min-h-11 rounded-full border border-black/10 bg-white/80 px-4 text-xs font-medium backdrop-blur"
              >
                {phase === "hub" ? "Enter workspace" : "Skip to workspace"}
              </button>
            </div>

            <AnimatePresence>
              {phase !== "hub" && (
                <motion.div
                  className="absolute inset-0 flex flex-col items-center justify-center px-6"
                  animate={diving ? { scale: 2.8, opacity: 0 } : { scale: 1, opacity: 1 }}
                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="text-[11px] font-medium uppercase tracking-[0.28em]">Rhozeland</p>
                  <h1 className="mt-3 max-w-sm text-center text-5xl font-light leading-[0.95] tracking-tight sm:text-7xl">
                    Dive into the work.
                  </h1>
                  <p className="mt-4 max-w-xs text-center text-sm font-light text-[#231F20]/70">
                    A creative hub for original projects. Swipe up, or tap the light.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {phase !== "hub" && (
              <motion.div
                className="absolute inset-x-0 bottom-10 flex flex-col items-center"
                animate={diving ? { y: 220, opacity: 0 } : { y: 0, opacity: 1 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
              >
                <svg viewBox="0 0 220 54" className="mb-1 h-12 w-52" aria-hidden>
                  <defs>
                    <path id="rhoze-swipe-arc" d="M16,46 Q110,4 204,46" fill="none" />
                  </defs>
                  <text fill="#231F20" fontSize="11" fontFamily="Inter, sans-serif" letterSpacing="2.5">
                    <textPath href="#rhoze-swipe-arc" startOffset="50%" textAnchor="middle">
                      SWIPE UP TO ENTER
                    </textPath>
                  </text>
                </svg>
                <button
                  type="button"
                  onClick={enter}
                  aria-label="Swipe up to enter"
                  className="h-28 w-28 rounded-full border border-white bg-white/75 shadow-[0_24px_50px_rgba(255,255,255,0.85),inset_0_-10px_24px_rgba(35,31,32,0.06)] backdrop-blur-md"
                />
              </motion.div>
            )}

            <AnimatePresence>
              {phase === "hub" && (
                <motion.div
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4 }}
                >
                  {RHOZE_INITIATIVES.map((item, index) => {
                    const spot = CARD_SPOTS[index] ?? CARD_SPOTS[0];
                    return (
                      <motion.article
                        key={item.id}
                        className="absolute w-[9.5rem] overflow-hidden rounded-2xl border border-white/70 bg-white/70 shadow-lg backdrop-blur-md sm:w-44"
                        style={{
                          top: spot.top,
                          left: spot.left,
                          right: spot.right,
                          filter: spot.blur ? "blur(1.5px)" : undefined,
                        }}
                        initial={{ y: 24, opacity: 0, scale: spot.blur ? 0.72 : 0.94 }}
                        animate={{ y: [0, -8, 0], opacity: spot.blur ? 0.72 : 1, scale: spot.blur ? 0.78 : 1 }}
                        transition={{
                          y: { duration: 7 + index, repeat: Infinity, ease: "easeInOut" },
                          opacity: { delay: 0.05 * index },
                          scale: SPRING_BOUNCE,
                        }}
                      >
                        <img src={item.image} alt="" className="h-20 w-full object-cover sm:h-24" />
                        <p className="truncate px-2 py-2 text-[11px] font-medium">{item.title}</p>
                      </motion.article>
                    );
                  })}

                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
                    <HeadlineCarousel />
                    <motion.button
                      type="button"
                      onClick={finish}
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={SPRING_BOUNCE}
                      className="mt-8 flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-[1.4rem] border border-white/80 bg-white/45 text-4xl font-light shadow-xl backdrop-blur-xl"
                      aria-label="Open the workspace"
                    >
                      +
                    </motion.button>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                      <Link
                        to="/home"
                        onClick={finish}
                        className="inline-flex min-h-11 items-center rounded-full bg-[#231F20] px-4 text-xs font-medium text-white"
                      >
                        Discover
                      </Link>
                      <Link
                        to="/flow"
                        onClick={finish}
                        className="inline-flex min-h-11 items-center rounded-full border border-black/10 bg-white/80 px-4 text-xs font-medium"
                      >
                        Flow
                      </Link>
                      <Link
                        to="/smartboards"
                        onClick={finish}
                        className="inline-flex min-h-11 items-center rounded-full border border-black/10 bg-white/80 px-4 text-xs font-medium"
                      >
                        SmartBoards
                      </Link>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {phase === "done" && (
        <button
          type="button"
          onClick={() => setPhase("gate")}
          className="fixed bottom-24 right-4 z-40 min-h-11 rounded-full border border-black/10 bg-white/90 px-4 text-xs font-medium shadow-sm backdrop-blur md:bottom-8"
        >
          Replay intro
        </button>
      )}
    </div>
  );
}
