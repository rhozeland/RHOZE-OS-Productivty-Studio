/**
 * Emails a paid pledge receipt with the accepted agreement.
 * Skips quietly when Resend is not configured. A mail miss must not undo payment.
 */
type Admin = {
  from: (table: string) => any;
  auth: { admin: { getUserById: (id: string) => Promise<{ data: { user?: { email?: string | null } | null } }> } };
};

export async function sendPaidPledgeReceipt(db: Admin, pledgeId: string): Promise<void> {
  const key = Deno.env.get("RESEND_API_KEY")?.trim() ?? "";
  if (!key) return;
  const letter = await loadLetter({ db, pledgeId });
  if (!letter) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Rhozeland <noreply@support.rhozeland.app>",
      to: [letter.email],
      subject: `Your receipt for ${letter.title}`,
      text: letter.body,
    }),
  });
}

type LetterSource = { db: Admin; pledgeId: string };

async function loadLetter(source: LetterSource): Promise<{ email: string; title: string; body: string } | null> {
  const pledge = await loadPledge(source);
  if (!pledge) return null;
  const email = await backerEmail({ db: source.db, backerId: pledge.backer_id });
  if (!email) return null;
  const title = await pitchTitle({ db: source.db, pitchId: pledge.pitch_id });
  const terms = await agreementBody({ db: source.db, version: pledge.agreement_version });
  return { email, title, body: receiptBody({ pledge, title, terms }) };
}

async function loadPledge(source: LetterSource) {
  const { data } = await source.db.from("pledges").select("id, amount_cad, agreement_version, agreement_accepted_at, pitch_id, backer_id, reward_tier, tx_signature").eq("id", source.pledgeId).maybeSingle();
  return data?.backer_id ? data : null;
}

async function backerEmail(source: { db: Admin; backerId: string }) {
  const user = await source.db.auth.admin.getUserById(source.backerId);
  return user.data.user?.email?.trim() ?? "";
}

async function pitchTitle(source: { db: Admin; pitchId: string }) {
  const { data } = await source.db.from("pitches").select("title").eq("id", source.pitchId).maybeSingle();
  return data?.title || "a Rhozeland project";
}

async function agreementBody(source: { db: Admin; version: string }) {
  const { data } = await source.db.from("agreement_versions").select("body_md").eq("version", source.version).maybeSingle();
  return data?.body_md || "";
}

function receiptBody(letter: { pledge: { amount_cad: number; agreement_version: string; agreement_accepted_at: string; reward_tier: string | null; tx_signature: string | null }; title: string; terms: string }) {
  const rail = letter.pledge.tx_signature ? "USDC on Solana" : "Card through Square";
  const reward = letter.pledge.reward_tier ? `Reward: ${letter.pledge.reward_tier}` : "";
  return [
    `Thank you for backing ${letter.title}.`,
    "",
    "Seller: Rhozeland Manifesto Design Inc., Toronto, Ontario",
    `Amount: ${letter.pledge.amount_cad} CAD`,
    `Paid with: ${rail}`,
    reward,
    `Agreement ${letter.pledge.agreement_version}`,
    `Accepted: ${letter.pledge.agreement_accepted_at}`,
    "",
    letter.terms,
    "",
    "You can open this receipt again under Backed projects.",
    "Questions: support@rhozeland.com",
  ].filter((line) => line !== "").join("\n");
}
