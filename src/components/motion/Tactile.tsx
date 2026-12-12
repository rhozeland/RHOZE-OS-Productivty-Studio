/**
 * Tactile controls shared across Discover, Backer, Launch Helper, and boards.
 * Each one uses the same two springs so the app feels like one object, not six widgets.
 */
import { useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { SPRING_BOUNCE, SPRING_SNAP } from "@/lib/motion-springs";

export function ProgressPill({
  value,
  label,
}: {
  value: number;
  label?: string;
}) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className="min-w-0 space-y-1">
      {label && (
        <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          <span className="truncate">{label}</span>
          <span className="tabular-nums">{Math.round(width)}%</span>
        </div>
      )}
      {/* The track is the groove. The dark fill springs to the current step. */}
      <div className="h-2 overflow-hidden rounded-full bg-black/10">
        <motion.div
          className="h-full rounded-full bg-[#231F20]"
          initial={{ width: 0 }}
          animate={{ width: `${width}%` }}
          transition={SPRING_BOUNCE}
        />
      </div>
    </div>
  );
}

export function FollowPill({
  following,
  onChange,
  followBack = false,
}: {
  following: boolean;
  onChange: (next: boolean) => void;
  /** When they already follow you, the resting label is "Follow back". */
  followBack?: boolean;
}) {
  const label = following ? "Following" : followBack ? "Follow back" : "Follow";
  return (
    <motion.button
      type="button"
      layout
      transition={SPRING_SNAP}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onChange(!following);
      }}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-xs font-medium",
        following ? "bg-[#231F20] text-white" : "border border-black/10 bg-white/90 text-[#231F20]",
      )}
      aria-pressed={following}
    >
      <motion.span
        key={label}
        initial={{ y: 8, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_BOUNCE}
      >
        {label}
      </motion.span>
    </motion.button>
  );
}

export function TiltCard({
  children,
  className,
  action,
}: {
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0, active: false });

  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const px = (event.clientX - box.left) / box.width;
    const py = (event.clientY - box.top) / box.height;
    // A light lean, like tipping a postcard, not a full spin.
    setTilt({ x: (py - 0.5) * -7, y: (px - 0.5) * 8, active: true });
  };

  return (
    <div className="[perspective:1200px]">
      <motion.div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={() => setTilt({ x: 0, y: 0, active: false })}
        animate={{ rotateX: tilt.x, rotateY: tilt.y }}
        transition={SPRING_SNAP}
        style={{ transformStyle: "preserve-3d" }}
        className={cn("relative", className)}
      >
        {children}
        {action && (
          <motion.div
            className="pointer-events-none absolute inset-x-3 bottom-3"
            animate={{ opacity: tilt.active ? 1 : 0, y: tilt.active ? 0 : 8 }}
            transition={SPRING_SNAP}
          >
            {action}
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}

export function SpringStepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  label: string;
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-black/10 bg-white p-1">
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        transition={SPRING_SNAP}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#231F20] disabled:opacity-30"
        disabled={value <= min}
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(clamp(Number((value - step).toFixed(2))))}
      >
        <Minus className="h-4 w-4" />
      </motion.button>
      <motion.span
        key={value}
        initial={{ y: 6, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={SPRING_BOUNCE}
        className="min-w-[3.5rem] text-center text-sm font-medium tabular-nums text-[#231F20]"
      >
        {value}
      </motion.span>
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        transition={SPRING_SNAP}
        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-[#231F20] disabled:opacity-30"
        disabled={value >= max}
        aria-label={`Increase ${label}`}
        onClick={() => onChange(clamp(Number((value + step).toFixed(2))))}
      >
        <Plus className="h-4 w-4" />
      </motion.button>
    </div>
  );
}

export function SelectPills<T extends string>({
  value,
  options,
  onChange,
  layoutId,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (next: T) => void;
  layoutId: string;
}) {
  return (
    <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-black/10 bg-white/80 p-1 scrollbar-none">
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={cn(
              "relative inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-xs font-medium",
              active ? "text-white" : "text-[#231F20]/70",
            )}
            aria-pressed={active}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-[#231F20]"
                transition={SPRING_SNAP}
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export type BoardView = "list" | "grid" | "board";

export function ViewMorphToggle({
  value,
  onChange,
}: {
  value: BoardView;
  onChange: (next: BoardView) => void;
}) {
  const options: { id: BoardView; label: string }[] = [
    { id: "list", label: "List" },
    { id: "grid", label: "Grid" },
    { id: "board", label: "SmartBoard" },
  ];
  return (
    <SelectPills value={value} options={options} onChange={onChange} layoutId="rhoze-view-morph" />
  );
}
