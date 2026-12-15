/**
 * Akash's five Support panel states.
 * Follow is always free. Back this is offered when there is no holder gate yet.
 */

export type WalletPhase = "disconnected" | "connected" | "error";

export type SupportPanelState = 1 | 2 | 3 | 4 | 5;

export function supportPanelState(input: {
  hasCoin: boolean;
  wallet: WalletPhase;
  holdsCoin: boolean;
}): SupportPanelState {
  if (input.wallet === "error") return 5;
  if (!input.hasCoin) return 2;
  if (input.wallet === "disconnected") return 1;
  if (!input.holdsCoin) return 3;
  return 4;
}

export function supportShowsBackThis(state: SupportPanelState): boolean {
  return state === 1 || state === 2;
}
