import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  createTransferTransaction,
  confirmTransaction,
  getConnection,
} from "@/lib/solana";
import {
  confirmDevnetTransaction,
  createDevnetTransfer,
  getDevnetConnection,
} from "@/lib/solana-devnet";
import { getSolanaConfig } from "@/lib/solana-rhoze-config";
import { toast } from "sonner";
import { Loader2, Wallet } from "lucide-react";

// Public DevNet treasury. Resolved through the safe config so a blank env never crashes the page.
export const TREASURY_ADDRESS = getSolanaConfig().treasuryAddress;

type SolSender = {
  publicKey: import("@solana/web3.js").PublicKey;
  sendTransaction: (transaction: import("@solana/web3.js").Transaction, connection: import("@solana/web3.js").Connection) => Promise<string>;
};

/** Send the booking SOL on the configured cluster. DevNet is the default. */
async function submitSolPayment(sender: SolSender, solAmount: number, treasuryAddress: string, environment: string): Promise<string> {
  const recipient = new PublicKey(treasuryAddress);
  if (environment !== "devnet") {
    const transaction = await createTransferTransaction(sender.publicKey, recipient, solAmount);
    const signature = await sender.sendTransaction(transaction, getConnection());
    await confirmTransaction(signature);
    return signature;
  }
  const lamports = Math.round(solAmount * LAMPORTS_PER_SOL);
  if (!Number.isInteger(lamports) || lamports <= 0) {
    throw new Error("Enter a SOL amount greater than zero");
  }
  const transaction = await createDevnetTransfer(sender.publicKey, recipient, lamports);
  const signature = await sender.sendTransaction(transaction, getDevnetConnection());
  await confirmDevnetTransaction(signature);
  return signature;
}

interface PaySolAndVerifyProps {
  solAmount: number;
  /**
   * @deprecated Credits are now derived server-side from the verified on-chain amount.
   * This value is no longer trusted by the backend. Kept for backward compatibility only.
   */
  creditsToAdd?: number;
  description: string;
  type?: string;
  /** "subscription" tells the backend not to award credits (tier benefits applied separately). */
  intent?: "credits" | "subscription";
  onSuccess?: () => void;
  label?: string;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  disabled?: boolean;
}

const PaySolAndVerify = ({
  solAmount,
  description,
  type = "purchase",
  intent = "credits",
  onSuccess,
  label,
  className,
  variant = "outline",
  disabled,
}: PaySolAndVerifyProps) => {
  const { publicKey, sendTransaction, connected } = useWallet();
  const { setVisible } = useWalletModal();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  // DevNet by default. This read never throws when mint, program, treasury, or payout env vars are unset.
  const solanaConfig = getSolanaConfig();

  const handlePay = async () => {
    if (!publicKey) {
      toast.error("Connect your wallet first");
      return;
    }

    setLoading(true);
    try {
      setStatus("Sending SOL...");
      const signature = await submitSolPayment(
        { publicKey, sendTransaction },
        solAmount,
        solanaConfig.treasuryAddress,
        solanaConfig.environment,
      );

      // Step 3: Verify on backend and credit user
      setStatus("Verifying & crediting...");
      const { data, error } = await supabase.functions.invoke("verify-sol-payment", {
        body: {
          signature,
          expected_sol: solAmount,
          description,
          type,
          intent,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      const awarded = data?.credits_added ?? 0;
      toast.success(
        intent === "subscription"
          ? `Payment confirmed! Tx: ${signature.slice(0, 8)}...`
          : `Payment confirmed! ${awarded} credit(s) added. Tx: ${signature.slice(0, 8)}...`
      );
      onSuccess?.();
    } catch (error: any) {
      const msg = error?.message || "Transaction failed";
      if (msg.includes("User rejected")) {
        toast.error("Transaction cancelled");
      } else {
        toast.error(msg);
      }
    } finally {
      setLoading(false);
      setStatus("");
    }
  };

  if (!connected) {
    return (
      <Button variant={variant} className={className} onClick={() => setVisible(true)}>
        <Wallet className="mr-2 h-4 w-4" />
        Connect Wallet First
      </Button>
    );
  }

  return (
    <Button
      variant={variant}
      className={className}
      onClick={handlePay}
      disabled={loading || disabled}
    >
      {loading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {status || "Processing..."}
        </>
      ) : (
        <>
          <Wallet className="mr-2 h-4 w-4" />
          {label || `Pay ${solAmount} SOL`}
        </>
      )}
    </Button>
  );
};

export default PaySolAndVerify;
