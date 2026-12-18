import { describe, expect, it } from "vitest";
import {
  maskEmail,
  normalizeSnapshot,
  signHandoff,
  validatePublish,
  verifyHandoff,
  type HandoffClaims,
} from "@/lib/handoff-contract";
import { DEMO_SNAPSHOT } from "@/lib/handoff-demo";

const SECRET = "test-handoff-secret";

const claims = (overrides: Partial<HandoffClaims> = {}): HandoffClaims => ({
  iss: "rhozeland.com",
  aud: "rhozeos",
  sub: "user-1",
  email: "amina@example.com",
  email_verified: true,
  handoff_id: "handoff-1",
  snapshot_hash: "abc",
  schema_version: 1,
  exp: Math.floor(Date.now() / 1000) + 60,
  jti: "handoff-1",
  ...overrides,
});

describe("Distribute token", () => {
  it("accepts a token this side signed the same way rhozeland.com does", async () => {
    const token = await signHandoff({ secret: SECRET, claims: claims() });
    const verified = await verifyHandoff({ secret: SECRET, token });
    expect(verified?.email).toBe("amina@example.com");
    expect(verified?.aud).toBe("rhozeos");
  });

  it("rejects a tampered or expired token", async () => {
    const token = await signHandoff({ secret: SECRET, claims: claims() });
    const [header, payload, signature] = token.split(".");
    expect(await verifyHandoff({ secret: SECRET, token: `${header}.${payload}.${signature}x` })).toBeNull();
    expect(await verifyHandoff({ secret: "other-secret", token })).toBeNull();
    const expired = await signHandoff({ secret: SECRET, claims: claims({ exp: Math.floor(Date.now() / 1000) - 10 }) });
    expect(await verifyHandoff({ secret: SECRET, token: expired })).toBeNull();
  });
});

describe("snapshot normalize", () => {
  it("keeps the project, profile, and points ledger", () => {
    const result = normalizeSnapshot({
      schema_version: 1,
      source: "rhozeland",
      source_ref: "rel-1",
      project: {
        title: "Midnight Signal",
        summary: "A night record.",
        creator_name: "Amina Cole",
        cover_url: "https://example.com/cover.jpg",
        categories: ["Music"],
      },
      pitch: { goal_cad: null, deadline_at: null, backers_get: "The record early" },
      roadmap: [{ title: "Press", deliverable: "500 jackets", due_on: "2027-02-14", status: "pending" }],
      team: [{ name: "Jules Park", role: "Producer" }],
      files: [{ id: "f1", name: "masters.zip", url: "masters/path", kind: "audio" }],
      profile: { display_name: "Amina Cole", location: "Toronto", username: "aminacole" },
      rewards: {
        balance: 1240,
        ledger: [{ id: "p1", amount: 600, reason: "Cover approved", occurred_at: "2026-12-01T00:00:00.000Z" }],
      },
    }, claims());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.project.title).toBe("Midnight Signal");
    expect(result.snapshot.profile.location).toBe("Toronto");
    expect(result.snapshot.rewards.balance).toBe(1240);
    expect(result.snapshot.rewards.ledger).toHaveLength(1);
    expect(result.snapshot.team[0].role).toBe("Producer");
  });

  it("still links the account when the packet has no profile block", () => {
    const result = normalizeSnapshot({
      schema_version: 1,
      source: "rhozeland",
      project: { title: "Live Run", summary: "A show.", creator_name: "Amina" },
      account: { user_id: "user-1", email: "amina@example.com", points_balance: 40 },
    }, claims());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.snapshot.profile.email).toBe("amina@example.com");
    expect(result.snapshot.rewards.balance).toBe(40);
    expect(result.snapshot.rewards.ledger[0].reason).toMatch(/synced/i);
  });

  it("refuses a packet whose email does not match the token", () => {
    const result = normalizeSnapshot({
      schema_version: 1,
      source: "rhozeland",
      project: { title: "Live Run" },
      account: { email: "other@example.com", user_id: "user-1" },
    }, claims());
    expect(result.ok).toBe(false);
  });
});

describe("publish form", () => {
  it("asks for a goal and a deadline before the project goes live", () => {
    const missing = validatePublish({
      goalCad: "",
      deadline: "",
      backersGet: "",
      tiers: [],
      tokenize: false,
      coinMint: "",
      ticker: "",
    });
    expect(missing.ok).toBe(false);

    const ready = validatePublish({
      goalCad: "10000",
      deadline: "2027-03-20",
      backersGet: DEMO_SNAPSHOT.pitch.backers_get,
      tiers: [{ name: "Liner notes", priceCad: "40", perks: "Your name in the jacket" }],
      tokenize: true,
      coinMint: "",
      ticker: "",
    });
    expect(ready.ok).toBe(true);
    if (!ready.ok) return;
    expect(ready.value.goal_cad).toBe(10000);
    expect(ready.value.tiers).toHaveLength(1);
    expect(ready.value.tokenize).toBe(true);
    expect(ready.value.coin_mint).toBe("");
  });
});

describe("maskEmail", () => {
  it("hides the middle of the address", () => {
    expect(maskEmail("amina@example.com")).toBe("a•••@example.com");
  });
});
