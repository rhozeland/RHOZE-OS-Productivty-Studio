import { useMemo, type ComponentType, type ReactNode } from "react";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { clusterApiUrl } from "@solana/web3.js";

import "@solana/wallet-adapter-react-ui/styles.css";

const SOLANA_NETWORK = "mainnet-beta";

export const SolanaWalletProvider = ({ children }: { children: ReactNode }) => {
  const endpoint = useMemo(() => clusterApiUrl(SOLANA_NETWORK), []);

  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    []
  );

  // The wallet package is typed for React 19. This app checks JSX as React 18,
  // so the providers are cast to the elements we actually render.
  const SolanaConnectionProvider = ConnectionProvider as unknown as ComponentType<{
    endpoint: string;
    children?: ReactNode;
  }>;
  const SolanaWalletProviders = WalletProvider as unknown as ComponentType<{
    wallets: typeof wallets;
    autoConnect?: boolean;
    children?: ReactNode;
  }>;
  const SolanaWalletModal = WalletModalProvider as unknown as ComponentType<{ children?: ReactNode }>;

  return (
    <SolanaConnectionProvider endpoint={endpoint}>
      <SolanaWalletProviders wallets={wallets} autoConnect>
        <SolanaWalletModal>{children}</SolanaWalletModal>
      </SolanaWalletProviders>
    </SolanaConnectionProvider>
  );
};
