/**
 * The first Flow screen: pick the kinds of work you want to see.
 * Kept beside the swipe page so that page can stay a little smaller.
 */
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import FlowGuestCTA from "@/components/flow/FlowGuestCTA";
import { cn } from "@/lib/utils";

const CATEGORIES = ["music", "video", "photo"];

function shellClass(embedded: boolean) {
  if (embedded) return "h-full min-h-[520px]";
  return "min-h-[calc(100vh-3.5rem)] -m-4 md:-m-8";
}

function chipVariant(selected: boolean): "default" | "outline" {
  if (selected) return "default";
  return "outline";
}

export default function FlowCalibration(props: {
  embedded: boolean;
  selectedCategories: string[];
  onSelect: (category: string) => void;
  onFinish: () => void;
}) {
  return (
    <div className={cn(
      "relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-muted via-background to-muted/50",
      shellClass(props.embedded),
    )}>
      <div className="absolute top-20 left-1/4 w-64 h-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-20 right-1/4 w-72 h-72 bg-accent/5 rounded-full blur-3xl pointer-events-none" />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm text-center px-6"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="h-16 w-16 mx-auto mb-6 rounded-2xl bg-primary/10 flex items-center justify-center"
        >
          <Sparkles className="h-8 w-8 text-primary" />
        </motion.div>
        <h2 className="font-display text-xl font-bold text-foreground mb-2">What are you into?</h2>
        <p className="text-sm text-muted-foreground leading-relaxed mb-8 max-w-xs mx-auto">
          Calibrate your feed. Pick what inspires you.
        </p>
        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {CATEGORIES.map((cat) => (
            <Button
              key={cat}
              variant={chipVariant(props.selectedCategories.includes(cat))}
              size="sm"
              onClick={() => props.onSelect(cat)}
              className="capitalize rounded-full"
            >
              {cat}
            </Button>
          ))}
        </div>
        <Button onClick={props.onFinish} className="rounded-full px-8">
          Enter Flow
        </Button>
        <FlowGuestCTA variant="card" className="mt-8" />
      </motion.div>
    </div>
  );
}
