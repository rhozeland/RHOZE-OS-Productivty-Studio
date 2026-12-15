import { describe, expect, it } from "vitest";
import {
  roadmapToMilestones,
  signRawBody,
  teamToMembers,
  validateHandoffBody,
  verifySignedBody,
  type HandoffBody,
} from "../../supabase/functions/_shared/rhozeland-handoff";

const now = new Date("2026-12-15T15:05:00.000Z").getTime();

function sample(): HandoffBody {
  return {
    schema_version: 1,
    handoff_id: "11111111-1111-4111-8111-111111111111",
    issued_at: "2026-12-15T15:00:00.000Z",
    expires_at: "2026-12-15T15:10:00.000Z",
    account: {
      rhozeland_user_id: "rz-user-1",
      email: "Person@Rhozeland.com",
      email_verified: true,
      display_name: "Rhozeland",
    },
    project: {
      release_id: "rel-1",
      title: "Solstalgia Mall",
      summary: "A playable mall from the Toronto creative house.",
      cover_url: "https://example.com/cover.jpg",
      goal_cad: 25000,
      team: [{ name: "Rhozeland", role: "Creative house", email: "A@Rhozeland.com", split_percent: 100 }],
      roadmap: [{ phase: "Release", title: "Drop", target_date: "2027-06-01", percent: 25 }],
    },
  };
}

describe("rhozeland handoff contract", () => {
  it("accepts a raw-body HMAC and rejects a tampered body", async () => {
    const raw = JSON.stringify(sample());
    const signature = await signRawBody("house-secret", raw);
    expect(await verifySignedBody("house-secret", raw, signature)).toBe(true);
    expect(await verifySignedBody("house-secret", raw.replace("Solstalgia", "Other"), signature)).toBe(false);
    expect(await verifySignedBody("other-secret", raw, signature)).toBe(false);
  });

  it("rejects an unverified email and an expired handoff", () => {
    const body = sample();
    expect(validateHandoffBody(body, now)).toBeNull();
    expect(validateHandoffBody({ ...body, account: { ...body.account, email_verified: false } }, now)).toBe("email_not_verified");
    expect(validateHandoffBody({ ...body, issued_at: "2026-12-15T14:00:00.000Z" }, now)).toBe("expired");
    expect(validateHandoffBody({ ...body, schema_version: 2 }, now)).toBe("validation");
  });

  it("maps roadmap and team and drops a blank name", () => {
    const body = sample();
    expect(roadmapToMilestones(body.project.roadmap)).toEqual([
      { phase: "Release", title: "Drop", target_date: "2027-06-01", amount_cad: null, percent: 25, sort_order: 0 },
    ]);
    expect(teamToMembers([...(body.project.team ?? []), { name: " ", role: "Skip" }])).toEqual([
      { email: "a@rhozeland.com", display_name: "Rhozeland", role: "Creative house", split_percent: 100 },
    ]);
  });
});
