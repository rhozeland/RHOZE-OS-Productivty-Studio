/** Quiet, optional entry to the RhozeOS Launch Helper from a project's desk. */
import { Link } from "react-router-dom";
import { ArrowRight, Check, Rocket } from "lucide-react";

const LaunchCoinCard = ({
  projectId,
  mint,
  ticker,
  className = "",
}: {
  projectId: string;
  mint?: string | null;
  ticker?: string | null;
  className?: string;
}) => (
  <Link
    to={`/launch-helper/${projectId}`}
    className={`flex items-center gap-4 rounded-3xl border border-border bg-card/70 px-5 py-4 text-left transition-colors hover:bg-card ${className}`.trim()}
  >
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
      <Rocket className="h-4 w-4" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
        Tokenize this project (Optional)
        {mint && (
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-mint/25 px-2.5 py-0.5 text-xs font-medium text-foreground">
            <Check className="h-3 w-3" /> Tokenized{ticker ? ` · $${ticker}` : ""}
          </span>
        )}
      </span>
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {mint ? "This project is tokenized. Open the RhozeOS Launch Helper to review it." : "Optional. People can back this project just fine without it."}
      </span>
    </span>
    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
  </Link>
);

export default LaunchCoinCard;
