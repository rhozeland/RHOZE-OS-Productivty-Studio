import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { SidebarProvider } from "@/components/ui/sidebar";
import AppSidebar from "./AppSidebar";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "sidebar-test-user" } }),
}));
vi.mock("@/hooks/useAdminCheck", () => ({
  useAdminCheck: () => ({ isAdmin: false }),
}));
vi.mock("@/hooks/useCreatorXP", () => ({
  useCreatorXP: () => ({ data: { streak: 3 } }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/SidebarRoleSwitcher", () => ({ default: () => null }));

describe("AppSidebar", () => {
  it("renders an active signed-in streak without a missing icon reference", () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { enabled: false } } })}>
        <MemoryRouter initialEntries={["/home"]}>
          <SidebarProvider>
            <AppSidebar />
          </SidebarProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText("3d")).toBeInTheDocument();
  });
});