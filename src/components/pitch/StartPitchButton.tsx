import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/** Compact create action; the accessible name keeps its purpose clear. */
export function StartPitchButton({ className, onClick }: { className?: string; onClick?: () => void }) {
  return (
    <Link
      to="/pitch/new"
      aria-label="Start a Pitch"
      title="Start a Pitch"
      onClick={onClick}
      className={cn("inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-colors hover:bg-foreground/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", className)}
    >
      <Plus className="h-5 w-5" aria-hidden="true" />
    </Link>
  );
}