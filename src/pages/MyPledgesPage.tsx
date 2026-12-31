/**
 * Pledges the signed-in backer has recorded.
 */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import BackerShell from "@/components/backer/BackerShell";
import { formatCad } from "@/lib/backer-format";
import { listMyPledges } from "@/lib/pitch-db";
import { formatRateTime } from "@/components/trust/LiveRate";
import { DATA_UNAVAILABLE } from "@/lib/coingecko";

const MyPledgesPage = () => {
  const pledges = useQuery({ queryKey: ["my-pledges"], queryFn: listMyPledges });
  return (
    <BackerShell>
      <h1 className="font-display text-4xl text-[#231F20]">Backed projects</h1>
      <p className="mt-2 text-sm text-[#231F20]/70">A pledge shows as paid after Square or the USDC transfer is confirmed. If the goal is missed, a card refund goes back to the card and a USDC refund is owed to the wallet that paid.</p>
      {pledges.isError && <p className="mt-4 text-sm text-destructive">Your pledges could not load.</p>}
      <ul className="mt-6 space-y-3">
        {(pledges.data ?? []).map((pledge) => (
          <li key={pledge.id} className="rounded-[22px] bg-white px-4 py-4 text-sm text-[#231F20] ring-1 ring-[#231F20]/10">
            <Link to={`/pitch/${pledge.pitch_id}`} className="font-medium underline underline-offset-2">{formatCad(pledge.amount_cad)}</Link>
            <p className="mt-1 text-muted-foreground">{pledge.status} · agreement {pledge.agreement_version}</p>
            {/* A paid supporter can open the receipt and the terms they accepted. */}
            <Link to={`/pitch/pledges/${pledge.id}`} className="mt-2 inline-block text-xs underline underline-offset-2">Open receipt</Link>
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              {pledge.cad_sol_rate != null ? `${formatCad(pledge.cad_sol_rate)} per SOL` : DATA_UNAVAILABLE} · {formatRateTime(pledge.rate_at)}
            </p>
          </li>
        ))}
      </ul>
      {pledges.data?.length === 0 && (
        <div className="mt-6">
          <p className="text-sm text-muted-foreground">You have not backed a project yet.</p>
          <Link to="/pitch?view=grid" className="mt-4 inline-flex h-12 items-center rounded-full bg-[#231F20] px-5 text-sm font-medium text-white">See projects</Link>
        </div>
      )}
    </BackerShell>
  );
};

export default MyPledgesPage;
