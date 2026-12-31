/**
 * Fan pledge fields and the two pay rails.
 * Square is the card button. USDC is the Solana button beside it.
 */
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatCad } from "@/lib/backer-format";
import type { RewardTier } from "@/lib/pitch-db";
import { UsdcPayPanel } from "@/components/pitch/UsdcPayPanel";

export type PledgeFanFormProps = {
  projectId: string;
  signedIn: boolean;
  tiers: RewardTier[];
  amount: string;
  setAmount: (value: string) => void;
  amountCad: number;
  agreed: boolean;
  setAgreed: (value: boolean) => void;
  agreement: { data?: { version: string; body: string } | null; isPending: boolean };
  tier: RewardTier | null;
  error: string;
  busy: boolean;
  payReady: boolean;
  moreWays: boolean;
  setMoreWays: (value: boolean | ((open: boolean) => boolean)) => void;
  connected: boolean;
  devnetOn: boolean;
  onSquare: () => void;
  onUsdcPaid: (paid: { pledgeId: string; signature: string; amountCad: number }) => void;
  onUsdcError: (message: string) => void;
  onDevnet: () => void;
};

export function PledgeFanForm(form: PledgeFanFormProps) {
  const location = useLocation();
  // After sign-in, return to this pitch with the Back sheet already open.
  const signInTo = `/auth?redirect=${encodeURIComponent(`${location.pathname}?back=1`)}`;
  return (
    <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); form.onSquare(); }}>
      {/* Four steps so a first-time backer can see the whole payment path. */}
      <ol className="space-y-1 text-sm font-light text-muted-foreground">
        <li>1. Pick a reward or enter an amount in CAD.</li>
        <li>2. Sign in if you are not already.</li>
        <li>3. Agree, then pay with Square or USDC.</li>
        <li>4. The pledge counts after payment is confirmed.</li>
      </ol>
      <SignInNote signedIn={form.signedIn} to={signInTo} />
      <TierPicks tiers={form.tiers} amount={form.amount} onPick={form.setAmount} />
      <label className="block space-y-2">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Amount in CAD</span>
        <Input inputMode="decimal" value={form.amount} onChange={(event) => form.setAmount(event.target.value)} placeholder="100" className="h-12 rounded-2xl text-lg tabular-nums" />
      </label>
      <RewardNote tier={form.tier} />
      <TotalNote amountCad={form.amountCad} />
      <AgreementBox agreement={form.agreement} />
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={form.agreed} onCheckedChange={(value) => form.setAgreed(value === true)} className="mt-0.5" />
        <span>I agree</span>
      </label>
      {/* Square and USDC both take a real payment. A missed goal refunds either rail. */}
      <p className="text-sm text-muted-foreground">Pay by card through Square or with USDC on Solana. The wallet pays the Solana network fee. If the goal is missed, a card refund goes back to the card and a USDC refund is owed to the wallet that paid. <a className="underline underline-offset-4" href="/agreements/backer">Read the agreement</a></p>
      {form.error && <p className="text-sm text-destructive">{form.error}</p>}
      {/* Square stays the card rail. USDC is the second rail, not a replacement. */}
      <Button type="submit" className="w-full rounded-full" disabled={form.busy || !form.payReady || !form.signedIn}>
        {form.busy ? "Opening checkout..." : "Pay with Card (Square)"}
      </Button>
      <UsdcPayPanel
        pitchId={form.projectId}
        amountCad={form.amountCad}
        rewardTier={form.tier?.name ?? null}
        disabled={form.busy || !form.payReady || !form.signedIn}
        onError={form.onUsdcError}
        onPaid={form.onUsdcPaid}
      />
      <DevnetLink form={form} />
    </form>
  );
}

function SignInNote({ signedIn, to }: { signedIn: boolean; to: string }) {
  if (signedIn) return null;
  return (
    <p className="rounded-2xl bg-muted px-4 py-3 text-sm">
      Sign in to back this pitch.{" "}
      <a className="underline underline-offset-4" href={to}>Sign in</a>
    </p>
  );
}

function RewardNote({ tier }: { tier: RewardTier | null }) {
  if (!tier) return null;
  return <p className="text-sm text-muted-foreground">Reward: {tier.name}. {tier.description}</p>;
}

function TotalNote({ amountCad }: { amountCad: number }) {
  if (!Number.isFinite(amountCad) || amountCad <= 0) return null;
  return <p className="text-sm">Total {formatCad(amountCad)} CAD. Where HST applies, it is included. Rhozeland Manifesto Design Inc. is the seller.</p>;
}

function TierPicks({ tiers, amount, onPick }: { tiers: RewardTier[]; amount: string; onPick: (value: string) => void }) {
  if (tiers.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {tiers.map((item) => (
        <button
          key={item.name}
          type="button"
          onClick={() => onPick(String(item.min_cad))}
          className={`rounded-full px-3 py-2 text-left text-sm ${amount === String(item.min_cad) ? "bg-[#231F20] text-white" : "bg-muted"}`}
        >
          <span className="block font-medium">{item.name}</span>
          <span className="block text-xs opacity-70">{formatCad(item.min_cad)}</span>
        </button>
      ))}
    </div>
  );
}

function AgreementBox({ agreement }: { agreement: { data?: { version: string; body: string } | null; isPending: boolean } }) {
  return (
    <div className="rounded-2xl bg-muted px-4 py-4">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Agreement {agreement.data?.version}</p>
      <p className="mt-2 max-h-28 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">
        {agreement.isPending ? "Loading the agreement." : agreement.data?.body || "The agreement could not load. Try again."}
      </p>
    </div>
  );
}

function DevnetLink({ form }: { form: PledgeFanFormProps }) {
  return (
    <>
      <button type="button" className="text-[11px] text-muted-foreground underline underline-offset-4" onClick={() => form.setMoreWays((open) => !open)}>
        More ways to back
      </button>
      {form.moreWays && (
        <section className="rounded-[24px] bg-white/70 p-4">
          <p className="text-xs font-light leading-relaxed text-muted-foreground">
            Optional practice transfer. Your pledge in Canadian dollars is already saved.
          </p>
          <Button type="button" variant="outline" className="mt-3 w-full rounded-full" disabled={form.busy || !form.payReady || !form.devnetOn} onClick={form.onDevnet}>
            {form.connected ? "Send a test transfer" : "Connect a wallet"}
          </Button>
        </section>
      )}
    </>
  );
}
