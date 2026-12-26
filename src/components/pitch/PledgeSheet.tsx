/**
 * Back this opens a pledge sheet. The amount is CAD.
 * Pay with Card opens Square. Pay with USDC sends Solana USDC beside it.
 * The pledge stays pending until Square or verify-backer-settlement confirms it.
 * DevNet stays a tiny link at the bottom. It does not charge a card.
 */
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { useAuth } from "@/contexts/AuthContext";
import { useSolCadQuote } from "@/hooks/useCoinGecko";
import { formatCad } from "@/lib/backer-format";
import { BackingSwitch, BrandBacking, type BackingMode } from "@/components/pitch/BackingModes";
import { attachDevnetReceipt, loadAgreement, loadPointsBalance, recordPledge, startSquareCheckout, type PledgeReceipt } from "@/lib/pitch-db";
import { assertDevnetOnly, pledgeTreasuryAddress, sendDevnetPledge, solLamports } from "@/lib/pitch-devnet";
import { getSolanaConnectionConfig } from "@/lib/solana-config";
import type { RewardTier } from "@/lib/pitch-db";
import { UsdcPayPanel, UsdcReceipt } from "@/components/pitch/UsdcPayPanel";

interface PledgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  title: string;
  offer?: { rewards: { label: string }[]; note?: string };
  tiers?: RewardTier[];
  onRecorded?: () => void;
}

const PledgeSheet = ({ open, onOpenChange, projectId, title, tiers = [], onRecorded }: PledgeSheetProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const quote = useSolCadQuote();
  const { publicKey, sendTransaction, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [amount, setAmount] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<PledgeReceipt | null>(null);
  const [devnetNote, setDevnetNote] = useState("");
  const [moreWays, setMoreWays] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<BackingMode>("fan");
  const [points, setPoints] = useState<{ available: boolean; points: number }>({ available: false, points: 0 });
  const [usePoints, setUsePoints] = useState(false);

  const agreement = useQuery({
    queryKey: ["pitch-agreement"],
    queryFn: loadAgreement,
    enabled: open,
    retry: false,
  });

  const amountCad = Number(amount.replace(/,/g, ""));
  const amountOk = Number.isFinite(amountCad) && amountCad > 0;
  const tier = useMemo(
    () => tiers.filter((item) => amountOk && amountCad >= item.min_cad).sort((a, b) => b.min_cad - a.min_cad)[0] ?? null,
    [amountCad, amountOk, tiers],
  );
  const devnetOn = getSolanaConnectionConfig().environment === "devnet";

  const close = (next: boolean) => {
    if (!next) {
      setAmount("");
      setAgreed(false);
      setReceipt(null);
      setDevnetNote("");
      setError("");
      setMode("fan");
    }
    onOpenChange(next);
  };

  useEffect(() => {
    if (!open || !user) return;
    let cancel = false;
    loadPointsBalance().then((next) => { if (!cancel) setPoints(next); });
    return () => { cancel = true; };
  }, [open, user]);

  const pointCap = points.available && amountOk ? Math.min(points.points, Math.floor(amountCad * 50)) : 0;
  const pointCredit = usePoints ? pointCap / 100 : 0;
  const cardCharge = Math.round((amountCad - pointCredit) * 100) / 100;

  const pay = async () => {
    setError("");
    if (!user) {
      setError("Sign in to back this pitch.");
      return;
    }
    if (!amountOk) {
      setError("Enter an amount in CAD.");
      return;
    }
    if (!agreed || !agreement.data) {
      setError("Check I agree before continuing to payment.");
      return;
    }
    setBusy(true);
    try {
      const url = await startSquareCheckout({
        pitchId: projectId,
        amountCad,
        rewardTier: tier?.name ?? null,
        points: usePoints ? pointCap : 0,
      });
      window.location.assign(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout did not start.");
      setBusy(false);
    }
  };

  const submit = async (withDevnet: boolean) => {
    setError("");
    setDevnetNote("");
    if (!user) {
      setError("Sign in to back this pitch.");
      return;
    }
    if (!amountOk) {
      setError("Enter an amount in CAD.");
      return;
    }
    if (!agreed) {
      setError("Check I agree to record the pledge.");
      return;
    }
    if (!agreement.data) {
      setError(agreement.error instanceof Error ? agreement.error.message : "The agreement could not load. Try again.");
      return;
    }
    setBusy(true);
    try {
      const recorded = await recordPledge({
        pitchId: projectId,
        userId: user.id,
        amountCad,
        rewardTier: tier?.name ?? null,
        agreementVersion: agreement.data.version,
        rate: quote.data ?? null,
      });
      setReceipt(recorded);
      onRecorded?.();
      await queryClient.invalidateQueries({ queryKey: ["pitch-raised", projectId] });
      await queryClient.invalidateQueries({ queryKey: ["pitch-room", "artists"] });
      if (!withDevnet) return;
      try {
        assertDevnetOnly(getSolanaConnectionConfig().environment);
      } catch (err) {
        setDevnetNote(err instanceof Error ? err.message : "That test transfer is off.");
        return;
      }
      if (!connected || !publicKey) {
        setVisible(true);
        setDevnetNote("Connect a wallet, then try the test transfer again. The CAD pledge is already saved.");
        return;
      }
      const lamports = quote.data ? solLamports(amountCad, quote.data.solCad) : null;
      if (!lamports) {
        setDevnetNote("The live SOL rate is unavailable, so the test transfer was not sent. The CAD pledge is saved.");
        return;
      }
      const sent = await sendDevnetPledge({
        from: publicKey,
        lamports,
        sendTransaction,
        treasury: pledgeTreasuryAddress(),
      });
      await attachDevnetReceipt(recorded.id, sent.signature);
      setReceipt({ ...recorded, txSignature: sent.signature });
      setDevnetNote("Test transfer confirmed. No payment was taken.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't save your pledge. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent side="bottom" className="mx-auto max-h-[90vh] max-w-lg overflow-y-auto rounded-t-3xl">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">Back this</SheetTitle>
          <SheetDescription>
            {mode === "fan"
              ? `Back ${title || "this pitch"} in Canadian dollars. Pay with a card through Square, or with USDC on Solana. If the goal isn't met, you're fully refunded.`
              : `Ask to sponsor ${title || "this pitch"}. Nothing is charged until the creator accepts.`}
          </SheetDescription>
        </SheetHeader>
        {/* Fan is the pledge. Brand is a separate request and takes no payment. */}
        <BackingSwitch mode={mode} onChange={setMode} />
        {mode === "brand" && <BrandBacking pitchId={projectId} userId={user?.id ?? null} />}

        {mode === "fan" && (receipt ? (
          <div className="mt-6 space-y-4" role="status">
            <div className="rounded-2xl bg-muted px-4 py-4 text-sm">
              <p className="font-display text-3xl tabular-nums">{formatCad(receipt.amountCad)}</p>
              <p className="mt-1 text-sm">{receipt.txSignature && !devnetNote ? "USDC pledge confirmed. Your Backer Pass is issued." : "Pledge recorded. No payment was taken."}</p>
              {/* Fan backing stays in Canadian dollars. USDC is a second rail beside Square. */}
              <dl className="mt-3 space-y-1 text-xs tabular-nums text-muted-foreground">
                <div className="flex justify-between gap-3"><dt>Agreement</dt><dd>{agreement.data?.version}</dd></div>
                {receipt.txSignature && <div className="flex justify-between gap-3"><dt>Transfer</dt><dd className="truncate">{receipt.txSignature.slice(0, 8)}</dd></div>}
              </dl>
              {receipt.txSignature && !devnetNote && <p className="mt-2 text-sm"><UsdcReceipt signature={receipt.txSignature} /></p>}
              {devnetNote && <p className="mt-3 text-sm">{devnetNote}</p>}
            </div>
            <Button type="button" className="w-full rounded-full" onClick={() => close(false)}>Close</Button>
          </div>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void pay();
            }}
          >
            {tiers.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tiers.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => setAmount(String(item.min_cad))}
                    className={`rounded-full px-3 py-2 text-left text-sm ${amount === String(item.min_cad) ? "bg-[#231F20] text-white" : "bg-muted"}`}
                  >
                    <span className="block font-medium">{item.name}</span>
                    <span className="block text-xs opacity-70">{formatCad(item.min_cad)}</span>
                  </button>
                ))}
              </div>
            )}
            <label className="block space-y-2">
              <span className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Amount in CAD</span>
              <Input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="100" className="h-12 rounded-2xl text-lg tabular-nums" />
            </label>
            {/* Apply points stays hidden until rhozeland.com answers. The CAD pledge does not wait on it. */}
            {tier && <p className="text-sm text-muted-foreground">Reward: {tier.name}. {tier.description}</p>}
            <div className="rounded-2xl bg-muted px-4 py-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Agreement {agreement.data?.version}</p>
              <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">
                {agreement.isPending ? "Loading the agreement." : agreement.data?.body || "The agreement could not load. Try again."}
              </p>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={agreed} onCheckedChange={(value) => setAgreed(value === true)} className="mt-0.5" />
              <span>I agree</span>
            </label>
            <p className="text-sm text-muted-foreground">If the goal isn't met, you're fully refunded. <a className="underline underline-offset-4" href="/agreements/backer">Read the agreement</a></p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {/* Square stays the card rail. USDC is the second rail, not a replacement. */}
            <Button type="submit" className="w-full rounded-full" disabled={busy || !amountOk || !agreed || !agreement.data}>
              {busy ? "Opening checkout..." : "Pay with Card (Square)"}
            </Button>
            <UsdcPayPanel
              pitchId={projectId}
              amountCad={amountCad}
              rewardTier={tier?.name ?? null}
              disabled={busy || !amountOk || !agreed || !agreement.data}
              onError={setError}
              onPaid={(paid) => {
                setReceipt({
                  id: paid.pledgeId,
                  amountCad: paid.amountCad,
                  solCad: quote.data?.solCad ?? null,
                  amountSol: null,
                  quotedAt: quote.data?.quotedAt ?? null,
                  txSignature: paid.signature,
                });
                onRecorded?.();
                void queryClient.invalidateQueries({ queryKey: ["pitch-raised", projectId] });
                void queryClient.invalidateQueries({ queryKey: ["pitch-progress", projectId] });
              }}
            />
            {/* DevNet stays a quiet link. It is not part of the card charge. */}
            <button type="button" className="text-[11px] text-muted-foreground underline underline-offset-4" onClick={() => setMoreWays((open) => !open)}>
              More ways to back
            </button>
            {moreWays && (
              <section className="rounded-[24px] bg-white/70 p-4">
                <p className="text-xs font-light leading-relaxed text-muted-foreground">
                  Optional practice transfer. Your pledge in Canadian dollars is already saved.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full rounded-full"
                  disabled={busy || !amountOk || !agreed || !agreement.data || !devnetOn}
                  onClick={() => { void submit(true); }}
                >
                  {connected ? "Send a test transfer" : "Connect a wallet"}
                </Button>
              </section>
            )}
          </form>
        ))}
        {/* Terms, privacy, and refunds stay visible on every backing tab. */}
        <div className="mt-6 text-muted-foreground">
          <LegalLinks always />
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default PledgeSheet;
