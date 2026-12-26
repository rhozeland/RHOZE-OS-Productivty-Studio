/**
 * Fan pledge fields and the two pay rails.
 * Square is the card button. USDC is the Solana button beside it.
 */
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatCad } from "@/lib/backer-format";
import type { RewardTier } from "@/lib/pitch-db";
import { UsdcPayPanel } from "@/components/pitch/UsdcPayPanel";

export function PledgeFanForm({
  projectId, tiers, amount, setAmount, amountCad, amountOk, agreed, setAgreed,
  agreement, tier, error, busy, payReady, moreWays, setMoreWays, connected, devnetOn,
  onSquare, onUsdcPaid, onUsdcError, onDevnet,
}: {
  projectId: string;
  tiers: RewardTier[];
  amount: string;
  setAmount: (value: string) => void;
  amountCad: number;
  amountOk: boolean;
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
}) {
  return (
    <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); onSquare(); }}>
      <TierPicks tiers={tiers} amount={amount} onPick={setAmount} />
      <label className="block space-y-2">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Amount in CAD</span>
        <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="100" className="h-12 rounded-2xl text-lg tabular-nums" />
      </label>
      {tier && <p className="text-sm text-muted-foreground">Reward: {tier.name}. {tier.description}</p>}
      <AgreementBox agreement={agreement} />
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={agreed} onCheckedChange={(value) => setAgreed(value === true)} className="mt-0.5" />
        <span>I agree</span>
      </label>
      <p className="text-sm text-muted-foreground">If the goal isn't met, you're fully refunded. <a className="underline underline-offset-4" href="/agreements/backer">Read the agreement</a></p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {/* Square stays the card rail. USDC is the second rail, not a replacement. */}
      <Button type="submit" className="w-full rounded-full" disabled={busy || !payReady}>
        {busy ? "Opening checkout..." : "Pay with Card (Square)"}
      </Button>
      <UsdcPayPanel
        pitchId={projectId}
        amountCad={amountCad}
        rewardTier={tier?.name ?? null}
        disabled={busy || !payReady}
        onError={onUsdcError}
        onPaid={onUsdcPaid}
      />
      <DevnetLink moreWays={moreWays} setMoreWays={setMoreWays} connected={connected} disabled={busy || !payReady || !devnetOn} onDevnet={onDevnet} />
    </form>
  );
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
      <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">
        {agreement.isPending ? "Loading the agreement." : agreement.data?.body || "The agreement could not load. Try again."}
      </p>
    </div>
  );
}

function DevnetLink({
  moreWays, setMoreWays, connected, disabled, onDevnet,
}: {
  moreWays: boolean;
  setMoreWays: (value: boolean | ((open: boolean) => boolean)) => void;
  connected: boolean;
  disabled: boolean;
  onDevnet: () => void;
}) {
  return (
    <>
      <button type="button" className="text-[11px] text-muted-foreground underline underline-offset-4" onClick={() => setMoreWays((open) => !open)}>
        More ways to back
      </button>
      {moreWays && (
        <section className="rounded-[24px] bg-white/70 p-4">
          <p className="text-xs font-light leading-relaxed text-muted-foreground">
            Optional practice transfer. Your pledge in Canadian dollars is already saved.
          </p>
          <Button type="button" variant="outline" className="mt-3 w-full rounded-full" disabled={disabled} onClick={onDevnet}>
            {connected ? "Send a test transfer" : "Connect a wallet"}
          </Button>
        </section>
      )}
    </>
  );
}
