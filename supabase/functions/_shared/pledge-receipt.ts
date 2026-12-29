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
  const { data: pledge } = await db
    .from("pledges")
    .select("id, amount_cad, agreement_version, agreement_accepted_at, pitch_id, backer_id, reward_tier, tx_signature")
    .eq("id", pledgeId)
    .maybeSingle();
  if (!pledge?.backer_id) return null;
  const user = await db.auth.admin.getUserById(pledge.backer_id);
  const email = user.data.user?.email?.trim() ?? "";
  if (!email) return null;
  const [{ data: version }, { data: pitch }] = await Promise.all([
    db.from("agreement_versions").select("body_md").eq("version", pledge.agreement_version).maybeSingle(),
    db.from("pitches").select("title").eq("id", pledge.pitch_id).maybeSingle(),
  ]);
  const title = pitch?.title || "a Rhozeland project";
  const rail = pledge.tx_signature ? "USDC on Solana" : "Card through Square";
  const body = [
    `Thank you for backing ${title}.`,
    ``,
    `Seller: Rhozeland Manifesto Design Inc., Toronto, Ontario`,
    `Amount: ${pledge.amount_cad} CAD`,
    `Paid with: ${rail}`,
    pledge.reward_tier ? `Reward: ${pledge.reward_tier}` : "",
    `Agreement ${pledge.agreement_version}`,
    `Accepted: ${pledge.agreement_accepted_at}`,
    ``,
    version?.body_md || "",
    ``,
    `You can open this receipt again in RhozeOS under My pledges.`,
    `Questions: support@rhozeland.com`,
  ].filter((line) => line !== "").join("\n");
  return { email, title, body };
}
