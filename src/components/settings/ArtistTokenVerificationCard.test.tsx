import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ArtistTokenVerificationCard from "./ArtistTokenVerificationCard";

describe("ArtistTokenVerificationCard", () => {
  it("shows canonical pending status and routes primary changes through the RPC callback", () => {
    const onSelectPrimary = vi.fn();
    render(
      <ArtistTokenVerificationCard
        profile={{
          token_submission_status: "pending",
          token_mint_address_pending: "PendingMintAddress1111111111111111111111111",
          token_ticker_pending: "PENDING",
          token_mint_address: "PrimaryMintAddress111111111111111111111111111",
        }}
        tokenMint="PendingMintAddress1111111111111111111111111"
        tokenTicker="PENDING"
        onTokenMintChange={vi.fn()}
        onTokenTickerChange={vi.fn()}
        onVerify={vi.fn()}
        approvedTokens={[
          { id: "primary-id", mint_address: "PrimaryMintAddress111111111111111111111111111", ticker: "LIVE", is_primary: true },
          { id: "secondary-id", mint_address: "SecondaryMintAddress111111111111111111111111", ticker: "NEXT", is_primary: false },
        ]}
        onSelectPrimary={onSelectPrimary}
        verifying={false}
        savingProfile={false}
      />,
    );

    expect(screen.getByText("Awaiting wallet verification")).toBeInTheDocument();
    expect(screen.getByText(/\$PENDING/)).toBeInTheDocument();
    const primarySelect = screen.getByRole("combobox", { name: "Primary token" });
    fireEvent.change(primarySelect, { target: { value: "secondary-id" } });
    expect(onSelectPrimary).toHaveBeenCalledExactlyOnceWith("secondary-id");
  });

  it("allows the sole approved token to be selected when no primary is set", () => {
    const onSelectPrimary = vi.fn();
    render(
      <ArtistTokenVerificationCard
        profile={{ token_submission_status: "approved" }}
        tokenMint="OnlyApprovedMint1111111111111111111111111"
        tokenTicker="ONLY"
        onTokenMintChange={vi.fn()}
        onTokenTickerChange={vi.fn()}
        onVerify={vi.fn()}
        approvedTokens={[{
          id: "only-approved-id",
          mint_address: "OnlyApprovedMint1111111111111111111111111",
          ticker: "ONLY",
          is_primary: false,
        }]}
        onSelectPrimary={onSelectPrimary}
        verifying={false}
        savingProfile={false}
      />,
    );

    const primarySelect = screen.getByRole("combobox", { name: "Primary token" });
    expect(screen.getByRole("option", { name: "Select a primary token" })).toBeInTheDocument();
    fireEvent.change(primarySelect, { target: { value: "only-approved-id" } });
    expect(onSelectPrimary).toHaveBeenCalledExactlyOnceWith("only-approved-id");
  });
});
