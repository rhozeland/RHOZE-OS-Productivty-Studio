/**
 * The private project page. Only render this after canOpenStudio is true.
 */
import { Link } from "react-router-dom";

export function ManagePitchLink({ pitchId, className }: { pitchId: string; className?: string }) {
  return (
    <Link
      to={`/pitch/${pitchId}/studio`}
      className={className ?? "text-xs font-medium uppercase tracking-[0.14em] text-[#231F20]/55 underline-offset-4 hover:underline"}
    >
      Manage
    </Link>
  );
}
