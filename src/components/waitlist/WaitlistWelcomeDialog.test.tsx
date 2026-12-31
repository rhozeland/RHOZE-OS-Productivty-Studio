import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import WaitlistWelcomeDialog from "@/components/waitlist/WaitlistWelcomeDialog";

describe("WaitlistWelcomeDialog", () => {
  it("does not open a popup, reminder, or floating waitlist button", () => {
    render(<WaitlistWelcomeDialog />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join the list" })).not.toBeInTheDocument();
  });
});
