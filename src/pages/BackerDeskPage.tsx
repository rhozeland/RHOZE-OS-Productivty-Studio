/**
 * Rhozeland Backer desk.
 * A backer picks a public project, types an amount, and reads CAD, USD, and
 * SOL from CoinGecko. If the project linked a Solana mint, they also see a
 * liquidity check. Settle sends test SOL on Devnet to that project's treasury.
 */
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AmountStepper } from "@/components/motion/Tactile";
import { readDevnetAmount, writeDevnetAmount } from "@/lib/public-showcase";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import { ArrowLeft, Loader2, Wallet } from "lucide-react";
import BackerDisclaimer from "@/components/backer/BackerDisclaimer";
import CoinGeckoCredit from "@/components/backer/CoinGeckoCredit";
import BackerFeed from "@/components/backer/BackerFeed";
import BackerShell from "@/components/backer/BackerShell";
import LiquidityBadge from "@/components/backer/LiquidityBadge";
import LaunchCoinCard from "@/components/launch/LaunchCoinCard";
import { BackerDetails, BackerEmpty, BackerNotice, BackerNotFound, DeskSkeleton, QuoteSkeleton, SectionSkeleton, isBusy, isProjectId, plainError } from "@/components/backer/BackerStates";
import QuotePanel, { QuoteRateLines } from "@/components/backer/QuotePanel";
import TokenDashboard from "@/components/backer/TokenDashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthGate } from "@/components/AuthGateDialog";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdge } from "@/lib/backer-api";
import type { BackerCurrency, BackerQuote, LiquidityCheck, TokenDashboard as TokenDash } from "@/lib/backer";
import { isValidSolanaAddress } from "@/lib/solana";
import {
  confirmDevnetTransaction,
  createDevnetTransfer,
  DEVNET_TREASURY_ADDRESS,
  devnetExplorerTxUrl,
  getDevnetConnection,
} from "@/lib/solana-devnet";

const CURRENCIES: { id: BackerCurrency; label: string }[] = [
  { id: "cad", label: "CAD" },
  { id: "usd", label: "USD" },
  { id: "sol", label: "SOL" },
];

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const BackerDesk = ({ projectId }: { projectId: string }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const queryClient = useQueryClient();
  const { publicKey, sendTransaction, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [amount, setAmount] = useState(() => readDevnetAmount());
  const [currency, setCurrency] = useState<BackerCurrency>("cad");
  const [phase, setPhase] = useState("");
  const [treasuryDraft, setTreasuryDraft] = useState("");
  const [tokenizeOn, setTokenizeOn] = useState(false);
  const [mintDraft, setMintDraft] = useState("");
  const [receipt, setReceipt] = useState<{ id: string; signature: string; verified: boolean } | null>(null);

  const projectQuery = useQuery({
    queryKey: ["backer-project", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, title, description, user_id, linked_token_mint, linked_token_ticker, linked_token_name, devnet_treasury, is_public, backer_tokenized, pitch_ask_cad, pitch_media_url, cover_image_url")
        .eq("id", projectId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const project = projectQuery.data;
  const isOwner = !!user && project?.user_id === user.id;
  const mint = project?.linked_token_mint ?? null;
  const tokenized = !!project?.backer_tokenized && !!mint;
  const amountNumber = Number(amount);
  const amountOk = Number.isFinite(amountNumber) && amountNumber > 0;

  useEffect(() => {
    document.title = project?.title ? `${project.title} · Rhozeland Backer` : "Rhozeland Backer";
  }, [project?.title]);

  useEffect(() => {
    setTreasuryDraft(project?.devnet_treasury ?? "");
    setTokenizeOn(!!project?.backer_tokenized);
    setMintDraft(project?.linked_token_mint ?? "");
  }, [project?.devnet_treasury, project?.backer_tokenized, project?.linked_token_mint]);

  useEffect(() => {
    // Count a view for the trending feed. The database only bumps public projects.
    supabase.rpc("bump_backer_view", { _project_id: projectId }).then(() => undefined, () => undefined);
  }, [projectId]);

  const quoteQuery = useQuery({
    queryKey: ["coingecko-quote", amountNumber, currency, mint, !!user],
    enabled: amountOk && !!project,
    staleTime: 30_000,
    retry: false,
    queryFn: () =>
      invokeEdge<BackerQuote>("coingecko-quote", {
        amount: amountNumber,
        currency,
        mint,
      }),
  });

  const liquidityQuery = useQuery({
    queryKey: ["liquidity-check", mint],
    enabled: !!user && !!project && !!mint && !tokenized,
    staleTime: 60_000,
    retry: false,
    queryFn: () => invokeEdge<LiquidityCheck>("liquidity-check", { mint: mint ?? null }),
  });

  const dashboardQuery = useQuery({
    queryKey: ["token-dashboard", mint],
    enabled: !!user && !!project && tokenized,
    staleTime: 60_000,
    retry: false,
    queryFn: () => invokeEdge<TokenDash>("token-dashboard", { mint }),
  });

  const totalsQuery = useQuery({
    queryKey: ["backer-totals", projectId],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("backings")
        .select("amount_sol, amount_cad")
        .eq("project_id", projectId)
        .eq("status", "verified");
      if (error) throw error;
      return (data ?? []).reduce(
        (sum, row) => ({
          count: sum.count + 1,
          sol: sum.sol + Number(row.amount_sol),
          cad: sum.cad + Number(row.amount_cad),
        }),
        { count: 0, sol: 0, cad: 0 },
      );
    },
  });

  const backingsQuery = useQuery({
    queryKey: ["backer-rows", projectId, user?.id],
    enabled: !!user && !!project,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("backings")
        .select("id, status, amount_cad, amount_usd, amount_sol, tx_signature, created_at, failure_reason")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data ?? [];
    },
  });

  const saveTokenize = useMutation({
    mutationFn: async () => {
      const nextMint = mintDraft.trim();
      if (tokenizeOn && !MINT_RE.test(nextMint)) {
        throw new Error("Paste the existing Solana mint. This does not create a token.");
      }
      const { error } = await supabase
        .from("projects")
        .update({
          backer_tokenized: tokenizeOn,
          linked_token_mint: nextMint || null,
        })
        .eq("id", projectId);
      if (error) throw error;
    },
    onSuccess: () => {

      queryClient.invalidateQueries({ queryKey: ["backer-project", projectId] });
    },
  });

  const saveTreasury = useMutation({
    mutationFn: async () => {
      const next = treasuryDraft.trim();
      if (next && !isValidSolanaAddress(next)) {
        throw new Error("That is not a Solana address");
      }
      const { error } = await supabase
        .from("projects")
        .update({ devnet_treasury: next || null })
        .eq("id", projectId);
      if (error) throw error;
    },
    onSuccess: () => {

      queryClient.invalidateQueries({ queryKey: ["backer-project", projectId] });
    },
  });

  const settle = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in to settle");
      if (!publicKey) throw new Error("Connect a wallet that is set to Devnet");
      const treasuryAddress = project?.devnet_treasury || DEVNET_TREASURY_ADDRESS;
      const fresh = await quoteQuery.refetch();
      const quote = fresh.data;
      if (!quote) throw new Error(fresh.error instanceof Error ? fresh.error.message : "Could not refresh the CoinGecko quote");

      setPhase("Saving the quote");
      const { data: row, error: insertError } = await supabase
        .from("backings")
        .insert({
          project_id: projectId,
          backer_id: user.id,
          input_amount: quote.input_amount,
          input_currency: quote.input_currency,
          amount_cad: quote.amount_cad,
          amount_usd: quote.amount_usd,
          amount_sol: quote.amount_sol,
          lamports: quote.lamports,
          rate_sol_cad: quote.rates.sol_cad,
          rate_sol_usd: quote.rates.sol_usd,
          quoted_at: quote.quoted_at,
          network: "devnet",
          status: "quoted",
          mint,
          liquidity_pass: liquidityQuery.data?.pass ?? null,
        })
        .select("id")
        .single();
      if (insertError) throw insertError;

      setPhase("Approve the Devnet transfer in your wallet");
      let signature = "";
      try {
        const tx = await createDevnetTransfer(
          publicKey,
          new PublicKey(treasuryAddress),
          quote.lamports,
        );
        // Pass the Devnet connection so the wallet does not broadcast on mainnet.
        signature = await sendTransaction(tx, getDevnetConnection());
      } catch (error) {
        const message = error instanceof Error ? error.message : "Wallet did not sign";
        await supabase.from("backings").update({
          status: "failed",
          failure_reason: message.includes("rejected") ? "Wallet cancelled the transfer" : message,
        }).eq("id", row.id);
        throw error;
      }

      setReceipt({ id: row.id, signature, verified: false });
      setPhase("Confirming on Devnet");
      await supabase.from("backings").update({
        status: "signed",
        tx_signature: signature,
      }).eq("id", row.id);

      try {
        await confirmDevnetTransaction(signature);
      } catch {
        // The verify function looks the signature up itself if the wallet returned early.
      }

      setPhase("Checking the transfer");
      const verified = await invokeEdge<{ explorer_url: string; signature: string }>(
        "verify-backer-settlement",
        { backing_id: row.id, signature },
      );
      return { ...verified, backingId: row.id };
    },
    onSuccess: (result) => {
      setPhase("");
      // Keep the receipt link visible after verification.
      setReceipt({ id: result.backingId, signature: result.signature, verified: true });

      queryClient.invalidateQueries({ queryKey: ["backer-rows", projectId] });
    },
    onError: () => {
      setPhase("");
      queryClient.invalidateQueries({ queryKey: ["backer-rows", projectId] });
    },
  });

  const retryVerify = useMutation({
    mutationFn: async () => {
      if (!receipt) throw new Error("Nothing to verify");
      return invokeEdge("verify-backer-settlement", {
        backing_id: receipt.id,
        signature: receipt.signature,
      });
    },
    onSuccess: () => {
      setReceipt((current) => (current ? { ...current, verified: true } : current));

      queryClient.invalidateQueries({ queryKey: ["backer-rows", projectId] });
    },
  });

  const quote = quoteQuery.data;
  const treasuryAddress = project?.devnet_treasury || DEVNET_TREASURY_ADDRESS;
  const canSettle = !!quote && !quoteQuery.error && !!treasuryAddress && !settle.isPending;

  const mediaUrl = project?.pitch_media_url || project?.cover_image_url;
  const backed = totalsQuery.data ?? { count: 0, sol: 0, cad: 0 };

  if (isBusy(projectQuery)) return <BackerShell><DeskSkeleton /></BackerShell>;
  if (projectQuery.error) return <BackerShell><BackerNotice message={plainError(projectQuery.error, "This project couldn’t load.")} onRetry={() => { void projectQuery.refetch(); }} retrying={projectQuery.isFetching} /></BackerShell>;
  if (!project) return <BackerShell><BackerNotFound /></BackerShell>;

  return (
    <BackerShell hasPrice={!!quote || Number(project.pitch_ask_cad) > 0 || (backingsQuery.data?.length ?? 0) > 0}>
      <Link to="/backer" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Feed
      </Link>
      <div className="rz-desk-main-card backer-card mt-3 rounded-3xl border border-border/80 bg-card/95 p-4 shadow-sm sm:p-6">
        <p className="rz-desk-meta">Back · 02</p>
        <h1 className="mt-2 font-display text-4xl">{project.title}</h1>
        {project && (
          <>
            {project.description && (
              <p className="mt-1 text-sm text-muted-foreground">{project.description}</p>
            )}
            {mediaUrl && (
              <img src={mediaUrl} alt="" className="rz-desk-media mt-4 aspect-[16/10] w-full rounded-2xl object-cover" />
            )}
            {Number.isFinite(Number(project.pitch_ask_cad)) && Number(project.pitch_ask_cad) > 0 && (
              <div className="mt-5"><p className="rz-desk-meta">Goal · CAD</p><p className="mt-1 text-2xl font-semibold tabular-nums">
                {Number(project.pitch_ask_cad).toLocaleString("en-CA", { style: "currency", currency: "CAD" })}
              </p><CoinGeckoCredit className="mt-2" /></div>
            )}
            <Link to={`/pitch/${projectId}`} className="mt-2 inline-block text-sm font-medium underline">
              Pitch card
            </Link>
            <div className="mt-4">
              <BackerDisclaimer />
            </div>

            <label className="mt-6 block text-sm font-medium" htmlFor="backer-amount">
              Amount
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
              {/* Plus and minus keep the DevNet amount in step with the home hub. */}
              <AmountStepper
                id="backer-amount"
                value={amount}
                label="Backing amount"
                onChange={(next) => {
                  setAmount(next);
                  writeDevnetAmount(next);
                }}
              />
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {CURRENCIES.map((item) => (
                  <Button
                    variant="ghost"
                    key={item.id}
                    type="button"
                    onClick={() => setCurrency(item.id)}
                    className={`rounded-md px-3 py-2 text-sm font-medium ${
                      currency === item.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                    }`}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              {isBusy(quoteQuery) && <QuoteSkeleton />}
              {quoteQuery.error && (
                <BackerNotice message={plainError(quoteQuery.error, "Live prices couldn’t load.")} onRetry={() => { void quoteQuery.refetch(); }} retrying={quoteQuery.isFetching} />
              )}
              {!isBusy(quoteQuery) && !quoteQuery.error && quote && <QuotePanel quote={quote} />}
            </div>

            <BackerDetails className="mt-6">
              {quote && !quoteQuery.error && <div><QuoteRateLines quote={quote} /><CoinGeckoCredit className="mt-2" /></div>}
              {mint ? <p className="break-all text-sm text-muted-foreground">Linked token{project.linked_token_ticker ? ` · $${project.linked_token_ticker}` : ""}: {mint}</p> : <BackerEmpty message="You can back this project without a token." actionLabel="View pitch" to={`/pitch/${projectId}`} />}
            {isOwner && (
              <div className="mt-4 rounded-2xl border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Tokenize</p>
                    <p className="text-xs text-muted-foreground">Optional. Paste a mint that already exists. RhozeOS does not create a token.</p>
                  </div>
                  <Switch checked={tokenizeOn} onCheckedChange={setTokenizeOn} />
                </div>
                {tokenizeOn && (
                  <Input
                    value={mintDraft}
                    onChange={(event) => setMintDraft(event.target.value)}
                    placeholder="Solana mint address"
                    className="mt-3 border-input bg-card tabular-nums text-xs text-foreground"
                  />
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full sm:w-auto"
                  disabled={saveTokenize.isPending}
                  onClick={() => saveTokenize.mutate()}
                >
                  Save token link
                </Button>
              </div>
            )}

            {tokenized && (
              <div className="mt-4">
                {(isBusy(dashboardQuery) || isBusy(totalsQuery)) && <SectionSkeleton />}
                {dashboardQuery.error && (
                  <BackerNotice message={plainError(dashboardQuery.error, "Token details couldn’t load.")} onRetry={() => { void dashboardQuery.refetch(); }} retrying={dashboardQuery.isFetching} />
                )}
                {!isBusy(dashboardQuery) && !isBusy(totalsQuery) && !dashboardQuery.error && dashboardQuery.data && <TokenDashboard dash={dashboardQuery.data} backed={backed} />}
              </div>
            )}

            {mint && !tokenized && (
              <div className="mt-4">
                {isBusy(liquidityQuery) ? <SectionSkeleton /> : liquidityQuery.error ? (
                  <BackerNotice message={plainError(liquidityQuery.error, "Token details couldn’t load.")} onRetry={() => { void liquidityQuery.refetch(); }} retrying={liquidityQuery.isFetching} />
                ) : liquidityQuery.data?.pass != null ? <LiquidityBadge check={liquidityQuery.data} /> : null}
              </div>
            )}
            <div className="mt-6 rounded-2xl border border-border p-4">
              <h3 className="text-sm font-semibold">Devnet treasury</h3>
              <p className="mt-1 break-all tabular-nums text-xs text-muted-foreground">{treasuryAddress}</p>
              {!project.devnet_treasury && (
                // The fallback address is public. The screen does not name a ticker.
                <p className="mt-1 text-sm text-muted-foreground">
                  Using the Rhozeland DevNet treasury.
                </p>
              )}
              {isOwner && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={treasuryDraft}
                    onChange={(event) => setTreasuryDraft(event.target.value)}
                    placeholder="Devnet address"
                    className="border-input bg-card tabular-nums text-xs text-foreground"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => saveTreasury.mutate()}
                    disabled={saveTreasury.isPending}
                  >
                    Save
                  </Button>
                </div>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                This address receives test SOL only. Switch your wallet to Devnet before you approve.
              </p>
            </div>

            </BackerDetails>
            <LaunchCoinCard className="mt-4" projectId={projectId} mint={mint} ticker={project.linked_token_ticker} />
            <div className="sticky bottom-24 z-10 mt-6 rounded-2xl bg-card/95 p-2 shadow-sm backdrop-blur md:bottom-4">
              {!user ? (
                <Button type="button" className="w-full" onClick={() => requireAuth("Sign in to back this project")}>
                  Back this project
                </Button>
              ) : !connected ? (
                <Button type="button" className="w-full" onClick={() => setVisible(true)}>
                  <Wallet className="h-4 w-4" /> Connect wallet
                </Button>
              ) : (
                <Button
                  type="button"
                  className="w-full"
                  disabled={!canSettle}
                  onClick={() => settle.mutate()}
                >
                  {settle.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> {phase || "Working"}
                    </>
                  ) : (
                    "Settle on DevNet"
                  )}
                </Button>
              )}
              <p className="mt-2 text-center text-xs text-muted-foreground">
                RhozeOS checks this Devnet transfer the same way it checks a SOL payment: the signature, the treasury, and the amount.
              </p>
              {receipt && (
                <div className="mt-3 text-center text-sm">
                  <a
                    className="font-medium underline"
                    href={devnetExplorerTxUrl(receipt.signature)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on Solana Explorer
                  </a>
                  {!receipt.verified && (
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-2 w-full"
                      disabled={retryVerify.isPending}
                      onClick={() => retryVerify.mutate()}
                    >
                      Check verification again
                    </Button>
                  )}
                </div>
              )}
            </div>

            {isBusy(totalsQuery) ? <SectionSkeleton /> : totalsQuery.error ? <BackerNotice message={plainError(totalsQuery.error, "Backing totals couldn’t load.")} onRetry={() => { void totalsQuery.refetch(); }} retrying={totalsQuery.isFetching} /> : null}
            {isBusy(backingsQuery) ? <SectionSkeleton /> : backingsQuery.error ? <BackerNotice message={plainError(backingsQuery.error, "Recent backings couldn’t load.")} onRetry={() => { void backingsQuery.refetch(); }} retrying={backingsQuery.isFetching} /> : null}
            {[
              { state: saveTokenize, message: "The token link couldn’t save.", retry: () => saveTokenize.mutate() },
              { state: saveTreasury, message: "The treasury couldn’t save.", retry: () => saveTreasury.mutate() },
              { state: settle, message: "The transfer couldn’t finish. Check your wallet before retrying.", retry: () => settle.mutate() },
              { state: retryVerify, message: "The transfer couldn’t be verified.", retry: () => retryVerify.mutate() },
            ].map(({ state, message, retry }) => state.error ? <BackerNotice key={message} message={plainError(state.error, message)} onRetry={retry} retrying={state.isPending} /> : null)}
            {(backingsQuery.data?.length ?? 0) > 0 && (
              <ul className="mt-8 space-y-2 border-t border-border pt-4">
                {backingsQuery.data?.map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-3 text-sm">
                    <span>
                      <span className="font-medium capitalize">{row.status}</span>
                      <span className="text-muted-foreground">
                        {[ [row.amount_sol, "SOL"], [row.amount_cad, "CAD"], [row.amount_usd, "USD"] ].filter(([value]) => Number.isFinite(Number(value)) && Number(value) > 0).map(([value, label]) => ` · ${Number(value)} ${label}`).join("")}
                      </span>
                      {row.failure_reason && (
                        <span className="block text-xs text-muted-foreground">{"This backing couldn’t finish."}</span>
                      )}
                    </span>
                    {row.tx_signature && (
                      <a
                        className="shrink-0 underline"
                        href={devnetExplorerTxUrl(row.tx_signature)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Explorer
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {(backingsQuery.data?.length ?? 0) > 0 && <CoinGeckoCredit className="mt-3" />}
          </>
        )}
      </div>
    </BackerShell>
  );
};

const BackerDeskPage = () => {
  const { projectId } = useParams();
  if (!projectId) {
    return (
      <BackerShell hasPrice>
        <BackerFeed />
      </BackerShell>
    );
  }
  if (!isProjectId(projectId)) return <BackerShell><BackerNotFound /></BackerShell>;
  return <BackerDesk key={projectId} projectId={projectId} />;
};

export default BackerDeskPage;

