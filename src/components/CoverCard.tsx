/**
 * Full-bleed cover card: art fills the card, a dark scrim keeps the text
 * white and readable. Falls back to a strong brand-palette gradient, never
 * a pale wash. Used by the Pitch Room, the backer feed and SmartBoards.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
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
  return (
    <MotionLink
      to={to}
      aria-label={label}
      data-palette={coverPalette(id)}
      className={cn("rz-cover-card", wide && "rz-cover-card--wide", className)}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduce ? undefined : { y: -6 }}
      whileTap={reduce ? undefined : { scale: 0.99 }}
      transition={{ type: "spring", stiffness: 170, damping: 22, delay: reduce ? 0 : Math.min(index, 8) * 0.05 }}
    >
      {cover ? (
        <img src={cover} alt="" loading="lazy" className="rz-cover-art" />
      ) : (
        <div className="rz-cover-art rz-cover-fallback" aria-hidden />
      )}
      <div className="rz-cover-body">{children}</div>
    </MotionLink>
  );
};

export default CoverCard;
