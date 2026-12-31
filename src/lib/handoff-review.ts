/** After a refill, the draft is already saved. Open it or Manage it. Do not lead with publish. */
export function handoffReviewLinks(pitchId: string) {
  return {
    draft: `/pitch/${pitchId}`,
    manage: `/pitch/${pitchId}/studio`,
  };
}
