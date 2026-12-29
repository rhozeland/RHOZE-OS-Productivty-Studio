/**
 * Only a pitch Rhozeland sells can take money.
 * Until the database column exists, Cozal Live Run is the pilot.
 */
export const COZAL_SELLER_SLUG = "cozal-live-run";

export function pitchTakesPayment(pitch: { slug?: string | null; rhozeland_seller?: boolean | null }): boolean {
  if (typeof pitch.rhozeland_seller === "boolean") return pitch.rhozeland_seller;
  return pitch.slug === COZAL_SELLER_SLUG;
}

export const BACKING_OPENS_SOON = "Backing opens soon";
