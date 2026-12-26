/**
 * Privy embedded Solana wallet for USDC pledges.
 * This is the second Privy surface besides the loyalty card. Square checkout
 * never loads this file. The fan signs in with email or Google, then the
 * embedded wallet sends USDC.
 */
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useSignAndSendTransaction, useWallets } from "@privy-io/react-auth/solana";
import { type Transaction } from "@solana/web3.js";
import { privyAppId } from "@/lib/loyalty-wallet";
import { currentUsdcNetwork, encodeTx, signatureToBase58 } from "@/lib/usdc-pledge";

export type PrivyPayHandle = {
  address: string | null;
  ready: boolean;
  login: () => void;
  send: (tx: Transaction) => Promise<string>;
};

export function PrivyUsdcProvider({ children }: { children: React.ReactNode }) {
  const appId = privyAppId();
  if (!appId) return <>{children}</>;
  return (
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
      {children}
    </PrivyProvider>
  );
}

/** Reads the embedded wallet and can send a prepared USDC transfer. */
export function usePrivyUsdcWallet(): PrivyPayHandle {
  const { ready, authenticated, login } = usePrivy();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  const wallet = wallets[0] ?? null;
  const address = wallet?.address ?? null;

  const send = async (tx: Transaction) => {
    if (!wallet) throw new Error("Sign in with email or Google to use the embedded wallet.");
    const chain = currentUsdcNetwork() === "mainnet" ? "solana:mainnet" : "solana:devnet";
    const result = await signAndSendTransaction({
      transaction: encodeTx(tx),
      wallet,
      chain,
    });
    return signatureToBase58(result.signature);
  };

  return {
    address,
    ready: ready && (!authenticated || !!address),
    login: () => { login(); },
    send,
  };
}
