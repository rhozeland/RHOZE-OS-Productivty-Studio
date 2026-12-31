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

/** Neutral copy for a draft, or a pitch that is not taking pledges yet. */
export const BACKING_CLOSED_COPY = "Not open for backing yet. Set a goal and open backing when you're ready.";

/** Live share-kit line. Keep this wording when backing is actually open. */
export const BACKING_OPEN_COPY = "Open for backing in Canadian dollars.";

/**
 * True only when fans can pledge right now.
 * A draft stays closed even if a goal was typed in. A missing goal or a pitch
 * that is not open for backers is closed too.
 */
export function pitchBackingOpen(pitch: {
  status?: string | null;
  slug?: string | null;
  rhozeland_seller?: boolean | null;
  goal_cad?: number | null;
}): boolean {
  if (pitch.status === "draft") return false;
  return pitchTakesPayment(pitch);
}

/** Share-kit line under the title. Live open pitches keep the Canadian-dollar line. */
export function shareKitBackingLine(open: boolean): string {
  return open ? BACKING_OPEN_COPY : BACKING_CLOSED_COPY;
}

/** Copied announcement. Closed pitches must not claim they are open for backing. */
export function shareKitAnnouncement(title: string, shareUrl: string, open: boolean): string {
  if (open) return `${title} is open for backing in Canadian dollars on Rhoze. ${shareUrl}`;
  return `${title} is not open for backing yet. ${shareUrl}`;
}

/** Header line on Manage. Closed pitches get the same neutral draft copy. */
export function studioHeaderBackingLine(open: boolean): string {
  if (open) return "Private to the people who run this project. Backing on the pitch stays in Canadian dollars.";
  return `Private to the people who run this project. ${BACKING_CLOSED_COPY}`;
}

/** QR alt text. Closed pitches are for opening the page, not for backing. */
export function shareKitQrAlt(open: boolean): string {
  return open ? "QR code to scan and back this pitch" : "QR code to open this pitch";
}
