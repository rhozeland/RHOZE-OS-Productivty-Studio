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
      // Step 1: Send SOL to the configured treasury. DevNet is the default cluster.
      setStatus("Sending SOL...");
      const recipient = new PublicKey(solanaConfig.treasuryAddress);
      let signature: string;
      if (solanaConfig.environment === "devnet") {
        const lamports = Math.round(solAmount * LAMPORTS_PER_SOL);
        if (!Number.isInteger(lamports) || lamports <= 0) {
          throw new Error("Enter a SOL amount greater than zero");
        }
        const transaction = await createDevnetTransfer(publicKey, recipient, lamports);
        signature = await sendTransaction(transaction, getDevnetConnection());
        setStatus("Confirming on DevNet...");
        await confirmDevnetTransaction(signature);
      } else {
        const transaction = await createTransferTransaction(publicKey, recipient, solAmount);
        signature = await sendTransaction(transaction, getConnection());
        setStatus("Confirming on-chain...");
        await confirmTransaction(signature);
      }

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
