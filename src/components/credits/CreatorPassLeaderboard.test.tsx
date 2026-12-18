import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import CreatorPassLeaderboard from "@/components/credits/CreatorPassLeaderboard";

vi.mock("@/lib/leaderboardSource", () => ({
  loadUnifiedLeaderboard: vi.fn(async () => ({
    people: [
      { key: "history:1", name: "Stefann", photo: null, href: null, points: 4025, historical: true },
      { key: "account:m-c6ac7c", name: "Madi", photo: null, href: "/creator/m-c6ac7c", points: 2100, historical: false },
    ],
    appBoardAvailable: false,
    self: { key: "account:m-c6ac7c", name: "Madi", photo: null, href: "/creator/m-c6ac7c", points: 2100, historical: false },
  })),
}));

describe("CreatorPassLeaderboard", () => {
  it("shows the shared standings with readable rank text", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CreatorPassLeaderboard userId="viewer" />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Top movers" })).toBeInTheDocument();
    const madi = await screen.findByRole("link", { name: /Madi/ });
    expect(madi).toHaveAttribute("href", "https://rhozeland.com/creator/m-c6ac7c");
    expect(screen.getByText("Stefann")).toBeInTheDocument();
    expect(screen.getByText("Community points")).toBeInTheDocument();
    expect(screen.getAllByText("2,100").length).toBeGreaterThan(0);
    const first = screen.getByText("1");
    expect(first.className).toContain("text-[#231F20]");
    expect(first.className).toContain("rhoze-gradient");
  });
});
