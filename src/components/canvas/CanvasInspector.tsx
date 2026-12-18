/**
 * Slide-in inspector for the selected canvas card. Edits are sent on every
 * keystroke; the caller saves them (debounced). Drafts live here so a
 * background refresh never rewinds what is being typed.
 */
import { useEffect, useState, type SyntheticEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export const BRAND_SWATCHES = ["#F24CAE", "#7CD5F0", "#F78D11", "#70CDA9", "#F9A8D4", "#C4B5FD", "#FFFFFF"];

export interface InspectorPatch { title?: string; text?: string; color?: string }

interface Props {
  /** The selected card, or null when nothing is selected. */
  targetId: string | null;
  label?: string;
  /** A field shows only when its value is defined. */
  title?: string;
  text?: string;
  color?: string | null;
  colors?: string[];
  onChange: (patch: InspectorPatch) => void;
  onClose: () => void;
  className?: string;
}

const stop = (e: SyntheticEvent) => e.stopPropagation();

const CanvasInspector = ({ targetId, label = "Card", title, text, color, colors = BRAND_SWATCHES, onChange, onClose, className }: Props) => {
  const [draft, setDraft] = useState({ title: title ?? "", text: text ?? "", color: color ?? "" });

  useEffect(() => {
    setDraft({ title: title ?? "", text: text ?? "", color: color ?? "" });
    // Re-seed only when another card is selected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId]);

  useEffect(() => {
    if (!targetId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [targetId, onClose]);

  const set = (patch: InspectorPatch) => { setDraft((d) => ({ ...d, ...patch })); onChange(patch); };

  return (
    <AnimatePresence>
      {targetId && (
        <motion.aside
          key="inspector"
          aria-label="Card inspector"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={spring}
          onMouseDown={stop}
          onPointerDown={stop}
          onClick={stop}
          className={cn(
            "rz-inspector z-50 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-5 overflow-y-auto rounded-3xl border p-5",
            className ?? "fixed bottom-24 right-3 top-20",
          )}
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
            <button type="button" onClick={onClose} aria-label="Close inspector" className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>

          {title !== undefined && (
            <label className="block text-xs text-muted-foreground">
              Title
              <input
                value={draft.title}
                onChange={(e) => set({ title: e.target.value })}
                placeholder="Untitled"
                className="mt-1.5 w-full rounded-xl border border-border bg-background/70 px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/40"
              />
            </label>
          )}

          {text !== undefined && (
            <label className="block text-xs text-muted-foreground">
              Text
              <textarea
                value={draft.text}
                onChange={(e) => set({ text: e.target.value })}
                rows={6}
                placeholder="Write something"
                className="mt-1.5 w-full resize-none rounded-xl border border-border bg-background/70 px-3 py-2 text-sm text-foreground outline-none focus:border-foreground/40"
              />
            </label>
          )}

          {color !== undefined && (
            <div>
              <p className="text-xs text-muted-foreground">Color</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Color ${c}`}
                    aria-pressed={draft.color === c}
                    onClick={() => set({ color: c })}
                    className={cn("h-7 w-7 rounded-full border transition-transform hover:scale-110", draft.color === c ? "border-foreground ring-2 ring-foreground/15" : "border-border")}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

export default CanvasInspector;
