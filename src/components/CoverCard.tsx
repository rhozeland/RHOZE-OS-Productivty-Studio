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
  children: ReactNode;
}

const CoverCard = ({ id, to, cover, label, index = 0, wide, className, children }: CoverCardProps) => {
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
    <div className="h-full [perspective:1200px]">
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
      {cover ? (
        <img src={cover} alt="" loading="lazy" className="rz-cover-art" />
      ) : (
        <div className="rz-cover-art rz-cover-fallback" aria-hidden />
      )}
      <div className="rz-cover-body">
        {children}
        <p className="rz-cover-reveal mt-3 text-xs font-medium tracking-wide">Open</p>
      </div>
    </MotionLink>
    </div>
  );
};

export default CoverCard;
