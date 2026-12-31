import { describe, expect, it } from "vitest";
import { draftFromSnapshot } from "./rhozeland-draft";
import { sameAccount } from "./rhozeland-snapshot";

describe("rhozeland publish handoff", () => {
  it("keeps the project on the same verified email", () => {
    const snapshot = { account: { email: "Ada@Rhozeland.com" } };
    expect(sameAccount(snapshot, "ada@rhozeland.com")).toBe(true);
    expect(sameAccount(snapshot, "other@rhozeland.com")).toBe(false);
  });
  it("builds a draft the creator can publish", () => {
    const draft = draftFromSnapshot({
      project: { title: "Xmas song", summary: "xmas song", cover_url: "https://rhozeland.com/cover.jpg" },
      pitch: { goal_cad: null },
      roadmap: [{ title: "Mix", due_on: "2027-01-02" }],
    });
    expect(draft.title).toBe("Xmas song");
    expect(draft.goalCad).toBeNull();
    expect(draft.cover).toBe("https://rhozeland.com/cover.jpg");
    expect(draft.milestones[0]?.title).toBe("Mix");
  });
});
