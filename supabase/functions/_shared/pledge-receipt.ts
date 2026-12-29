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
  const letter = await loadLetter(db, pledgeId);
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

async function loadLetter(db: Admin, pledgeId: string): Promise<{ email: string; title: string; body: string } | null> {
  const pledge = await loadPledge(db, pledgeId);
  if (!pledge) return null;
  const email = await backerEmail(db, pledge.backer_id);
  if (!email) return null;
  const title = await pitchTitle(db, pledge.pitch_id);
  const terms = await agreementBody(db, pledge.agreement_version);
  return { email, title, body: receiptBody(pledge, title, terms) };
}

async function loadPledge(db: Admin, pledgeId: string) {
  const { data } = await db.from("pledges").select("id, amount_cad, agreement_version, agreement_accepted_at, pitch_id, backer_id, reward_tier, tx_signature").eq("id", pledgeId).maybeSingle();
  return data?.backer_id ? data : null;
}

async function backerEmail(db: Admin, backerId: string) {
  const user = await db.auth.admin.getUserById(backerId);
  return user.data.user?.email?.trim() ?? "";
}

async function pitchTitle(db: Admin, pitchId: string) {
  const { data } = await db.from("pitches").select("title").eq("id", pitchId).maybeSingle();
  return data?.title || "a Rhozeland project";
}

async function agreementBody(db: Admin, version: string) {
  const { data } = await db.from("agreement_versions").select("body_md").eq("version", version).maybeSingle();
  return data?.body_md || "";
}

function receiptBody(pledge: { amount_cad: number; agreement_version: string; agreement_accepted_at: string; reward_tier: string | null; tx_signature: string | null }, title: string, terms: string) {
  const rail = pledge.tx_signature ? "USDC on Solana" : "Card through Square";
  const reward = pledge.reward_tier ? `Reward: ${pledge.reward_tier}` : "";
  return [
    `Thank you for backing ${title}.`,
    "",
    "Seller: Rhozeland Manifesto Design Inc., Toronto, Ontario",
    `Amount: ${pledge.amount_cad} CAD`,
    `Paid with: ${rail}`,
    reward,
    `Agreement ${pledge.agreement_version}`,
    `Accepted: ${pledge.agreement_accepted_at}`,
    "",
    terms,
    "",
    "You can open this receipt again under Backed projects.",
    "Questions: support@rhozeland.com",
  ].filter((line) => line !== "").join("\n");
}
