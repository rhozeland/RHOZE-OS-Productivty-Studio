/**
 * A paid supporter can open the receipt and the agreement they accepted.
 */
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import BackerShell from "@/components/backer/BackerShell";
import { formatCad } from "@/lib/backer-format";
import { loadAgreementVersion, listMyPledges } from "@/lib/pitch-db";
import { useAuth } from "@/contexts/AuthContext";

const PledgeReceiptPage = () => {
  const { pledgeId } = useParams();
  const { user } = useAuth();
  const pledges = useQuery({ queryKey: ["my-pledges"], queryFn: listMyPledges, enabled: !!user });
  const pledge = (pledges.data ?? []).find((row) => row.id === pledgeId);
  const agreement = useQuery({
    queryKey: ["pledge-agreement", pledge?.agreement_version],
    queryFn: () => loadAgreementVersion(pledge!.agreement_version),
    enabled: !!pledge?.agreement_version,
  });

  if (!user) {
    return (
      <BackerShell>
        <h1 className="font-display text-4xl">Receipt</h1>
        <p className="mt-3 text-sm">Sign in to open your receipt.</p>
      </BackerShell>
    );
  }

  if (pledges.isPending) {
    return <BackerShell><p className="text-sm">Loading the receipt.</p></BackerShell>;
  }

  if (!pledge) {
    return (
      <BackerShell>
        <h1 className="font-display text-4xl">Receipt</h1>
        <p className="mt-3 text-sm">This receipt is not on your account.</p>
        <Link className="mt-4 inline-block text-sm underline" to="/pitch/pledges">Back to my pledges</Link>
      </BackerShell>
    );
  }

  return (
    <BackerShell>
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Receipt</p>
      <h1 className="mt-2 font-display text-4xl">{formatCad(pledge.amount_cad)}</h1>
      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex justify-between gap-4"><dt>Status</dt><dd>{pledge.status}</dd></div>
        <div className="flex justify-between gap-4"><dt>Reward</dt><dd>{pledge.reward_tier || "Pledge"}</dd></div>
        <div className="flex justify-between gap-4"><dt>Paid with</dt><dd>{pledge.tx_signature ? "USDC on Solana" : "Card through Square"}</dd></div>
        <div className="flex justify-between gap-4"><dt>Agreement</dt><dd>{pledge.agreement_version}</dd></div>
        <div className="flex justify-between gap-4"><dt>Accepted</dt><dd>{pledge.agreement_accepted_at}</dd></div>
        <div className="flex justify-between gap-4"><dt>Seller</dt><dd>Rhozeland Manifesto Design Inc.</dd></div>
      </dl>
      <section className="mt-8 rounded-2xl bg-muted px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Accepted terms</p>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{agreement.data?.body || "Loading the accepted terms."}</p>
      </section>
      <Link className="mt-6 inline-block text-sm underline" to={`/pitch/${pledge.pitch_id}`}>Open the pitch</Link>
    </BackerShell>
  );
};

export default PledgeReceiptPage;
