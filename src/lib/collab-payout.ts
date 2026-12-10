/**
 * Re-export so the React app and the tests use the same payout math as the edge function.
 */
export {
  assertSplitsSumTo100,
  planPayout,
  transferInstruction,
  type PayoutPlan,
  type PayoutShare,
  type SplitInput,
} from "../../supabase/functions/_shared/collab-payout.ts";

