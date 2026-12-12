/** Soft spring for cards, headlines, and layout morphs. */
export const spring = { type: "spring", bounce: 0.2, duration: 0.5 } as const;

/** Snappy spring for pills, steppers, and the active highlight. */
export const springSnap = { type: "spring", stiffness: 400, damping: 25 } as const;
