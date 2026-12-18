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
    const labels = ["Home", "Discover", "Directory", "Workspace", "Feed"];
    const links = screen.getAllByRole("link").map((link) => link.textContent?.trim());
    const indexes = labels.map((label) => links.indexOf(label));
    expect(indexes.every((index) => index >= 0)).toBe(true);
    for (let i = 1; i < indexes.length; i += 1) {
      expect(indexes[i]).toBeGreaterThan(indexes[i - 1]);
    }
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" }).querySelector(".rhoze-nav-lens")?.className).toContain("rhoze-gradient");
    expect(document.querySelector("[data-sidebar='sidebar']")?.className).toContain("rhoze-glass-dock");
    expect(document.querySelector("[data-sidebar='sidebar']")?.className).toContain("rounded-[28px]");
  });

  it("defaults the desktop dock to a floating icon capsule with the same five labels", () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { enabled: false } } })}>
        <MemoryRouter initialEntries={["/pitch"]}>
          <SidebarProvider defaultOpen={false}>
            <AppSidebar />
          </SidebarProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const shell = document.querySelector("[data-presentation='dock']");
    expect(shell).toHaveAttribute("data-collapsible", "icon");
    expect(document.querySelector("[data-sidebar='sidebar']")?.className).toContain("rounded-full");
    for (const label of ["Home", "Discover", "Directory", "Workspace", "Feed"]) {
      const link = screen.getByRole("link", { name: label });
      expect(link).toHaveAttribute("aria-label", label);
      expect(link).toHaveAttribute("title", label);
    }
    expect(screen.getByRole("link", { name: "Discover" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Discover" }).querySelector(".rhoze-nav-lens")?.className).toContain("rhoze-gradient");
  });
});