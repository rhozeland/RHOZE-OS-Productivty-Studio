import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { AuthGateProvider } from "@/components/AuthGateDialog";
import { DIRECTORY_ENTRIES } from "@/lib/rhozeland-projects";
import DirectoryPage from "./DirectoryPage";

afterEach(cleanup);

function renderDirectory(isAuthenticated: boolean) {
  render(
    <MemoryRouter initialEntries={["/directory"]}>
      <AuthGateProvider isAuthenticated={isAuthenticated}>
        <Routes>
          <Route path="/directory" element={<DirectoryPage />} />
          <Route path="/project/:slug" element={<h1>Connected project</h1>} />
        </Routes>
      </AuthGateProvider>
    </MemoryRouter>,
  );
}

describe("Directory Connect", () => {
  it.each(DIRECTORY_ENTRIES.filter((entry) => !entry.href.startsWith("http")))(
    "opens the associated project for signed-in visitors: $name",
    (entry) => {
      renderDirectory(true);
      const row = screen.getByRole("heading", { name: entry.name }).closest("li")!;
      fireEvent.click(within(row).getByRole("link", { name: "Connect" }));
      expect(screen.getByRole("heading", { name: "Connected project" })).toBeInTheDocument();
    },
  );

  it("keeps signed-out visitors on the directory and opens sign-in", () => {
    renderDirectory(false);
    const row = screen.getByRole("heading", { name: "Cozal" }).closest("li")!;
    fireEvent.click(within(row).getByRole("link", { name: "Connect" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Sign in to connect");
    expect(screen.queryByText("Connected project")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Directory", hidden: true })).toBeInTheDocument();
  });

  it("uses the business website for the external Connect destination", () => {
    renderDirectory(true);
    const row = screen.getByRole("heading", { name: "Rhozeland" }).closest("li")!;
    expect(within(row).getByRole("link", { name: "Connect" })).toHaveAttribute(
      "href", "https://www.rhozeland.com",
    );
  });
});