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
import {
  createUsdcTransfer,
  currentUsdcNetwork,
  explorerTxUrl,
  startUsdcPledge,
  usdcConnection,
  verifyUsdcPledge,
  type UsdcPledgeQuote,
} from "@/lib/usdc-pledge";
import { PrivyUsdcProvider, usePrivyUsdcWallet } from "@/components/wallet/PrivyUsdcWallet";
import { asPublicKey } from "@/lib/usdc-pledge";
import { privyAppId } from "@/lib/loyalty-wallet";

const PrivyBlock = lazy(async () => ({ default: PrivyPayInner }));

export function UsdcPayPanel(props: {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
  disabled: boolean;
  onPaid: (result: { pledgeId: string; signature: string; amountCad: number }) => void;
  onError: (message: string) => void;
}) {
  if (!privyAppId()) return <UsdcPayBody {...props} privy={null} />;
  return (
    <PrivyUsdcProvider>
      <Suspense fallback={<p className="text-xs text-muted-foreground">Loading the email wallet.</p>}>
        <PrivyBlock {...props} />
      </Suspense>
    </PrivyUsdcProvider>
  );
}

function PrivyPayInner(props: {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
  disabled: boolean;
  onPaid: (result: { pledgeId: string; signature: string; amountCad: number }) => void;
  onError: (message: string) => void;
}) {
  const privy = usePrivyUsdcWallet();
  return <UsdcPayBody {...props} privy={privy} />;
}

function UsdcPayBody({
  pitchId, amountCad, rewardTier, disabled, onPaid, onError, privy,
}: {
  pitchId: string;
  amountCad: number;
  rewardTier: string | null;
  disabled: boolean;
  onPaid: (result: { pledgeId: string; signature: string; amountCad: number }) => void;
  onError: (message: string) => void;
  privy: ReturnType<typeof usePrivyUsdcWallet> | null;
}) {
  const { publicKey, sendTransaction, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [quote, setQuote] = useState<UsdcPledgeQuote | null>(null);
  const [preview, setPreview] = useState<BackerQuote | null>(null);
  const [busy, setBusy] = useState(false);
  const network = currentUsdcNetwork();

  // Show the live CAD to USDC/SOL quote before the fan taps pay.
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

  const pay = async () => {
    onError("");
    setBusy(true);
    try {
      await sendUsdc();
    } catch (err) {
      onError(err instanceof Error ? err.message : "USDC payment did not finish.");
    } finally {
      setBusy(false);
    }
  };

  const sendUsdc = async () => {
    const started = await startUsdcPledge({ pitchId, amountCad, rewardTier });
    setQuote(started);
    const adapterKey = connected && publicKey ? publicKey : asPublicKey(privy?.address ?? null);
    if (!adapterKey) {
      if (privy) privy.login();
      else setVisible(true);
      throw new Error("Connect a Solana wallet, or sign in with email or Google, then try USDC again.");
    }
    const tx = await createUsdcTransfer({
      from: adapterKey,
      treasury: started.treasury,
      mint: started.usdc_mint,
      units: started.usdc_units,
    });
    let signature = "";
    if (connected && publicKey && sendTransaction) {
      signature = await sendTransaction(tx, usdcConnection());
    } else if (privy) {
      signature = await privy.send(tx);
    } else {
      throw new Error("Connect a Solana wallet to pay with USDC.");
    }
    await verifyUsdcPledge(started.pledgeId, signature);
    onPaid({ pledgeId: started.pledgeId, signature, amountCad: started.amount_cad });
  };

  return (
    <section className="rounded-[24px] bg-white/70 p-4">
      <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Pay with USDC (Solana)</p>
      <p className="mt-2 text-xs font-light leading-relaxed text-muted-foreground">
        Live CoinGecko quote. You send USDC on Solana {network === "mainnet" ? "mainnet" : "DevNet"}. Square card checkout stays available beside this.
      </p>
      {quote ? <QuoteLines quote={quote} /> : preview && <PreviewLines quote={preview} />}
      <div className="mt-3 grid gap-2">
        <Button type="button" variant="outline" className="w-full rounded-full" disabled={disabled || busy} onClick={() => { void pay(); }}>
          {busy ? "Sending USDC..." : "Pay with USDC (Solana)"}
        </Button>
        {!connected && (
          <Button type="button" variant="ghost" className="w-full rounded-full" onClick={() => setVisible(true)}>
            Connect a Solana wallet
          </Button>
        )}
        {privy && !privy.address && (
          <Button type="button" variant="ghost" className="w-full rounded-full" onClick={privy.login}>
            Use email or Google wallet
          </Button>
        )}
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
