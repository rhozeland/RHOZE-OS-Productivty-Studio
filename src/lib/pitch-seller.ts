/**
 * Only a pitch Rhozeland sells can take money.
 * Until the database column exists, Cozal Live Run is the pilot.
 */
export const COZAL_SELLER_SLUG = "cozal-live-run";

export function pitchTakesPayment(pitch: { slug?: string | null; rhozeland_seller?: boolean | null; goal_cad?: number | null }): boolean {
  // A missing goal means the owner has not opened backing yet.
  if (pitch.goal_cad != null && !(Number(pitch.goal_cad) > 0)) return false;
  if (typeof pitch.rhozeland_seller === "boolean") return pitch.rhozeland_seller;
  return pitch.slug === COZAL_SELLER_SLUG;
}

export const BACKING_OPENS_SOON = "Backing opens soon";
