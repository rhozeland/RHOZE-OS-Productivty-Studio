import { describe, expect, it } from "vitest";
import { mergeFaq } from "@/lib/pitch-faq";

describe("published answers", () => {
  it("adds a new answer under the questions already on the page", () => {
    const page = mergeFaq(
      [{ q: "What if the goal is missed?", a: "Fan pledges are fully refunded." }],
      [{ q: "When is the mall open?", a: "The first shops open with the build." }],
    );
    expect(page).toHaveLength(2);
    expect(page[1].q).toBe("When is the mall open?");
  });

  it("does not repeat a question that is already written", () => {
    const page = mergeFaq(
      [{ q: "What if the goal is missed?", a: "Fan pledges are fully refunded." }],
      [{ q: "What if the goal is missed?", a: "A different answer." }, { q: " ", a: "blank" }],
    );
    expect(page).toEqual([{ q: "What if the goal is missed?", a: "Fan pledges are fully refunded." }]);
  });
});
