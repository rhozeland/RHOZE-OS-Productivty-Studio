/**
 * Sinking tilt for project cards. The point under the pointer goes back,
 * a dent darkens there, and the far rim catches light.
 */
import { useRef, type PointerEvent, type ReactNode } from "react";
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

const TILT = 10;
const SHADE = 60;
const SINK = 14;

export function SinkTilt({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const nx = useMotionValue(0);
  const ny = useMotionValue(0);
  const lit = useMotionValue(0);
  const sx = useSpring(nx, spring);
  const sy = useSpring(ny, spring);
  const glow = useSpring(lit, spring);
  const rotateX = useTransform(sy, (value) => -value * TILT);
  const rotateY = useTransform(sx, (value) => value * TILT);
  const z = useTransform(glow, (value) => -SINK * value);
  const sheen = useMotionTemplate`radial-gradient(42% 34% at ${useTransform(sx, (v) => ((v + 1) / 2) * 100)}% ${useTransform(sy, (v) => ((v + 1) / 2) * 100)}%, rgba(9, 14, 28, ${useTransform(glow, (v) => (SHADE / 100) * 0.55 * v)}) 0%, rgba(9, 14, 28, 0) 100%), radial-gradient(52% 42% at ${useTransform(sx, (v) => (1 - (v + 1) / 2) * 100)}% ${useTransform(sy, (v) => (1 - (v + 1) / 2) * 100)}%, rgba(255, 255, 255, ${useTransform(glow, (v) => (SHADE / 100) * 0.34 * v)}) 0%, rgba(255, 255, 255, 0) 100%)`;

  const track = (event: PointerEvent<HTMLDivElement>) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || reduce) return;
    nx.set(Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1)));
    ny.set(Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1)));
    lit.set(1);
  };
  const rest = () => {
    nx.set(0);
    ny.set(0);
    lit.set(0);
  };

  return (
    <div
      ref={frame}
      className={cn("relative [perspective:800px]", className)}
      onPointerMove={track}
      onPointerLeave={rest}
      onPointerCancel={rest}
    >
      <motion.div
        className="relative h-full w-full"
        style={reduce ? undefined : { rotateX, rotateY, z, transformStyle: "preserve-3d" }}
      >
        {children}
        {!reduce && <motion.span aria-hidden className="pointer-events-none absolute inset-0 z-[3] rounded-[inherit]" style={{ backgroundImage: sheen }} />}
      </motion.div>
    </div>
  );
}
