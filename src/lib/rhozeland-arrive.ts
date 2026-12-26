/**
 * Sends a handoff visitor to sign-in or to the draft they can publish.
 */
import { finishHandoff, prepareHandoff } from "@/lib/rhozeland-publish";

type ArriveUser = { id: string; email?: string | null };
type Go = (path: string, options?: { replace?: boolean }) => void;

export function handoffError(err: unknown) {
  if (err instanceof Error) return err.message;
  return "The handoff did not finish.";
}

async function landGuest(token: string, live: () => boolean, navigate: Go, onError: (message: string) => void) {
  const snapshot = await prepareHandoff({ token });
  if (!live()) return;
  if (!snapshot) {
    onError("Open this project from rhozeland.com so your account can come with it.");
    return;
  }
  navigate(`/auth?redirect=${encodeURIComponent("/handoff")}`, { replace: true });
}

async function landOwner(token: string, user: ArriveUser, live: () => boolean, navigate: Go) {
  const id = await finishHandoff({ token, email: user.email, userId: user.id });
  if (!live()) return;
  navigate(`/pitch/${id}?publish=1`, { replace: true });
}

export function beginHandoffArrival(input: {
  token: string;
  user: ArriveUser | null;
  navigate: Go;
  onError: (message: string) => void;
}) {
  let live = true;
  const fail = (err: unknown) => {
    if (live) input.onError(handoffError(err));
  };
  if (input.user) void landOwner(input.token, input.user, () => live, input.navigate).catch(fail);
  else void landGuest(input.token, () => live, input.navigate, input.onError).catch(fail);
  return () => {
    live = false;
  };
}
