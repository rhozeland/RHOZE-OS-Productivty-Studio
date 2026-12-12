import { describe, expect, it } from "vitest";
import { mergeHandoff, readRhozelandHandoff } from "./rhozeland-handoff";

describe("rhozeland.com handoff", () => {
  it("reads the short query from rhozeland.com", () => {
    const params = new URLSearchParams(
      "from=rhozeland&id=11111111-1111-4111-8111-111111111111&t=Holy%20Water&c=https%3A%2F%2Fcdn.example%2Fcover.jpg&by=Cozal&p=A%20song%20about%20faith&g=25000&s=holy-water",
    );
    expect(readRhozelandHandoff(params)).toEqual({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Holy Water",
      cover: "https://cdn.example/cover.jpg",
      creator: "Cozal",
      pitch: "A song about faith",
      goalCad: 25000,
      slug: "holy-water",
    });
  });

  it("ignores every other pitch URL", () => {
    expect(readRhozelandHandoff(new URLSearchParams("side=brands"))).toBeNull();
    expect(readRhozelandHandoff(new URLSearchParams("from=other&t=Nope"))).toBeNull();
  });

  it("prefers a published record and keeps URL gaps filled", () => {
    const draft = readRhozelandHandoff(new URLSearchParams("from=rhozeland&id=11111111-1111-4111-8111-111111111111&t=From%20the%20link&by=Cozal&g=10"));
    const view = mergeHandoff(draft!, {
      project: null,
      handoff: {
        id: "22222222-2222-4222-8222-222222222222",
        project_id: "11111111-1111-4111-8111-111111111111",
        title: "Holy Water",
        cover_url: "/projects/cozal/holy-water.jpg",
        creator_name: null,
        pitch: "Faith and spirituality.",
        goal_cad: 18000,
        slug: "holy-water",
        published: true,
      },
    });
    expect(view.title).toBe("Holy Water");
    expect(view.creator).toBe("Cozal");
    expect(view.goalCad).toBe(18000);
    expect(view.pitchPath).toBe("/pitch/22222222-2222-4222-8222-222222222222");
    expect(view.fromRecord).toBe(true);
  });

  it("stays on the URL payload when nothing is published", () => {
    const draft = readRhozelandHandoff(new URLSearchParams("from=rhozeland&t=Night%20Shift&p=A%20browser%20game&g=0"));
    const view = mergeHandoff(draft!, null);
    expect(view.title).toBe("Night Shift");
    expect(view.goalCad).toBeNull();
    expect(view.pitchPath).toBeNull();
    expect(view.fromRecord).toBe(false);
  });
});
