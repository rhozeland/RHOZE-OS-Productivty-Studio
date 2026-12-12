/**
 * The only file that imports Privy. Loaded on demand by LoyaltyWalletCard
 * when an app id is configured. Privy creates and holds the wallet; this
 * component only reads the public address and the on-chain balance.
 */
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import CopyButton from "@/components/launch/CopyButton";
import { Button } from "@/components/ui/button";
import { embeddedSolanaAddress, fetchRhozeBalance, shortAddress } from "@/lib/loyalty-wallet";

const WalletStatus = () => {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const address = embeddedSolanaAddress(user?.linkedAccounts as never);

  const balanceQuery = useQuery({
    queryKey: ["loyalty-rhoze-balance", address],
    enabled: !!address,
    staleTime: 60_000,
    retry: false,
    queryFn: () => fetchRhozeBalance(address!),
  });

  if (!ready) return <div aria-hidden className="h-10 w-48 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />;

  if (!address) {
    return (
      <>
        <Button
          type="button"
          className="rounded-full"
          onClick={async () => {
            // A session without a wallet is restarted so the wallet is created on login.
            if (authenticated) await logout();
            login();
          }}
        >
          Set up your wallet
        </Button>
        <p className="mt-3 text-sm text-muted-foreground">Balance <span className="ml-2 tabular-nums text-foreground">—</span></p>
      </>
    );
  }

  const balance = balanceQuery.data;
  const loadingBalance = balanceQuery.isLoading;
  const hasBalance = Number.isFinite(balance as number);
  const balanceUnread = !hasBalance && !loadingBalance;
  return (
    <>
      <p className="flex items-center gap-2 text-sm font-medium">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-mint/40"><Check className="h-3 w-3" /></span>
        Embedded wallet ready
      </p>
      <div className="mt-2 flex items-center gap-2">
        <p className="text-sm tabular-nums text-muted-foreground" title={address}>{shortAddress(address)}</p>
        <CopyButton value={address} label="wallet address" />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Balance
        <span className="ml-2 tabular-nums text-foreground">
          {hasBalance ? `${Number(balance).toLocaleString("en-US", { maximumFractionDigits: 2 })} $RHOZE` : "—"}
        </span>
      </p>
      {balanceUnread && (
        <p className="mt-1 text-xs text-muted-foreground">The balance couldn’t be read right now.</p>
      )}
    </>
  );
};

const PrivyLoyaltyWallet = ({ appId }: { appId: string }) => (
  <PrivyProvider
    appId={appId}
    config={{
      loginMethods: ["email", "google"],
      appearance: { theme: "light", walletChainType: "solana-only" },
      embeddedWallets: {
        ethereum: { createOnLogin: "off" },
        solana: { createOnLogin: "users-without-wallets" },
      },
    }}
  >
    <WalletStatus />
  </PrivyProvider>
);

export default PrivyLoyaltyWallet;
