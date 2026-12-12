/**
 * Shared spring presets for RhozeOS tactile controls.
 * Snap is the quick press. Bounce is the slightly softer settle.
 * Think of them as two door-closers: one firm, one with a little give.
 */
import type { Transition } from "framer-motion";

export const SPRING_SNAP: Transition = { type: "spring", stiffness: 400, damping: 25 };

export const SPRING_BOUNCE: Transition = { type: "spring", bounce: 0.2, duration: 0.5 };
