/**
 * Shared spring controls: progress pill, follow pill, 3D tilt,
 * plus/minus stepper, and glowing select pills.
 */
import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { spring, springSnap } from "@/lib/motion";
import { followPillLabel } from "@/lib/public-showcase";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

const FOLLOW_KEY = "rhoze-follow-pills";

function readFollows(): Record<string, boolean> {
  if (typeof sessionStorage === "undefined") return {};
  try {
    const parsed = JSON.parse(sessionStorage.getItem(FOLLOW_KEY) || "{}") as Record<string, boolean>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Funding or step bar. The pill springs along a real percentage. */
export function ProgressPill({
  value,
  label,
  caption,
}: {
  value: number;
  label?: string;
  caption?: string;
}) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const shown = label ?? `${Math.round(pct)}%`;
  return (
    <div className="min-w-0">
      <div
        className="relative h-9"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label={caption ?? shown}
      >
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-black/10">
          <motion.div
            className="h-full rounded-full bg-[#231F20]"
            initial={false}
            animate={{ width: `${pct}%` }}
            transition={springSnap}
          />
        </div>
        <motion.span
          className="absolute top-1/2 z-10 flex h-8 min-w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white px-2.5 text-[11px] font-medium tabular-nums text-[#231F20] shadow-[0_8px_20px_-12px_rgba(35,31,32,0.7)]"
          initial={false}
          animate={{ left: `clamp(0px, ${pct}%, calc(100% - 2.75rem))` }}
          transition={springSnap}
        >
          {shown}
        </motion.span>
      </div>
      {caption && <p className="mt-1 text-[11px] text-muted-foreground">{caption}</p>}
    </div>
  );
}

/** Follow, Follow back, or Following. The label springs in place. */
export function FollowPill({
  id,
  followsYou = false,
  className,
}: {
  id: string;
  followsYou?: boolean;
  className?: string;
}) {
  const [following, setFollowing] = useState(() => readFollows()[id] ?? false);
  const label = followPillLabel(following, followsYou);

  const toggle = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.preventDefault();
    event.stopPropagation();
    setFollowing((current) => {
      const next = !current;
      const saved = readFollows();
      saved[id] = next;
      sessionStorage.setItem(FOLLOW_KEY, JSON.stringify(saved));
      return next;
    });
  };

  return (
    <motion.button
      type="button"
      aria-pressed={following}
      onClick={toggle}
      whileTap={{ scale: 0.96 }}
      transition={springSnap}
      className={cn(
        "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-medium",
        following ? "bg-[#231F20] text-white" : "bg-white text-[#231F20] shadow-sm",
        className,
      )}
    >
      <motion.span key={label} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={springSnap}>
        {label}
      </motion.span>
    </motion.button>
  );
}

/**
 * One glowing pill. Sharing layoutId lets the highlight slide
 * between choices with no jump.
 */
export function SelectPill({
  active,
  layoutId,
  children,
  href,
  replace,
  onClick,
  className,
  ariaLabel,
}: {
  active: boolean;
  layoutId: string;
  children: ReactNode;
  href?: string;
  replace?: boolean;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}) {
  const classNames = cn(
    "relative inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium",
    active ? "text-background" : "text-foreground",
    className,
  );
  const body = (
    <>
      {active && (
        <motion.span
          layoutId={layoutId}
          transition={springSnap}
          className="absolute inset-0 rounded-full bg-foreground shadow-[0_0_22px_rgba(242,76,174,0.45)]"
        />
      )}
      <span className="relative z-10 min-w-0">{children}</span>
    </>
  );
  if (href) {
    return (
      <Link to={href} replace={replace} aria-current={active ? "true" : undefined} aria-label={ariaLabel} className={classNames}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" aria-pressed={active} aria-label={ariaLabel} onClick={onClick} className={classNames}>
      {body}
    </button>
  );
}

/** Plus / minus around a number. Buttons stay at least 44px. */
export function AmountStepper({
  id,
  value,
  onChange,
  step = 5,
  min = 1,
  label = "Amount",
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  step?: number;
  min?: number;
  label?: string;
}) {
  const current = Number(value);
  const base = Number.isFinite(current) ? current : 0;
  const nudge = (direction: number) => {
    const next = Math.max(min, Math.round((base + direction * step) * 100) / 100);
    onChange(String(next));
  };
  return (
    <div className="flex min-w-0 items-center gap-2">
      <motion.button
        type="button"
        aria-label={`Decrease ${label}`}
        whileTap={{ scale: 0.94 }}
        transition={springSnap}
        onClick={() => nudge(-1)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground"
      >
        <Minus className="h-4 w-4" />
      </motion.button>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 min-w-0 border-input bg-card text-center tabular-nums text-foreground"
      />
      <motion.button
        type="button"
        aria-label={`Increase ${label}`}
        whileTap={{ scale: 0.94 }}
        transition={springSnap}
        onClick={() => nudge(1)}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground"
      >
        <Plus className="h-4 w-4" />
      </motion.button>
    </div>
  );
}

/**
 * perspective 1200px tilt. Hover and tap lift a soft sheen
 * so the card reveals itself without a layout jump.
 */
export function TiltFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-10, 10]), spring);
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [8, -8]), spring);

  const track = (clientX: number, clientY: number) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    pointerX.set((clientX - box.left) / box.width - 0.5);
    pointerY.set((clientY - box.top) / box.height - 0.5);
  };

  return (
    <div ref={ref} className={cn("group/tilt min-w-0 [perspective:1200px]", className)}>
      <motion.div
        className="relative h-full [transform-style:preserve-3d]"
        style={{ rotateX, rotateY }}
        onMouseMove={(event) => track(event.clientX, event.clientY)}
        onMouseLeave={() => {
          pointerX.set(0);
          pointerY.set(0);
        }}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          if (touch) track(touch.clientX, touch.clientY);
        }}
      >
        {children}
        {/* Sheen shows on hover and tap, so the card reveals without moving layout. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(180px_circle_at_30%_20%,rgba(255,255,255,0.55),transparent_70%)] opacity-0 transition-opacity duration-300 group-hover/tilt:opacity-100 group-active/tilt:opacity-100"
        />
      </motion.div>
    </div>
  );
}
