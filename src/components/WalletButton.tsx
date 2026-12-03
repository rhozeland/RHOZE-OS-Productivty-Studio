import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { Wallet as WalletIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  WalletVerificationError,
  runWalletVerificationOnce,
  verifyWalletOwnership,
  type SignMessageFn,
} from "@/lib/wallet-verification";
import {
  PENDING_WALLET_CHANGE_QUERY_KEY,
  usePendingWalletChange,
} from "@/hooks/usePendingWalletChange";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Copy,
  LogOut,
  ChevronDown,
  ShieldCheck,
  ArrowLeftRight,
  Clock,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

type WalletBinding = { walletAddress: string | null; walletLocked: boolean };

// The account's linked wallet and its pending change, as every mounted
// WalletButton sees them.
type WalletStatus = {
  storedWallet: string | null;
  walletLocked: boolean;
  bindingLoaded: boolean;
  pendingWallet: string | null;
  // A pending-change lookup has succeeded at least once. A failed refresh
  // keeps that last answer; a lookup that never succeeded settles nothing, so
  // the menu won't offer a request the backend would refuse.
  pendingSettled: boolean;
  // No answer about the linked wallet could be loaded at all.
  bindingFailed: boolean;
  // No answer about a pending change could be loaded at all.
  pendingFailed: boolean;
};

// Query keys of other views that show the linked wallet; refreshed once a
// wallet is verified so they pick it up without a reload.
const LINKED_WALLET_QUERY_KEYS = [
  "wallet-panel-profile",
  "vault-wallet",
  "rewards-profile-verify",
  "firstrun-profile",
  "my-profile",
];

// user:wallet pairs already auto-prompted for while the wallet stays
// connected, so the signature request doesn't re-fire on every render or
// remount. Reconnecting the wallet or the "Verify wallet" menu item retries.
const autoVerifyAttempted = new Set<string>();

const VERIFY_TOAST_ID = "wallet-verification";

const UNBOUND: WalletBinding = { walletAddress: null, walletLocked: false };

const PILL_CLASS =
  "inline-flex items-center gap-2 h-8 px-3 rounded-full bg-foreground/10 text-foreground/70 text-xs backdrop-blur-sm border border-border hover:bg-foreground/15 transition-colors";

const bindingKey = (user: User | null) => ["wallet-button-binding", user?.id];

async function fetchWalletBinding(): Promise<WalletBinding> {
  const { data, error } = await supabase.rpc("get_my_private_profile_fields");
  if (error) throw error;
  const row = data?.[0];
  return {
    walletAddress: row?.wallet_address || null,
    walletLocked: !!row?.wallet_locked,
  };
}

function useWalletStatus(user: User | null) {
  // Shared by every mounted WalletButton so they agree on the linked wallet.
  const binding = useQuery({
    queryKey: bindingKey(user),
    enabled: !!user,
    queryFn: fetchWalletBinding,
  });
  const { walletAddress: storedWallet, walletLocked } =
    binding.data ?? UNBOUND;
  // A change can only be pending while a wallet is linked.
  const pending = usePendingWalletChange({ enabled: !!storedWallet });
  // React Query keeps the last good data when a refresh fails, so both
  // lookups keep their last answer; only one that never succeeded has failed.
  const bindingKnown = binding.data !== undefined;
  const pendingKnown = pending.data !== undefined;
  const bindingFailed = binding.isError && !bindingKnown;
  // A disabled query keeps its last error, so only count it while it applies.
  const pendingFailed = !!storedWallet && pending.isError && !pendingKnown;
  const status: WalletStatus = {
    storedWallet,
    walletLocked,
    bindingLoaded: bindingKnown,
    pendingWallet: pending.data?.requestedWallet ?? null,
    pendingSettled: pendingKnown,
    bindingFailed,
    pendingFailed,
  };
  // Re-reads whichever lookup failed.
  const retryLoad = () => {
    if (bindingFailed) void binding.refetch();
    if (pendingFailed) void pending.refetch();
  };
  return { status, retryLoad };
}

type VerificationRun = {
  user: User;
  walletAddress: string;
  signMessage: SignMessageFn | undefined;
  queryClient: QueryClient;
};

const errorMessage = (e: unknown, fallback: string) =>
  (e as Error)?.message || fallback;

const markLinked = ({ queryClient, user, walletAddress }: VerificationRun) =>
  queryClient.setQueryData<WalletBinding>(bindingKey(user), {
    walletAddress,
    walletLocked: true,
  });

// Links the wallet only after the backend has verified a fresh signed
// challenge — this component never writes profiles.wallet_address itself.
async function linkWallet(run: VerificationRun) {
  const { user, walletAddress, signMessage, queryClient } = run;
  try {
    await runWalletVerificationOnce(`${user.id}:${walletAddress}`, () =>
      verifyWalletOwnership({ walletAddress, signMessage }),
    );
    markLinked(run);
    for (const key of LINKED_WALLET_QUERY_KEYS) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
    toast.success("Wallet verified and linked to your account", {
      id: VERIFY_TOAST_ID,
    });
  } catch (e) {
    onLinkFailed(run, e);
  }
}

function onLinkFailed(run: VerificationRun, e: unknown) {
  // Linked meanwhile (e.g. from another tab) — the backend says so.
  if (e instanceof WalletVerificationError && e.code === "already_linked") {
    markLinked(run);
    return;
  }
  run.queryClient.invalidateQueries({ queryKey: bindingKey(run.user) });
  toast.error(
    errorMessage(e, "Wallet verification failed. Please try again."),
    { id: VERIFY_TOAST_ID },
  );
}

// Proves the connected wallet and files a replacement request; the linked
// wallet only changes once an admin approves it.
async function requestChange(run: VerificationRun) {
  const { user, walletAddress, signMessage } = run;
  try {
    await runWalletVerificationOnce(`${user.id}:${walletAddress}:change`, () =>
      verifyWalletOwnership({ walletAddress, signMessage, intent: "change" }),
    );
    toast.success("Wallet change requested. An admin will review it.", {
      id: VERIFY_TOAST_ID,
    });
  } catch (e) {
    toast.error(
      errorMessage(e, "Wallet change request failed. Please try again."),
      { id: VERIFY_TOAST_ID },
    );
  } finally {
    // Picks up the new request, or the one that blocked this attempt.
    run.queryClient.invalidateQueries({
      queryKey: [PENDING_WALLET_CHANGE_QUERY_KEY, user.id],
    });
  }
}

function useWalletVerification(
  user: User | null,
  signMessage: SignMessageFn | undefined,
) {
  const queryClient = useQueryClient();
  const [verifying, setVerifying] = useState(false);

  const start = useCallback(
    async (
      flow: (run: VerificationRun) => Promise<void>,
      walletAddress: string,
    ) => {
      if (!user) return;
      setVerifying(true);
      try {
        await flow({ user, walletAddress, signMessage, queryClient });
      } finally {
        setVerifying(false);
      }
    },
    [user, signMessage, queryClient],
  );

  const verifyWallet = useCallback(
    (walletAddress: string) => start(linkWallet, walletAddress),
    [start],
  );
  const requestWalletChange = useCallback(
    (walletAddress: string) => start(requestChange, walletAddress),
    [start],
  );

  return {
    verifying,
    canStart: !!user && !!signMessage && !verifying,
    verifyWallet,
    requestWalletChange,
  };
}

// When the wallet disconnects or switches, allow a fresh auto-prompt for
// the old one next time, and re-read the linked wallet so a wallet
// changed elsewhere is noticed.
function useWalletSwitchRefresh(
  user: User | null,
  connectedAddress: string | null,
) {
  const queryClient = useQueryClient();
  const previousAddress = useRef(connectedAddress);
  useEffect(() => {
    const previous = previousAddress.current;
    previousAddress.current = connectedAddress;
    if (!user || previous === connectedAddress) return;
    if (previous) autoVerifyAttempted.delete(`${user.id}:${previous}`);
    if (connectedAddress) {
      queryClient.invalidateQueries(
        { queryKey: bindingKey(user) },
        { cancelRefetch: false },
      );
    }
  }, [user, connectedAddress, queryClient]);
}

type BoundWalletCheck = Omit<WalletStatus, "bindingLoaded" | "bindingFailed"> & {
  storedWallet: string;
  connectedAddress: string;
};

// The wallet a pending change asks for needs no warning: the user already
// requested it, and the status shows it's under review. If the pending change
// couldn't be loaded, the warning still names the bound wallet, without
// advice that may not apply.
function boundMessage(c: BoundWalletCheck, bound: string) {
  if (c.pendingFailed) return `Your account is bound to wallet ${bound}.`;
  if (!c.pendingSettled || c.pendingWallet === c.connectedAddress) return null;
  return c.pendingWallet
    ? `Your account is bound to wallet ${bound}. A change to another wallet is waiting for admin review.`
    : `Your account is bound to wallet ${bound}. To switch, choose “Request wallet change” in the Wallet menu.`;
}

function warnIfBoundElsewhere(c: BoundWalletCheck) {
  if (!c.walletLocked || c.storedWallet === c.connectedAddress) return;
  const bound = `${c.storedWallet.slice(0, 6)}...${c.storedWallet.slice(-4)}`;
  const message = boundMessage(c, bound);
  if (message) toast.error(message, { id: "wallet-bound-mismatch" });
}

type AutoVerifyInput = {
  user: User | null;
  connectedAddress: string | null;
  status: WalletStatus;
  verifyWallet: (walletAddress: string) => Promise<void>;
};

// Prompts once for a connected wallet when the account has none linked, and
// warns when the account is bound to a different wallet.
function useAutoVerify({
  user,
  connectedAddress,
  status,
  verifyWallet,
}: AutoVerifyInput) {
  const {
    bindingLoaded,
    storedWallet,
    walletLocked,
    pendingSettled,
    pendingWallet,
    pendingFailed,
  } = status;
  useEffect(() => {
    if (!user || !connectedAddress) return;
    // Wait for the linked-wallet state: acting on a profile read that hasn't
    // finished (or never succeeded) would look like "no wallet linked yet".
    if (!bindingLoaded) return;

    if (storedWallet) {
      warnIfBoundElsewhere({
        storedWallet,
        walletLocked,
        pendingSettled,
        pendingWallet,
        pendingFailed,
        connectedAddress,
      });
      return;
    }

    const key = `${user.id}:${connectedAddress}`;
    if (autoVerifyAttempted.has(key)) return;
    autoVerifyAttempted.add(key);
    void verifyWallet(connectedAddress);
  }, [
    user,
    connectedAddress,
    bindingLoaded,
    storedWallet,
    walletLocked,
    pendingSettled,
    pendingWallet,
    pendingFailed,
    verifyWallet,
  ]);
}

async function disconnectWallet(disconnect: () => Promise<void>) {
  try {
    await disconnect();
    toast.success("Wallet disconnected");
  } catch {
    toast.error("Failed to disconnect");
  }
}

const LOAD_FAILED_LABEL = "Couldn't load wallet status";

function statusLabel(s: {
  linked: boolean;
  verifying: boolean;
  pendingReview: boolean;
  loadFailed: boolean;
}) {
  // First, so the title never states something the menu says it couldn't load.
  if (s.loadFailed) return LOAD_FAILED_LABEL;
  if (s.linked) return "Wallet linked to your account";
  if (s.verifying) return "Verifying wallet…";
  if (s.pendingReview) return "Wallet change pending admin review";
  return "Wallet not verified";
}

// A change needs a wallet already linked and no request waiting for review.
const changeAvailable = (s: WalletStatus) =>
  !!s.storedWallet && s.pendingSettled && !s.pendingWallet;

const StatusDot = ({
  linked,
  verifying,
}: {
  linked: boolean;
  verifying: boolean;
}) => (
  <span
    className={
      linked
        ? "h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]"
        : `h-2 w-2 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.7)]${verifying ? " animate-pulse" : ""}`
    }
  />
);

type WalletMenuProps = {
  address: string;
  status: WalletStatus;
  verifying: boolean;
  // Signed in, linked-wallet state loaded, wallet can sign, nothing running.
  ready: boolean;
  onVerify: () => void;
  onRequestChange: () => void;
  onRetry: () => void;
  onDisconnect: () => void;
};

// Says the wallet state couldn't be loaded and lets the user try again,
// instead of silently hiding the verify and change actions.
const LoadFailedItems = ({ onRetry }: { onRetry: () => void }) => (
  <>
    <DropdownMenuItem disabled>
      <AlertTriangle className="h-3.5 w-3.5 mr-2" />
      {LOAD_FAILED_LABEL}
    </DropdownMenuItem>
    <DropdownMenuItem onClick={onRetry}>
      <RefreshCw className="h-3.5 w-3.5 mr-2" />
      Try again
    </DropdownMenuItem>
  </>
);

const WalletMenu = ({
  address,
  status,
  verifying,
  ready,
  onVerify,
  onRequestChange,
  onRetry,
  onDisconnect,
}: WalletMenuProps) => {
  const linked = status.storedWallet === address;
  // A pending change only matters when this isn't the linked wallet.
  const loadFailed = status.bindingFailed || (status.pendingFailed && !linked);
  const canVerify = ready && !status.storedWallet;
  const canRequestChange = ready && !linked && changeAvailable(status);
  const title = statusLabel({
    linked,
    verifying,
    pendingReview: status.pendingWallet === address,
    loadFailed,
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" title={title} className={PILL_CLASS}>
          <StatusDot linked={linked} verifying={verifying} />
          <span className="font-mono">{`${address.slice(0, 4)}...${address.slice(-4)}`}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {loadFailed && <LoadFailedItems onRetry={onRetry} />}
        {canVerify && (
          <DropdownMenuItem onClick={onVerify}>
            <ShieldCheck className="h-3.5 w-3.5 mr-2" />
            Verify wallet
          </DropdownMenuItem>
        )}
        {canRequestChange && (
          <DropdownMenuItem onClick={onRequestChange}>
            <ArrowLeftRight className="h-3.5 w-3.5 mr-2" />
            Request wallet change
          </DropdownMenuItem>
        )}
        {status.pendingWallet && (
          <DropdownMenuItem disabled>
            <Clock className="h-3.5 w-3.5 mr-2" />
            Change pending review
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => {
            navigator.clipboard.writeText(address);
            toast.success("Address copied");
          }}
        >
          <Copy className="h-3.5 w-3.5 mr-2" />
          Copy address
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDisconnect}>
          <LogOut className="h-3.5 w-3.5 mr-2" />
          Disconnect wallet
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const WalletButton = () => {
  const { publicKey, connected, disconnect, signMessage } = useWallet();
  const { user } = useAuth();
  const connectedAddress = connected && publicKey ? publicKey.toBase58() : null;
  const { status, retryLoad } = useWalletStatus(user);
  const { verifying, canStart, verifyWallet, requestWalletChange } =
    useWalletVerification(user, signMessage);
  useWalletSwitchRefresh(user, connectedAddress);
  useAutoVerify({ user, connectedAddress, status, verifyWallet });

  if (!connectedAddress) return <WalletConnectTrigger />;

  return (
    <WalletMenu
      address={connectedAddress}
      status={status}
      verifying={verifying}
      ready={canStart && status.bindingLoaded}
      onVerify={() => void verifyWallet(connectedAddress)}
      onRequestChange={() => void requestWalletChange(connectedAddress)}
      onRetry={retryLoad}
      onDisconnect={() => void disconnectWallet(disconnect)}
    />
  );
};

const WalletConnectTrigger = () => {
  const { setVisible } = useWalletModal();
  return (
    <button
      type="button"
      onClick={() => setVisible(true)}
      className={PILL_CLASS}
    >
      <WalletIcon className="h-3 w-3" />
      <span>Wallet</span>
    </button>
  );
};

export default WalletButton;
