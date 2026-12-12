/** Grid / SmartBoard / List switch. One pill slides between the three. */
import { motion } from "framer-motion";
import { LayoutGrid, List, PanelsTopLeft } from "lucide-react";
import { springSnap } from "@/lib/motion";

export type ListingView = "grid" | "board" | "list";
export const parseView = (value: string | null, fallback: ListingView): ListingView =>
  value === "grid" || value === "board" || value === "list" ? value : fallback;

const OPTIONS = [
  { id: "grid", label: "Grid view", Icon: LayoutGrid },
  { id: "board", label: "SmartBoard view", Icon: PanelsTopLeft },
  { id: "list", label: "List view", Icon: List },
] as const;

const ViewToggle = ({ value, onChange, id = "view-toggle" }: { value: ListingView; onChange: (next: ListingView) => void; id?: string }) => (
  <div role="group" aria-label="Layout" className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-border bg-card/70 p-1">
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
          transition={springSnap}
          onClick={() => onChange(key)}
          className="relative grid h-11 w-11 place-items-center rounded-full"
        >
          {active && <motion.span layoutId={id} transition={springSnap} className="absolute inset-0 rounded-full bg-foreground shadow-[0_0_18px_rgba(242,76,174,0.4)]" />}
          <Icon className={`relative z-10 h-4 w-4 ${active ? "text-background" : "text-muted-foreground"}`} />
        </motion.button>
      );
    })}
  </div>
);

export default ViewToggle;
