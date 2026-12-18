import { getPassTrack } from "./tracks";
import {
  PASS_SIGNAL_KEYS,
  type PassAction,
  type PassBadge,
  type PassPerk,
  type PassSignals,
  type PassTrackId,
} from "./types";

export function emptySignals(): PassSignals {
  const signals = {} as PassSignals;
  for (const key of PASS_SIGNAL_KEYS) signals[key] = 0;
  return signals;
}

export interface ActionProgress {
  action: PassAction;
  current: number;
  target: number;
  earned: number;
  complete: boolean;
}

export interface BadgeProgress {
  badge: PassBadge;
  earned: boolean;
}

export interface PerkProgress {
  perk: PassPerk;
  unlocked: boolean;
  /** Short reason while the perk is still locked. Empty once it is open. */
  lockedBecause: string;
}

export interface TrackEvaluation {
  trackId: PassTrackId;
  /** False on a preview: bars stay empty so another role's rules are not filled with this account's activity. */
  live: boolean;
  earnedPoints: number;
  totalPoints: number;
  actions: ActionProgress[];
  badges: BadgeProgress[];
  perks: PerkProgress[];
}

export function maxActionPoints(action: PassAction): number {
  if (!action.tracked || action.points <= 0) return 0;
  return action.mode === "per_unit" ? action.points * action.cap : action.points;
}

export function scoreAction(action: PassAction, signals: PassSignals): ActionProgress {
  const target = action.mode === "threshold" ? action.cap : action.cap;
  if (!action.tracked || !action.signal) {
    return { action, current: 0, target, earned: 0, complete: false };
  }
  const raw = Math.max(0, signals[action.signal] ?? 0);
  const current = Math.min(raw, action.cap);
  if (action.mode === "per_unit") {
    return {
      action,
      current,
      target: action.cap,
      earned: current * action.points,
      complete: current >= action.cap,
    };
  }
  const complete = raw >= action.cap;
  return {
    action,
    current,
    target: action.cap,
    earned: complete ? action.points : 0,
    complete,
  };
}

function badgeEarned(badge: PassBadge, signals: PassSignals, earnedPoints: number): boolean {
  const signalOk = badge.signal == null || badge.atLeast == null
    ? badge.signal == null
    : (signals[badge.signal] ?? 0) >= badge.atLeast;
  const pointsOk = badge.unlockAtPoints == null || earnedPoints >= badge.unlockAtPoints;
  if (badge.signal == null && badge.unlockAtPoints == null) return false;
  return signalOk && pointsOk;
}

function perkState(
  perk: PassPerk,
  signals: PassSignals,
  earnedPoints: number,
  badges: BadgeProgress[],
): PerkProgress {
  const locked = (lockedBecause: string): PerkProgress => ({ perk, unlocked: false, lockedBecause });
  const open: PerkProgress = { perk, unlocked: true, lockedBecause: "" };
  const unlock = perk.unlock;

  switch (unlock.kind) {
    case "points":
      return earnedPoints >= unlock.points
        ? open
        : locked(`${unlock.points - earnedPoints} points to go`);
    case "signal": {
      const have = signals[unlock.signal] ?? 0;
      return have >= unlock.atLeast ? open : locked("Waiting on a verified activity");
    }
    case "badge":
      return badges.some((b) => b.badge.id === unlock.badgeId && b.earned)
        ? open
        : locked("Earn the matching badge first");
    case "points_or_signal": {
      const have = signals[unlock.signal] ?? 0;
      if (earnedPoints >= unlock.points || have >= unlock.atLeast) return open;
      return locked(`${unlock.points - earnedPoints} points to go, or an active placement`);
    }
    case "points_and": {
      const unmetSignal = unlock.requires.find((gate) => (signals[gate.signal] ?? 0) < gate.atLeast);
      if (unmetSignal?.signal === "verification") {
        return locked("Verification has to clear before this opens");
      }
      if (unmetSignal) return locked("A required step is still open");
      if (earnedPoints < unlock.points) return locked(`${unlock.points - earnedPoints} points to go`);
      return open;
    }
    default:
      return locked("Still locked");
  }
}

/**
 * Score one track.
 *
 * `live` is only true when this is the viewer's own account type. Previews
 * return the catalog with zero progress so a fan's follows are not presented
 * as brand or investor activity, and verification is not shown off-track.
 */
export function evaluateTrack(
  trackId: PassTrackId,
  signals: PassSignals,
  live: boolean,
): TrackEvaluation {
  const track = getPassTrack(trackId);
  const source = live ? signals : emptySignals();
  const actions = track.actions.map((action) => scoreAction(action, source));
  const earnedPoints = actions.reduce((sum, row) => sum + row.earned, 0);
  const totalPoints = track.actions.reduce((sum, action) => sum + maxActionPoints(action), 0);
  const badges = track.badges.map((badge) => ({
    badge,
    earned: live && badgeEarned(badge, source, earnedPoints),
  }));
  const perks = track.perks.map((perk) =>
    live ? perkState(perk, source, earnedPoints, badges) : { perk, unlocked: false, lockedBecause: "Preview" },
  );

  return { trackId, live, earnedPoints, totalPoints, actions, badges, perks };
}

/** Own-account label for the verification action. Never includes documents. */
export function verificationProgressLabel(level: number): "Not started" | "In review" | "Verified" {
  if (level >= 2) return "Verified";
  if (level === 1) return "In review";
  return "Not started";
}
