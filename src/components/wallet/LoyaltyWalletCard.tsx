/**
 * $RHOZE Loyalty Wallet card. Privy is optional and isolated here: it is
 * only downloaded and mounted when VITE_PRIVY_APP_ID is set and a user is
 * signed in. It never touches sign-in or the Phantom/Solflare wallet flow,
 * and this app never sees or stores a private key.
 */
import { Component, Suspense, lazy, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Wallet } from "lucide-react";
import { useAuthGate } from "@/components/AuthGateDialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { LOYALTY_COPY, LOYALTY_PENDING_COPY, privyAppId } from "@/lib/loyalty-wallet";

const PrivyLoyaltyWallet = lazy(() => import("./PrivyLoyaltyWallet"));

const Pending = () => <p className="text-sm text-muted-foreground">{LOYALTY_PENDING_COPY}</p>;

/** If the embedded-wallet service fails to load, the card falls back quietly. */
class WalletBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Pending /> : this.props.children;
  }
}

const LoyaltyWalletCard = ({ className = "" }: { className?: string }) => {
  const { user } = useAuth();
  const { requireAuth } = useAuthGate();
  const appId = privyAppId();

  return (
    <section
      aria-label="$RHOZE Loyalty Wallet"
      className={`rounded-3xl border border-border bg-card/70 p-5 shadow-sm backdrop-blur-xl sm:p-6 ${className}`.trim()}
    >
      <div className="flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-sky/30 text-foreground">
          <Wallet className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl">$RHOZE Loyalty Wallet</h2>
          <p className="mt-1 text-sm text-muted-foreground">{LOYALTY_COPY}</p>
        </div>
      </div>

      <div className="mt-5 rounded-2xl bg-muted/60 px-4 py-4">
        {!user ? (
          <Button type="button" className="rounded-full" onClick={() => requireAuth("Sign in to get your wallet")}>Sign in to get your wallet</Button>
        ) : !appId ? (
          <>
            <Pending />
            <p className="mt-3 text-sm text-muted-foreground">Balance <span className="ml-2 tabular-nums text-foreground">—</span></p>
          </>
        ) : (
          <WalletBoundary>
            <Suspense fallback={<div aria-hidden className="h-10 w-48 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />}>
              <PrivyLoyaltyWallet appId={appId} />
            </Suspense>
          </WalletBoundary>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-xs text-muted-foreground">Already have Phantom or Solflare? Keep using it — nothing changes.</p>
        <Link to="/credits" className="inline-flex items-center gap-1 text-xs text-foreground underline-offset-4 hover:underline">
          Rewards <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
    </section>
  );
};

export default LoyaltyWalletCard;
