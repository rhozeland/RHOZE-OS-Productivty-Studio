/** Grid / List switch with a sliding pill behind the active option. */
import { motion } from "framer-motion";
import { LayoutGrid, List } from "lucide-react";
import { spring } from "@/lib/motion";

export type ListingView = "grid" | "list";
export const parseView = (value: string | null, fallback: ListingView): ListingView =>
  value === "grid" || value === "list" ? value : fallback;

const OPTIONS = [{ id: "grid", label: "Grid view", Icon: LayoutGrid }, { id: "list", label: "List view", Icon: List }] as const;

const ViewToggle = ({ value, onChange, id = "view-toggle" }: { value: ListingView; onChange: (next: ListingView) => void; id?: string }) => (
  <div role="group" aria-label="Layout" className="inline-flex items-center gap-0.5 rounded-full border border-border bg-card/70 p-1">
    {OPTIONS.map(({ id: key, label, Icon }) => {
      const active = value === key;
      return (
        <motion.button
          key={key}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={active}
          whileTap={{ scale: 0.95 }}
          transition={spring}
          onClick={() => onChange(key)}
          className="relative grid h-8 w-9 place-items-center rounded-full"
        >
          {active && <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-full bg-foreground" />}
          <Icon className={`relative z-10 h-4 w-4 ${active ? "text-background" : "text-muted-foreground"}`} />
        </motion.button>
      );
    })}
  </div>
);

export default ViewToggle;
