/**
 * Back this opens a pledge sheet. The amount is CAD.
 * Pay with Card opens Square. Pay with USDC sends Solana USDC beside it.
 * The pledge stays pending until Square or verify-backer-settlement confirms it.
 * DevNet stays a tiny link at the bottom. It does not charge a card.
 */
import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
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
  // Ask for the SOL rate only while the sheet is open, so /pitch loads with no CoinGecko call.
  const quote = useSolCadQuote(open);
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
      await finishDevnetPledge({
        recorded,
        amountCad,
        connected,
        publicKey,
        sendTransaction,
        setVisible,
        quote,
        setReceipt,
        setDevnetNote,
      });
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
      form={fanFormProps({
        projectId,
        user,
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
        amountOk,
        moreWays,
        setMoreWays,
        connected,
        devnetOn,
        pay,
        submit,
        setError,
        setReceipt,
        onRecorded,
        queryClient,
        quote,
      })}
    />
  );
};

/** The fan form object stays out of PledgeSheet so the sheet itself stays a short list of hooks. */
function fanFormProps(input: {
  projectId: string;
  user: { id: string } | null;
  tiers: RewardTier[];
  amount: string;
  setAmount: (value: string) => void;
  amountCad: number;
  agreed: boolean;
  setAgreed: (value: boolean) => void;
  agreement: ComponentProps<typeof PledgeFanForm>["agreement"];
  tier: RewardTier | null;
  error: string;
  busy: boolean;
  amountOk: boolean;
  moreWays: boolean;
  setMoreWays: (value: boolean) => void;
  connected: boolean;
  devnetOn: boolean;
  pay: () => Promise<void>;
  submit: (withDevnet: boolean) => Promise<void>;
  setError: (value: string) => void;
  setReceipt: (value: PledgeReceipt | null) => void;
  onRecorded?: () => void;
  queryClient: ReturnType<typeof useQueryClient>;
  quote: ReturnType<typeof useSolCadQuote>;
}): ComponentProps<typeof PledgeFanForm> {
  return {
    projectId: input.projectId,
    signedIn: !!input.user,
    tiers: input.tiers,
    amount: input.amount,
    setAmount: input.setAmount,
    amountCad: input.amountCad,
    agreed: input.agreed,
    setAgreed: input.setAgreed,
    agreement: input.agreement,
    tier: input.tier,
    error: input.error,
    busy: input.busy,
    payReady: input.amountOk && input.agreed && !!input.agreement.data,
    moreWays: input.moreWays,
    setMoreWays: input.setMoreWays,
    connected: input.connected,
    devnetOn: input.devnetOn,
    onSquare: () => { void input.pay(); },
    onUsdcError: input.setError,
    onUsdcPaid: (paid) => noteUsdcPaid(input, paid),
    onDevnet: () => { void input.submit(true); },
  };
}

function noteUsdcPaid(
  input: { setReceipt: (value: PledgeReceipt | null) => void; onRecorded?: () => void; queryClient: ReturnType<typeof useQueryClient>; projectId: string; quote: ReturnType<typeof useSolCadQuote> },
  paid: { pledgeId: string; amountCad: number; signature: string },
) {
  input.setReceipt({
    id: paid.pledgeId,
    amountCad: paid.amountCad,
    solCad: input.quote.data?.solCad ?? null,
    amountSol: null,
    quotedAt: input.quote.data?.quotedAt ?? null,
    txSignature: paid.signature,
  });
  input.onRecorded?.();
  void input.queryClient.invalidateQueries({ queryKey: ["pitch-raised", input.projectId] });
  void input.queryClient.invalidateQueries({ queryKey: ["pitch-progress", input.projectId] });
}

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
        <PledgeModeBody mode={mode} projectId={projectId} userId={userId} receipt={receipt} version={version} devnetNote={devnetNote} onClose={() => close(false)} form={form} />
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
  if (mode === "fan") return `Back ${name} in Canadian dollars. Rhozeland Manifesto Design Inc. is the seller. Pick a reward, sign in, then pay with a card through Square or with USDC on Solana. If the project does not reach its goal by the deadline, you get a full refund. A card refund goes back to the same card. A USDC refund is owed to the wallet that paid.`;
  return `Ask to sponsor ${name}. Nothing is charged until the creator accepts.`;
}

function PledgeModeBody({
  mode, projectId, userId, receipt, version, devnetNote, onClose, form,
}: {
  mode: BackingMode;
  projectId: string;
  userId: string | null;
  receipt: PledgeReceipt | null;
  version?: string;
  devnetNote: string;
  onClose: () => void;
  form: ComponentProps<typeof PledgeFanForm>;
}) {
  if (mode === "brand") return <BrandBacking pitchId={projectId} userId={userId} />;
  return <FanPane receipt={receipt} version={version} devnetNote={devnetNote} onClose={onClose} form={form} />;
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
  const usdcPaid = usdcReceiptReady(receipt.txSignature, devnetNote);
  return (
    <div className="mt-6 space-y-4" role="status">
      <div className="rounded-2xl bg-muted px-4 py-4 text-sm">
        <p className="font-display text-3xl tabular-nums">{formatCad(receipt.amountCad)}</p>
        <p className="mt-1 text-sm">{receiptLine(usdcPaid)}</p>
        <dl className="mt-3 space-y-1 text-xs tabular-nums text-muted-foreground">
          <div className="flex justify-between gap-3"><dt>Agreement</dt><dd>{version}</dd></div>
          <TransferLine signature={receipt.txSignature} />
        </dl>
        <UsdcReceiptLine show={usdcPaid} signature={receipt.txSignature} />
        <DevnetNote note={devnetNote} />
      </div>
      <Button type="button" className="w-full rounded-full" onClick={onClose}>Close</Button>
    </div>
  );
}

/** After the CAD pledge is saved, a DevNet transfer can attach a test signature. */
async function finishDevnetPledge({
  recorded, amountCad, connected, publicKey, sendTransaction, setVisible, quote, setReceipt, setDevnetNote,
}: {
  recorded: PledgeReceipt;
  amountCad: number;
  connected: boolean;
  publicKey: PublicKey | null;
  sendTransaction: Parameters<typeof sendDevnetPledge>[0]["sendTransaction"];
  setVisible: (visible: boolean) => void;
  quote: ReturnType<typeof useSolCadQuote>;
  setReceipt: (value: PledgeReceipt | null) => void;
  setDevnetNote: (value: string) => void;
}) {
  const blocked = devnetBlock({ connected, publicKey, quote, amountCad });
  if (blocked === "connect") {
    setVisible(true);
    setDevnetNote("Connect a wallet, then try the test transfer again. The CAD pledge is already saved.");
    return;
  }
  if (blocked) {
    setDevnetNote(blocked);
    return;
  }
  const sent = await sendDevnetPledge({
    from: publicKey!,
    lamports: solLamports(amountCad, quote.data!.solCad)!,
    sendTransaction,
    treasury: pledgeTreasuryAddress(),
  });
  await attachDevnetReceipt(recorded.id, sent.signature);
  setReceipt({ ...recorded, txSignature: sent.signature });
  setDevnetNote("Test transfer confirmed. No payment was taken.");
}

function devnetBlock({
  connected, publicKey, quote, amountCad,
}: {
  connected: boolean;
  publicKey: PublicKey | null;
  quote: ReturnType<typeof useSolCadQuote>;
  amountCad: number;
}) {
  try {
    assertDevnetOnly(getSolanaConnectionConfig().environment);
  } catch (err) {
    return err instanceof Error ? err.message : "That test transfer is off.";
  }
  if (!connected || !publicKey) return "connect";
  if (!quote.data || !solLamports(amountCad, quote.data.solCad)) {
    return "The live SOL rate is unavailable, so the test transfer was not sent. The CAD pledge is saved.";
  }
  return "";
}

function usdcReceiptReady(signature: string | null | undefined, devnetNote: string) {
  return !!signature && !devnetNote;
}

function receiptLine(usdcPaid: boolean) {
  if (usdcPaid) return "USDC pledge confirmed. Your Backer Pass is issued.";
  return "Pledge recorded. No payment was taken.";
}

function TransferLine({ signature }: { signature: string | null | undefined }) {
  if (!signature) return null;
  return <div className="flex justify-between gap-3"><dt>Transfer</dt><dd className="truncate">{signature.slice(0, 8)}</dd></div>;
}

function UsdcReceiptLine({ show, signature }: { show: boolean; signature: string | null | undefined }) {
  if (!show || !signature) return null;
  return <p className="mt-2 text-sm"><UsdcReceipt signature={signature} /></p>;
}

function DevnetNote({ note }: { note: string }) {
  if (!note) return null;
  return <p className="mt-3 text-sm">{note}</p>;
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
