/** Browser-side view of the Distribute contract. The checker itself lives next to the edge function. */
export {
  HANDOFF_AUD,
  HANDOFF_ISS,
  HANDOFF_SCHEMA_VERSION,
  maskEmail,
  normalizeSnapshot,
  signHandoff,
  validatePublish,
  verifyHandoff,
} from "../../supabase/functions/_shared/handoff-contract.ts";

export type {
  HandoffClaims,
  HandoffFile,
  HandoffLedgerEntry,
  HandoffPayment,
  HandoffRoadmapItem,
  HandoffTeamMember,
  NormalizedHandoff,
  PublishInput,
} from "../../supabase/functions/_shared/handoff-contract.ts";
