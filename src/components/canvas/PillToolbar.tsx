/**
 * Floating black pill for canvas tools. Its width springs when options
 * appear, and one white pill slides to whichever tool is active.
 */
import { forwardRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export const PillToolbar = ({ children, className, label = "Canvas tools" }: { children: ReactNode; className?: string; label?: string }) => (
  <div className={cn("pointer-events-none inset-x-0 z-40 flex justify-center px-3", className ?? "fixed bottom-20 md:bottom-6")}>
    <motion.div
      layout
      transition={spring}
      role="toolbar"
      aria-label={label}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-black px-1.5 py-1.5 text-white shadow-lg"
    >
      {children}
    </motion.div>
  </div>
);

interface ToolProps {
  icon: LucideIcon;
  label: string;
  /** Show the label beside the icon. */
  text?: boolean;
  active?: boolean;
  /** Shared id of the sliding white pill for this toolbar. */
  groupId?: string;
  onClick?: () => void;
  onHover?: () => void;
}

export const PillTool = forwardRef<HTMLButtonElement, ToolProps>(
  ({ icon: Icon, label, text, active, groupId = "pill-tool", onClick, onHover, ...rest }, ref) => (
    <motion.button
      ref={ref}
      layout
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      whileTap={{ scale: 0.95 }}
      transition={spring}
      onClick={onClick}
      onMouseEnter={onHover}
      onFocus={onHover}
      className={cn("relative flex h-9 shrink-0 items-center justify-center rounded-full text-xs font-medium", text ? "gap-1.5 px-3" : "w-9", !active && "hover:bg-white/15")}
      {...(rest as object)}
    >
      {active && <motion.span layoutId={groupId} transition={spring} className="absolute inset-0 rounded-full bg-white" />}
      <span className={cn("relative z-10 flex items-center gap-1.5", active ? "text-black" : "text-white")}>
        <Icon className="h-4 w-4" />
        {text && label}
      </span>
    </motion.button>
  ),
);
PillTool.displayName = "PillTool";

export const PillDivider = () => <motion.span layout className="mx-1 h-5 w-px shrink-0 bg-white/25" />;
