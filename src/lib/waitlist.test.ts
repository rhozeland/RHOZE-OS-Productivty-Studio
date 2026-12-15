import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveWaitlist } from "@/lib/waitlist";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));

describe("saveWaitlist", () => {
  beforeEach(() => {
    mocks.insert.mockReset();
    mocks.from.mockReset();
    mocks.from.mockReturnValue({ insert: mocks.insert });
  });

  it("rejects an invalid email without calling the backend", async () => {
    const result = await saveWaitlist("not-an-email");

    expect(result).toEqual({ status: "error", note: "Enter a valid email." });
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("treats an existing email as a successful signup", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505", message: "duplicate key" } });

    const result = await saveWaitlist("person@example.com");

    expect(result.status).toBe("done");
  });

  it("returns a readable error when the request throws", async () => {
    mocks.insert.mockRejectedValue(new Error("Offline"));

    const result = await saveWaitlist("person@example.com");

    expect(result).toEqual({ status: "error", note: "We couldn't add that email. Try again." });
  });
});
