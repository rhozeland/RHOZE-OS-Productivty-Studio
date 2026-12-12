/** Text link whose background pill grows out from the words while an arrow slides in. */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

const MotionLink = motion.create(Link);

const pillProps = {
  initial: "rest",
  animate: "rest",
  whileHover: "hover",
  whileFocus: "hover",
  whileTap: { scale: 0.95 },
  transition: spring,
} as const;

const Inner = ({ children }: { children: ReactNode }) => (
  <>
    <motion.span
      aria-hidden
      variants={{ rest: { opacity: 0, scaleX: 0.7, scaleY: 0.6 }, hover: { opacity: 1, scaleX: 1, scaleY: 1 } }}
      transition={spring}
      className="absolute inset-0 rounded-full bg-foreground/10"
    />
    <span className="relative">{children}</span>
    <motion.span
      aria-hidden
      variants={{ rest: { width: 0, opacity: 0, x: -6 }, hover: { width: 18, opacity: 1, x: 0 } }}
      transition={spring}
      className="relative flex justify-end overflow-hidden"
    >
      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
    </motion.span>
  </>
);

const base = "relative inline-flex items-center rounded-full px-3 py-1.5 text-sm text-foreground outline-none";

/** With `to` it is a link; without, a label that sits inside a larger link card. */
const HoverPillLink = ({ to, children, className }: { to?: string; children: ReactNode; className?: string }) =>
  to ? (
    <MotionLink to={to} {...pillProps} className={cn(base, className)}><Inner>{children}</Inner></MotionLink>
  ) : (
    <motion.span {...pillProps} className={cn(base, className)}><Inner>{children}</Inner></motion.span>
  );

export default HoverPillLink;
