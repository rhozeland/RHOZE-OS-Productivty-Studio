/**
 * USDC rail inside the Back sheet. Square stays the card button beside this.
 * Shows the live CoinGecko CAD to USDC/SOL quote, then sends USDC from a
 * connected wallet or the Privy embedded wallet.
 */
import { lazy, Suspense, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Button } from "@/components/ui/button";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerQuote } from "@/lib/backer";
import { formatCad, formatSol, formatUsd } from "@/lib/backer-format";
import { currentUsdcNetwork, explorerTxUrl, type UsdcPledgeQuote } from "@/lib/usdc-pledge";
import { payPitchWithUsdc, payerKey } from "@/lib/usdc-pay";
import { PrivyUsdcProvider, usePrivyUsdcWallet } from "@/components/wallet/PrivyUsdcWallet";
import { privyAppId } from "@/lib/loyalty-wallet";

const PrivyBlock = lazy(async () => ({ default: PrivyPayInner }));

type PanelProps = {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
  disabled: boolean;
  onPaid: (result: { pledgeId: string; signature: string; amountCad: number }) => void;
  onError: (message: string) => void;
};

export function UsdcPayPanel(props: PanelProps) {
  if (!privyAppId()) return <UsdcPayBody {...props} privy={null} />;
  return (
    <PrivyUsdcProvider>
      <Suspense fallback={<p className="text-xs text-muted-foreground">Loading the email wallet.</p>}>
        <PrivyBlock {...props} />
      </Suspense>
    </PrivyUsdcProvider>
  );
}

function PrivyPayInner(props: PanelProps) {
  const privy = usePrivyUsdcWallet();
  return <UsdcPayBody {...props} privy={privy} />;
}

function UsdcPayBody({
  pitchId, amountCad, rewardTier, disabled, onPaid, onError, privy,
}: PanelProps & { privy: ReturnType<typeof usePrivyUsdcWallet> | null }) {
  const { publicKey, sendTransaction, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [quote, setQuote] = useState<UsdcPledgeQuote | null>(null);
  const preview = useUsdcPreview(amountCad);
  const [busy, setBusy] = useState(false);

  const pay = async () => {
    onError("");
    setBusy(true);
    try {
      const paid = await payPitchWithUsdc({
        pitchId,
        amountCad,
        rewardTier,
        adapterKey: payerKey(connected, publicKey, privy?.address ?? null),
        connected,
        sendTransaction,
        privySend: privy?.send,
        onNeedWallet: () => { if (privy) privy.login(); else setVisible(true); },
        onQuote: setQuote,
      });
      onPaid(paid);
    } catch (err) {
      onError(err instanceof Error ? err.message : "USDC payment did not finish.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <UsdcPayView
      quote={quote}
      preview={preview}
      busy={busy}
      disabled={disabled}
      connected={connected}
      showPrivyLogin={!!privy && !privy.address}
      onPay={() => { void pay(); }}
      onConnect={() => setVisible(true)}
      onPrivy={() => privy?.login()}
    />
  );
}

function useUsdcPreview(amountCad: number): BackerQuote | null {
  const [preview, setPreview] = useState<BackerQuote | null>(null);
  useEffect(() => {
    if (!(amountCad > 0)) {
      setPreview(null);
      return;
    }
    let cancel = false;
    invokeEdge<BackerQuote>("coingecko-quote", { amount: amountCad, currency: "cad" })
      .then((next) => { if (!cancel) setPreview(next); })
      .catch(() => { if (!cancel) setPreview(null); });
    return () => { cancel = true; };
  }, [amountCad]);
  return preview;
}

function UsdcPayView({
  quote, preview, busy, disabled, connected, showPrivyLogin, onPay, onConnect, onPrivy,
}: {
  quote: UsdcPledgeQuote | null;
  preview: BackerQuote | null;
  busy: boolean;
  disabled: boolean;
  connected: boolean;
  showPrivyLogin: boolean;
  onPay: () => void;
  onConnect: () => void;
  onPrivy: () => void;
}) {
  const network = currentUsdcNetwork();
  return (
    <section className="rounded-[24px] bg-white/70 p-4">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Pay with USDC (Solana)</p>
      <p className="mt-2 text-xs font-light leading-relaxed text-muted-foreground">
        Live CoinGecko quote. You send USDC on Solana {network === "mainnet" ? "mainnet" : "DevNet"}. Square card checkout stays available beside this.
      </p>
      {quote ? <QuoteLines quote={quote} /> : preview && <PreviewLines quote={preview} />}
      <div className="mt-3 grid gap-2">
        <Button type="button" variant="outline" className="w-full rounded-full" disabled={disabled || busy} onClick={onPay}>
          {busy ? "Sending USDC..." : "Pay with USDC (Solana)"}
        </Button>
        {!connected && <Button type="button" variant="ghost" className="w-full rounded-full" onClick={onConnect}>Connect a Solana wallet</Button>}
        {showPrivyLogin && <Button type="button" variant="ghost" className="w-full rounded-full" onClick={onPrivy}>Use email or Google wallet</Button>}
      </div>
    </section>
  );
}

function QuoteLines({ quote }: { quote: UsdcPledgeQuote }) {
  return <RateLines cad={quote.amount_cad} usdc={quote.amount_usdc} sol={quote.amount_sol} solCad={quote.rates.sol_cad} />;
}

function PreviewLines({ quote }: { quote: BackerQuote }) {
  return <RateLines cad={quote.amount_cad} usdc={quote.amount_usd} sol={quote.amount_sol} solCad={quote.rates.sol_cad} />;
}

function RateLines({ cad, usdc, sol, solCad }: { cad: number; usdc: number; sol: number; solCad: number }) {
  return (
    <dl className="mt-3 space-y-1 text-xs tabular-nums text-muted-foreground">
      <div className="flex justify-between gap-3"><dt>CAD</dt><dd>{formatCad(cad)}</dd></div>
      <div className="flex justify-between gap-3"><dt>USDC</dt><dd>{formatUsd(usdc)}</dd></div>
      <div className="flex justify-between gap-3"><dt>SOL</dt><dd>{formatSol(sol)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Rate</dt><dd>1 SOL = {formatCad(solCad)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Source</dt><dd>CoinGecko</dd></div>
    </dl>
  );
}

export function UsdcReceipt({ signature }: { signature: string }) {
  const network = currentUsdcNetwork();
  return (
    <a className="underline underline-offset-4" href={explorerTxUrl(signature, network)} target="_blank" rel="noreferrer">
      View USDC transfer
    </a>
  );
}
