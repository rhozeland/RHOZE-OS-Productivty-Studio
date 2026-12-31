import { describe, expect, it } from "vitest";
import { handoffReviewLinks } from "@/lib/handoff-review";

describe("handoff refill review", () => {
  it("sends the owner to the draft and Manage, not to publish", () => {
    expect(handoffReviewLinks("pitch-1")).toEqual({
      draft: "/pitch/pitch-1",
      manage: "/pitch/pitch-1/studio",
    });
  });
});
