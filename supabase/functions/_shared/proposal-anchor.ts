export interface ProposalAnchorRecord {
  client_id: string;
  specialist_id: string;
  client_signature_hash: string | null;
  specialist_signature_hash: string | null;
  client_signature_tx: string | null;
  specialist_signature_tx: string | null;
}

export type ProposalAnchorState =
  | { kind: "not-a-party" }
  | { kind: "unsigned"; side: "client" | "specialist" }
  | { kind: "already-anchored"; side: "client" | "specialist"; signature: string }
  | { kind: "ready"; side: "client" | "specialist"; signatureHash: string };

const PROPOSAL_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const parseProposalId = (body: unknown): string | null => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const value = (body as Record<string, unknown>).proposal_id;
  return typeof value === "string" && PROPOSAL_ID_PATTERN.test(value) ? value : null;
};

export const resolveProposalAnchorState = (
  userId: string,
  proposal: ProposalAnchorRecord,
): ProposalAnchorState => {
  const side = userId === proposal.client_id
    ? "client"
    : userId === proposal.specialist_id
    ? "specialist"
    : null;

  if (!side) return { kind: "not-a-party" };

  const signatureHash = side === "client"
    ? proposal.client_signature_hash
    : proposal.specialist_signature_hash;
  if (!signatureHash) return { kind: "unsigned", side };

  const signature = side === "client"
    ? proposal.client_signature_tx
    : proposal.specialist_signature_tx;
  if (signature) return { kind: "already-anchored", side, signature };

  return { kind: "ready", side, signatureHash };
};
