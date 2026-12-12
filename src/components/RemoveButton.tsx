/**
 * Two-step remove: a minus that turns into a trash can on hover or first
 * click, and removes on the second click.
 */
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Trash2 } from "lucide-react";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

interface Props { onRemove: () => void; label?: string; className?: string }

const RemoveButton = ({ onRemove, label = "Remove", className }: Props) => {
  const [hover, setHover] = useState(false);
  const [armed, setArmed] = useState(false);
  const trash = hover || armed;
  const disarm = () => { setHover(false); setArmed(false); };
  return (
    <motion.button
      type="button"
      aria-label={armed ? `Confirm: ${label}` : label}
      title={armed ? "Click again to remove" : label}
      whileTap={{ scale: 0.95 }}
      transition={spring}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={disarm}
      onBlur={disarm}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (armed) { disarm(); onRemove(); } else setArmed(true);
      }}
      className={cn(
        "grid h-7 w-7 place-items-center rounded-full shadow-sm backdrop-blur-sm transition-colors",
        armed ? "bg-destructive text-destructive-foreground" : "bg-card/85 text-foreground",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={trash ? "trash" : "minus"}
          initial={{ opacity: 0, scale: 0.4, rotate: trash ? -30 : 0 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.4 }}
          transition={{ ...spring, duration: 0.25 }}
          className="grid place-items-center"
        >
          {trash ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
};

export default RemoveButton;
