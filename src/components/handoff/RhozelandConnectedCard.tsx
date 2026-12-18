/**
 * Shows the rhozeland.com account next to RhozeOS credits.
 * The two balances stay in their own ledgers. The total is just both numbers added up
 * so the person can see them in one place.
 */
import { Link } from "react-router-dom";
import { Coins, Link2 } from "lucide-react";
import { useRhozelandRewards } from "@/hooks/useRhozelandRewards";

const money = (value: number) => Math.round(value).toLocaleString();

export function RhozelandAccountBadge({ forceDemo = false }: { forceDemo?: boolean }) {
  const { view } = useRhozelandRewards(forceDemo);
  if (!view) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
      <Link2 className="h-3 w-3" />
      rhozeland.com
    </span>
  );
}

function handleLine(view: { username: string | null; email: string; location: string | null }) {
  const name = view.username ? `@${view.username}` : view.email;
  if (!view.location) return name;
  return `${name} · ${view.location}`;
}

function CardHeading({ demo }: { demo: boolean }) {
  return (
    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
      <Link2 className="h-3.5 w-3.5" />
      Connected to rhozeland.com
      {demo ? <span className="text-muted-foreground">· Preview</span> : null}
    </p>
  );
}

function PointsLedger({ rows }: { rows: { id: string; reason: string; amount: number }[] }) {
  if (!rows.length) return null;
  return (
    <ul className="mt-4 divide-y divide-border/70 rounded-2xl border border-border/70">
      {rows.map((entry) => (
        <li key={entry.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
          <span className="text-foreground/90">{entry.reason}</span>
          <span className="tabular-nums font-medium text-foreground">
            {entry.amount > 0 ? "+" : ""}
            {money(entry.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function PreviewLinks() {
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      Sample person for the preview.{" "}
      <Link to="/credits?tab=how&demo=1" className="underline underline-offset-2">Rewards page</Link>
      {" · "}
      <Link to="/profile?demo=1" className="underline underline-offset-2">Profile</Link>
    </p>
  );
}

export function RhozelandConnectedCard({
  forceDemo = false,
  compact = false,
}: {
  forceDemo?: boolean;
  compact?: boolean;
}) {
  const { view, isLoading } = useRhozelandRewards(forceDemo);
  if (isLoading) return null;
  if (!view) return null;

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardHeading demo={view.demo} />
          <h2 className="mt-1 font-display text-2xl text-foreground">{view.displayName}</h2>
          <p className="text-sm text-muted-foreground">{handleLine(view)}</p>
          {view.headline ? <p className="mt-1 text-sm text-foreground/80">{view.headline}</p> : null}
        </div>
        <Coins className="h-5 w-5 text-primary" />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Balance label="Together" value={money(view.combined)} emphasize />
        <Balance label="RhozeOS credits" value={money(view.appCredits)} />
        <Balance label="rhozeland.com" value={money(view.pointsBalance)} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        RhozeOS credits and rhozeland.com points stay in their own books. Together is both numbers
        on one line so you can see the full rewards picture.
      </p>
      {compact ? null : <PointsLedger rows={view.ledger} />}
      {view.demo ? <PreviewLinks /> : null}
    </section>
  );
}

function Balance({ label, value, emphasize = false }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className={`rounded-2xl px-3 py-3 ${emphasize ? "bg-primary/10" : "bg-muted/50"}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 tabular-nums ${emphasize ? "text-2xl font-semibold" : "text-lg font-medium"}`}>{value}</p>
    </div>
  );
}
