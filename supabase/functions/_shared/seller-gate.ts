/**
 * Checkout may start only when Rhozeland is the seller of this pitch.
 * If the seller column is not migrated yet, Cozal Live Run is the only pilot.
 */
type PitchSeller = { slug?: string | null; rhozeland_seller?: boolean | null };

export function pitchCanTakePayment(pitch: PitchSeller | null): boolean {
  if (!pitch) return false;
  if (typeof pitch.rhozeland_seller === "boolean") return pitch.rhozeland_seller;
  return pitch.slug === "cozal-live-run";
}

export const BACKING_CLOSED = "Backing opens soon. This pitch is not taking payments yet.";
