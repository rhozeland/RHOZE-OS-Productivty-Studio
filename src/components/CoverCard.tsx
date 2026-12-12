/**
 * Full-bleed cover card: art fills the card, a dark scrim keeps the text
 * white and readable. Falls back to a strong brand-palette gradient, never
 * a pale wash. Used by the Pitch Room, the backer feed and SmartBoards.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export const COVER_PALETTES = ["aurora", "solar", "lagoon", "bloom", "meadow"] as const;

/** Stable palette per id, so an item keeps its colours on every page. */
export function coverPalette(id: string) {
  let hash = 2166136261;
  for (const char of id.toLowerCase()) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return COVER_PALETTES[(hash >>> 0) % COVER_PALETTES.length];
}

const MotionLink = motion.create(Link);

interface CoverCardProps {
  id: string;
  to: string;
  cover?: string | null;
  label: string;
  index?: number;
  wide?: boolean;
  className?: string;
  proof?: { href: string; label: string } | null;
  children: ReactNode;
}

const CoverGlow = () => (
  <div
    aria-hidden
    className="pointer-events-none absolute -inset-3 -z-10 rounded-[2rem] opacity-90 blur-2xl"
    style={{
      background:
        "radial-gradient(circle at 18% 16%, hsl(var(--brand-pink) / .9), transparent 62%), radial-gradient(circle at 84% 82%, hsl(var(--brand-sky) / .85), transparent 58%)",
    }}
  />
);

const CoverArt = ({ cover }: { cover?: string | null }) => {
  if (cover) return <img src={cover} alt="" loading="lazy" className="rz-cover-art object-cover" />;
  return (
    <div
      className="rz-cover-art"
      aria-hidden
      style={{
        background:
          "radial-gradient(80% 60% at 85% 0%, hsl(var(--brand-pink) / .55), transparent 58%), radial-gradient(70% 55% at 0% 100%, hsl(var(--brand-sky) / .5), transparent 60%), #231F20",
      }}
    />
  );
};

const ProofLink = ({ proof }: { proof?: { href: string; label: string } | null }) => {
  if (!proof) return null;
  return (
    <a
      href={proof.href}
      target="_blank"
      rel="noreferrer"
      className="absolute left-4 top-4 z-20 inline-flex min-h-11 items-center rounded-full bg-white/92 px-3 text-[11px] font-medium text-[#231F20] shadow-[0_12px_30px_-18px_rgba(35,31,32,.85)] backdrop-blur"
    >
      {proof.label}
    </a>
  );
};

const CoverCard = ({ id, to, cover, label, index = 0, wide, className, proof, children }: CoverCardProps) => {
  const reduce = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-9, 9]), spring);
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [7, -7]), spring);

  const track = (clientX: number, clientY: number, box: DOMRect) => {
    if (reduce) return;
    pointerX.set((clientX - box.left) / box.width - 0.5);
    pointerY.set((clientY - box.top) / box.height - 0.5);
  };

  return (
    <div className="relative h-full [perspective:1200px]">
    <CoverGlow />
    <MotionLink
      to={to}
      aria-label={label}
      data-palette={coverPalette(id)}
      className={cn("rz-cover-card", wide && "rz-cover-card--wide", className)}
      style={reduce ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      whileTap={reduce ? undefined : { scale: 0.99 }}
      transition={{ type: "spring", stiffness: 170, damping: 22, delay: reduce ? 0 : Math.min(index, 8) * 0.05 }}
      onMouseMove={(event) => track(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => {
        pointerX.set(0);
        pointerY.set(0);
      }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        if (!touch) return;
        track(touch.clientX, touch.clientY, event.currentTarget.getBoundingClientRect());
      }}
    >
      <CoverArt cover={cover} />
      <div className="rz-cover-body">
        {children}
        <p className="rz-cover-reveal mt-3 text-xs font-medium tracking-wide">Open</p>
      </div>
    </MotionLink>
    <ProofLink proof={proof} />
    </div>
  );
};

export default CoverCard;
