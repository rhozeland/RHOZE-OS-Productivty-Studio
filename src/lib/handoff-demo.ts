/**
 * Sample Distribute packet for /handoff?demo=1.
 * Nothing here is saved. It lets the owner walk the publish screen before secrets are set.
 */
import type { NormalizedHandoff } from "@/lib/handoff-contract";

export const DEMO_APP_CREDITS = 600;

export const DEMO_SNAPSHOT: NormalizedHandoff = {
  schema_version: 1,
  source: "rhozeland",
  source_ref: "demo-midnight-signal",
  project: {
    title: "Midnight Signal",
    summary:
      "A six-song night record from Toronto. Side A is the walk home. Side B is the room after the room. Rhozeland already has the masters, the cover, and the people. RhozeOS is where backers can fund the press and the shows.",
    creator_name: "Amina Cole",
    cover_url: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1600&q=80",
    categories: ["Music", "Visual", "Live"],
  },
  pitch: {
    goal_cad: null,
    deadline_at: null,
    backers_get: "A numbered print, the record early, and your name in the liner notes.",
  },
  roadmap: [
    { title: "Masters locked", deliverable: "Final mixes and stems delivered", due_on: "2026-11-02", status: "completed" },
    { title: "Cover and liner notes", deliverable: "Print-ready artwork", due_on: "2026-12-01", status: "completed" },
    { title: "Press the record", deliverable: "500 jackets, plant confirmed", due_on: "2027-02-14", status: "pending" },
    { title: "Release night", deliverable: "Toronto listening show", due_on: "2027-03-20", status: "pending" },
  ],
  team: [
    { name: "Amina Cole", role: "Artist" },
    { name: "Jules Park", role: "Producer" },
    { name: "Noor Haddad", role: "Visuals" },
  ],
  files: [
    { id: "demo-masters", name: "Midnight-Signal-masters.zip", url: "https://www.rhozeland.com/files/midnight-signal-masters", kind: "audio" },
    { id: "demo-cover", name: "cover-print.tif", url: "https://www.rhozeland.com/files/midnight-signal-cover", kind: "image" },
    { id: "demo-notes", name: "liner-notes.pdf", url: "https://www.rhozeland.com/files/midnight-signal-notes", kind: "document" },
  ],
  payments: [
    { label: "deposit", status: "paid", paid_at: "2026-10-18", amount_cents: 250000, visibility: "owner", source: "square" },
  ],
  profile: {
    user_id: "demo-rhozeland-user",
    email: "amina@example.com",
    display_name: "Amina Cole",
    avatar_url: null,
    bio: "Writes after midnight. Records in small rooms. Based in Toronto.",
    headline: "Singer and producer",
    location: "Toronto",
    username: "aminacole",
    website: "https://www.rhozeland.com",
  },
  rewards: {
    balance: 1240,
    ledger: [
      { id: "demo-1", amount: 400, reason: "Finished the project deposit", occurred_at: "2026-10-18T15:00:00.000Z", balance_after: 400 },
      { id: "demo-2", amount: 240, reason: "Brought a second song in early", occurred_at: "2026-11-02T18:30:00.000Z", balance_after: 640 },
      { id: "demo-3", amount: 600, reason: "Cover approved", occurred_at: "2026-12-01T21:10:00.000Z", balance_after: 1240 },
    ],
  },
};

const HANDOFF_ERRORS: Record<string, { title: string; body: string }> = {
  token_expired: {
    title: "This link expired",
    body: "A Distribute link lasts 15 minutes. Go back to rhozeland.com and press Distribute again.",
  },
  token_reused: {
    title: "This link was already opened",
    body: "Each Distribute link works once. Press Distribute again if you still need to publish.",
  },
  email_mismatch: {
    title: "Use the matching email",
    body: "Sign in with the email you use on rhozeland.com.",
  },
  email_unverified: {
    title: "Confirm your email first",
    body: "The two sites connect by a verified email. Open the confirmation message, then come back to this link.",
  },
  handoff_not_configured: {
    title: "Distribute isn't switched on here yet",
    body: "The shared secret isn't on this server. The preview still walks the whole publish flow.",
  },
  export_unavailable: {
    title: "rhozeland.com didn't answer",
    body: "The project packet couldn't be fetched. Wait a moment and open the link again.",
  },
  validation: {
    title: "This packet didn't check out",
    body: "The project details didn't match the signed link. Press Distribute again.",
  },
  import_in_progress: {
    title: "Still bringing the project over",
    body: "Another tab is finishing the import. Refresh this page in a few seconds.",
  },
  already_linked: {
    title: "This RhozeOS account is already linked",
    body: "It's connected to a different rhozeland.com login.",
  },
  account_taken: {
    title: "That rhozeland.com account is already linked",
    body: "Another RhozeOS login already claimed it.",
  },
  fallback: {
    title: "We couldn't open this handoff",
    body: "Nothing was published. Try the link again, or open the preview.",
  },
};

function mismatchBody(maskedEmail?: string | null) {
  const who = maskedEmail || "a different verified email";
  return `This project belongs to ${who}. Sign in with the email you use on rhozeland.com.`;
}

export const handoffErrorCopy = (code: string, maskedEmail?: string | null) => {
  const copy = HANDOFF_ERRORS[code] ?? HANDOFF_ERRORS.fallback;
  if (code !== "email_mismatch") return copy;
  return { title: copy.title, body: mismatchBody(maskedEmail) };
};
