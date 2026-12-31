import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CommandSearch } from "./CommandSearch";

beforeAll(() => {
  // cmdk measures the list with ResizeObserver, which jsdom does not provide.
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as typeof ResizeObserver;
  // cmdk also scrolls the active row into view.
  Element.prototype.scrollIntoView = () => undefined;
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({ or: () => ({ limit: async () => ({ data: [] }) }) }),
          or: () => ({ limit: async () => ({ data: [] }) }),
        }),
        neq: () => ({ or: () => ({ limit: async () => ({ data: [] }) }) }),
      }),
    }),
  },
}));

vi.mock("@/lib/pitch-db", () => ({
  listLivePitches: async () => [],
}));

describe("CommandSearch", () => {
  it("gives the search dialog an accessible title", () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CommandSearch open onOpenChange={() => undefined} onGo={() => undefined} />
      </QueryClientProvider>,
    );
    // Radix names the dialog from DialogTitle. Without it, the palette fails the a11y check.
    expect(screen.getByRole("dialog", { name: "Search" })).toBeInTheDocument();
  });
});
