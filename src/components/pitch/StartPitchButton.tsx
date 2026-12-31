import { Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

/** Page actions show their label; navigation can opt into a compact plus. */
export function StartPitchButton({ className, onClick, iconOnly = false }: { className?: string; onClick?: () => void; iconOnly?: boolean }) {
  return (
    <Link
      to="/pitch/new"
      aria-label="Start pitch"
      title="Start pitch"
      onClick={onClick}
      className={cn("rz-start-pitch inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-[#231F20] text-white transition-colors hover:bg-[#231F20]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", iconOnly ? "h-11 w-11" : "max-w-full px-5 py-2 text-sm font-medium", className)}
    >
      {iconOnly ? <Plus className="h-5 w-5" aria-hidden="true" /> : "Start pitch"}
    </Link>
  );
}