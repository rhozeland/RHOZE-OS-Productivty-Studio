import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const auth = vi.hoisted(() => ({ user: null as null | { id: string } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
// Privy must never load when no app id is set.
vi.mock("@/components/wallet/PrivyLoyaltyWallet", () => {
  throw new Error("Privy was loaded without an app id");
});

import LoyaltyWalletCard from "@/components/wallet/LoyaltyWalletCard";
import { DEFAULT_PRIVY_APP_ID, LOYALTY_COPY, LOYALTY_PENDING_COPY, embeddedSolanaAddress, privyAppId } from "@/lib/loyalty-wallet";

const renderCard = () => render(<MemoryRouter><LoyaltyWalletCard /></MemoryRouter>);

afterEach(() => {
  auth.user = null;
  vi.unstubAllEnvs();
});

describe("$RHOZE Loyalty Wallet card", () => {
  it("uses the owner's public app id when the env override is unset", () => {
    vi.stubEnv("VITE_PRIVY_APP_ID", undefined);
    expect(privyAppId()).toBe("cmxkrwy1101xq0gidkxfho8cm");
    expect(privyAppId()).toBe(DEFAULT_PRIVY_APP_ID);
  });

  it("uses a configured env override instead of the default", () => {
    vi.stubEnv("VITE_PRIVY_APP_ID", "  another-public-app-id  ");
    expect(privyAppId()).toBe("another-public-app-id");
  });

  it("does not load Privy or open a popup for guests with the default app id", () => {
    vi.stubEnv("VITE_PRIVY_APP_ID", undefined);
    renderCard();
    expect(screen.getByRole("button", { name: "Sign in to get your wallet" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the honest pending state, with no address or balance, when Privy is not configured", () => {
    vi.stubEnv("VITE_PRIVY_APP_ID", "");
    auth.user = { id: "u1" };
    expect(privyAppId()).toBeNull();
    renderCard();
    expect(screen.getByText(LOYALTY_COPY)).toBeInTheDocument();
    expect(screen.getByText(LOYALTY_PENDING_COPY)).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByText("Embedded wallet ready")).not.toBeInTheDocument();
    expect(screen.getByText("Already have Phantom or Solflare? Keep using it — nothing changes.")).toBeInTheDocument();
  });

  it("offers guests a calm sign-in action", () => {
    vi.stubEnv("VITE_PRIVY_APP_ID", "");
    renderCard();
    expect(screen.getByRole("button", { name: "Sign in to get your wallet" })).toBeInTheDocument();
    expect(screen.queryByText(LOYALTY_PENDING_COPY)).not.toBeInTheDocument();
  });

  it("only treats a Privy-held Solana wallet as the embedded wallet", () => {
    expect(embeddedSolanaAddress([
      { type: "email" },
      { type: "wallet", chainType: "ethereum", walletClientType: "privy", address: "0xabc" },
      { type: "wallet", chainType: "solana", walletClientType: "phantom", address: "Phantom111" },
      { type: "wallet", chainType: "solana", walletClientType: "privy", address: "Embedded111" },
    ])).toBe("Embedded111");
    expect(embeddedSolanaAddress([])).toBeNull();
    expect(embeddedSolanaAddress(undefined)).toBeNull();
  });
});
