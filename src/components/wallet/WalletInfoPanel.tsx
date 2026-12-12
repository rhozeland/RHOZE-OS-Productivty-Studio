import { useQuery } from "@tanstack/react-query";
import { useWallet } from "@solana/wallet-adapter-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Separator } from "@/components/ui/separator";
import ClaimLimitsControl from "@/components/settings/ClaimLimitsControl";
import WalletButton from "@/components/WalletButton";
import PendingWalletChangeNotice from "@/components/wallet/PendingWalletChangeNotice";

async function fetchLinkedWallet() {
  const { data, error } = await supabase.rpc("get_my_private_profile_fields");
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("Could not load your linked wallet.");

  return { walletAddress: row.wallet_address || null };
}

type WalletUnlinkedStateProps = { connected: boolean };

const WalletUnlinkedState = ({ connected }: WalletUnlinkedStateProps) => (
  <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 space-y-3">
    <p className="text-sm text-foreground font-medium">No wallet connected</p>
    <p className="text-xs text-muted-foreground">
      {connected
        ? "Your wallet is connected in this browser but isn't linked to your Rhozeland account yet. Open the wallet menu and choose “Verify wallet.”"
        : "Link Phantom, Solflare, or Backpack to claim $RHOZE and trade Artist Shares. You'll sign a free off-chain message to verify ownership."}
    </p>
    <WalletButton />
  </div>
);

type WalletQueryErrorProps = { onRetry: () => void };

const WalletQueryError = ({ onRetry }: WalletQueryErrorProps) => (
  <div className="space-y-2">
    <p className="text-sm text-destructive">Could not load your linked wallet.</p>
    <button
      type="button"
      className="text-sm text-primary underline-offset-4 hover:underline"
      onClick={onRetry}
    >
      Try again
    </button>
  </div>
);

function WalletBindingResult({
  isLoading,
  isError,
  walletAddress,
  connected,
  onRetry,
}: {
  isLoading: boolean;
  isError: boolean;
  walletAddress?: string | null;
  connected: boolean;
  onRetry: () => void;
}) {
  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Checking linked wallet…</p>;
  }
  if (isError) return <WalletQueryError onRetry={onRetry} />;
  if (!walletAddress) return <WalletUnlinkedState connected={connected} />;

  return (
    <>
      <code className="block text-xs tabular-nums bg-muted px-3 py-2 rounded-lg truncate">
        {walletAddress}
      </code>
      <PendingWalletChangeNotice />
    </>
  );
}

/**
 * Self-contained wallet info panel — reused inside the Vault "Wallet" lightbox.
 * Shows the connected Solana wallet (or empty state) and the claim safety
 * limits control. Wallet binding is intentionally 1:1 and locked once
 * verified; switching goes through an admin-approved change request.
 */
const WalletInfoPanel = () => {
  const { user } = useAuth();
  const { connected } = useWallet();

  // WalletButton refreshes this key after a wallet is linked or a change is filed.
  const walletProfileQuery = useQuery({
    queryKey: ["wallet-panel-profile", user?.id],
    enabled: !!user,
    queryFn: fetchLinkedWallet,
  });

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">
          One verified wallet is linked per account. To change it, connect the replacement wallet and choose “Request wallet change” from the wallet menu; the request requires admin approval.
        </p>
        <WalletBindingResult
          isLoading={walletProfileQuery.isLoading}
          isError={walletProfileQuery.isError}
          walletAddress={walletProfileQuery.data?.walletAddress}
          connected={connected}
          onRetry={() => void walletProfileQuery.refetch()}
        />
      </div>
      <Separator />
      <ClaimLimitsControl />
    </div>
  );
};

export default WalletInfoPanel;
