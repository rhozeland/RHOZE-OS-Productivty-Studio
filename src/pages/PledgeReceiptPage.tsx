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

  if (!user) return <ReceiptMessage title="Receipt" body="Sign in to open your receipt." />;
  if (pledges.isPending) return <BackerShell><p className="text-sm">Loading the receipt.</p></BackerShell>;
  if (!pledge) return <ReceiptMessage title="Receipt" body="This receipt is not on your account." back />;
  return <ReceiptBody pledge={pledge} terms={agreement.data?.body} />;
};

function ReceiptMessage({ title, body, back = false }: { title: string; body: string; back?: boolean }) {
  return (
    <BackerShell>
      <h1 className="font-display text-4xl">{title}</h1>
      <p className="mt-3 text-sm">{body}</p>
      {back && <Link className="mt-4 inline-block text-sm underline" to="/pitch/pledges">Back to backed projects</Link>}
    </BackerShell>
  );
}

function ReceiptBody({ pledge, terms }: { pledge: { amount_cad: number; status: string; reward_tier: string | null; tx_signature: string | null; agreement_version: string; agreement_accepted_at: string | null; pitch_id: string }; terms?: string }) {
  const rail = pledge.tx_signature ? "USDC on Solana" : "Card through Square";
  return (
    <BackerShell>
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Receipt</p>
      <h1 className="mt-2 font-display text-4xl">{formatCad(pledge.amount_cad)}</h1>
      <dl className="mt-6 space-y-2 text-sm">
        <ReceiptRow label="Status" value={pledge.status} />
        <ReceiptRow label="Reward" value={pledge.reward_tier || "Pledge"} />
        <ReceiptRow label="Paid with" value={rail} />
        <ReceiptRow label="Agreement" value={pledge.agreement_version} />
        <ReceiptRow label="Accepted" value={pledge.agreement_accepted_at || ""} />
        <ReceiptRow label="Seller" value="Rhozeland Manifesto Design Inc." />
      </dl>
      <section className="mt-8 rounded-2xl bg-muted px-4 py-4">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Accepted terms</p>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{terms || "Loading the accepted terms."}</p>
      </section>
      <Link className="mt-6 inline-block text-sm underline" to={`/pitch/${pledge.pitch_id}`}>Open the pitch</Link>
    </BackerShell>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4"><dt>{label}</dt><dd>{value}</dd></div>;
}

export default PledgeReceiptPage;
