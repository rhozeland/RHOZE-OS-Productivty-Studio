/**
 * Back this opens a pledge sheet. The amount is CAD.
 * Pay with Card opens Square. Pay with USDC sends Solana USDC beside it.
 * The pledge stays pending until Square or verify-backer-settlement confirms it.
 * DevNet stays a tiny link at the bottom. It does not charge a card.
 */
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Button } from "@/components/ui/button";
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
import { UsdcReceipt } from "@/components/pitch/UsdcPayPanel";
import { PledgeFanForm } from "@/components/pitch/PledgeFanForm";

interface PledgeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  title: string;
  offer?: { rewards: { label: string }[]; note?: string };
  tiers?: RewardTier[];
  initialAmount?: number;
  onRecorded?: () => void;
}

const PledgeSheet = ({ open, onOpenChange, projectId, title, tiers = [], initialAmount, onRecorded }: PledgeSheetProps) => {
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

  // A reward card can open this sheet with that tier's CAD amount already filled in.
  useEffect(() => {
    if (!open || !initialAmount || initialAmount <= 0) return;
    setAmount(String(initialAmount));
  }, [open, initialAmount]);

  const pointCap = points.available && amountOk ? Math.min(points.points, Math.floor(amountCad * 50)) : 0;
  const pointCredit = usePoints ? pointCap / 100 : 0;
  const cardCharge = Math.round((amountCad - pointCredit) * 100) / 100;

  const pay = async () => {
    setError("");
    const blocked = squareBlock({ signedIn: !!user, amountOk, agreed, agreementReady: !!agreement.data });
    if (blocked) {
      setError(blocked);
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
    const blocked = pledgeBlock({
      signedIn: !!user,
      amountOk,
      agreed,
      agreementReady: !!agreement.data,
      agreementError: agreement.error,
    });
    if (blocked || !user || !agreement.data) {
      if (blocked) setError(blocked);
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
    <PledgeSheetView
      open={open}
      close={close}
      mode={mode}
      setMode={setMode}
      title={title}
      projectId={projectId}
      userId={user?.id ?? null}
      receipt={receipt}
      version={agreement.data?.version}
      devnetNote={devnetNote}
      form={{
        projectId,
        signedIn: !!user,
        tiers,
        amount,
        setAmount,
        amountCad,
        agreed,
        setAgreed,
        agreement,
        tier,
        error,
        busy,
        payReady: amountOk && agreed && !!agreement.data,
        moreWays,
        setMoreWays,
        connected,
        devnetOn,
        onSquare: () => { void pay(); },
        onUsdcError: setError,
        onUsdcPaid: (paid) => {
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
        },
        onDevnet: () => { void submit(true); },
      }}
    />
  );
};

/** The sheet chrome stays separate so PledgeSheet itself is mostly state and payment. */
function PledgeSheetView({
  open, close, mode, setMode, title, projectId, userId, receipt, version, devnetNote, form,
}: {
  open: boolean;
  close: (next: boolean) => void;
  mode: BackingMode;
  setMode: (mode: BackingMode) => void;
  title: string;
  projectId: string;
  userId: string | null;
  receipt: PledgeReceipt | null;
  version?: string;
  devnetNote: string;
  form: ComponentProps<typeof PledgeFanForm>;
}) {
  return (
    <Sheet open={open} onOpenChange={close}>
      <SheetContent side="bottom" className="mx-auto max-h-[94vh] max-w-lg overflow-y-auto rounded-t-3xl bg-white text-[#231F20]">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">Back this</SheetTitle>
          <SheetDescription>{sheetCopy(mode, title)}</SheetDescription>
        </SheetHeader>
        {/* Fan is the pledge. Brand is a separate request and takes no payment. */}
        <BackingSwitch mode={mode} onChange={setMode} />
        {mode === "brand" && <BrandBacking pitchId={projectId} userId={userId} />}
        {mode === "fan" && <FanPane receipt={receipt} version={version} devnetNote={devnetNote} onClose={() => close(false)} form={form} />}
        {/* Terms, privacy, and refunds stay visible on every backing tab. */}
        <div className="mt-6 text-muted-foreground">
          <LegalLinks always />
        </div>
      </SheetContent>
    </Sheet>
  );
}

/** Fan checkout copy stays in one place so the sheet itself does not branch on the title. */
function sheetCopy(mode: BackingMode, title: string) {
  const name = title || "this pitch";
  if (mode === "fan") return `Back ${name} in Canadian dollars. Rhozeland Manifesto Design Inc. is the seller. Pick a reward, sign in, then pay with a card through Square or with USDC on Solana. If the goal is not met, you are refunded.`;
  return `Ask to sponsor ${name}. Nothing is charged until the creator accepts.`;
}

function FanPane({ receipt, version, devnetNote, onClose, form }: {
  receipt: PledgeReceipt | null;
  version?: string;
  devnetNote: string;
  onClose: () => void;
  form: ComponentProps<typeof PledgeFanForm>;
}) {
  if (receipt) return <FanReceipt receipt={receipt} version={version} devnetNote={devnetNote} onClose={onClose} />;
  return <PledgeFanForm {...form} />;
}

function FanReceipt({
  receipt, version, devnetNote, onClose,
}: {
  receipt: PledgeReceipt;
  version?: string;
  devnetNote: string;
  onClose: () => void;
}) {
  const usdcPaid = !!receipt.txSignature && !devnetNote;
  return (
    <div className="mt-6 space-y-4" role="status">
      <div className="rounded-2xl bg-muted px-4 py-4 text-sm">
        <p className="font-display text-3xl tabular-nums">{formatCad(receipt.amountCad)}</p>
        <p className="mt-1 text-sm">{usdcPaid ? "USDC pledge confirmed. Your Backer Pass is issued." : "Pledge recorded. No payment was taken."}</p>
        <dl className="mt-3 space-y-1 text-xs tabular-nums text-muted-foreground">
          <div className="flex justify-between gap-3"><dt>Agreement</dt><dd>{version}</dd></div>
          {receipt.txSignature && <div className="flex justify-between gap-3"><dt>Transfer</dt><dd className="truncate">{receipt.txSignature.slice(0, 8)}</dd></div>}
        </dl>
        {usdcPaid && receipt.txSignature && <p className="mt-2 text-sm"><UsdcReceipt signature={receipt.txSignature} /></p>}
        {devnetNote && <p className="mt-3 text-sm">{devnetNote}</p>}
      </div>
      <Button type="button" className="w-full rounded-full" onClick={onClose}>Close</Button>
    </div>
  );
}

function squareBlock({ signedIn, amountOk, agreed, agreementReady }: { signedIn: boolean; amountOk: boolean; agreed: boolean; agreementReady: boolean }) {
  if (!signedIn) return "Sign in to back this pitch.";
  if (!amountOk) return "Enter an amount in CAD.";
  if (!agreed || !agreementReady) return "Check I agree before continuing to payment.";
  return "";
}

/** Same checks as the card path, with the agreement load error kept for the pledge save. */
function pledgeBlock({ signedIn, amountOk, agreed, agreementReady, agreementError }: {
  signedIn: boolean;
  amountOk: boolean;
  agreed: boolean;
  agreementReady: boolean;
  agreementError: unknown;
}) {
  if (!signedIn) return "Sign in to back this pitch.";
  if (!amountOk) return "Enter an amount in CAD.";
  if (!agreed) return "Check I agree to record the pledge.";
  if (!agreementReady) return agreementError instanceof Error ? agreementError.message : "The agreement could not load. Try again.";
  return "";
}

export default PledgeSheet;
