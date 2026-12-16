import type { Transition } from "motion/react";

/**
 * Native-app-calibrated Motion physics shared across Gosip.
 * Short, critically-damped springs keep every interaction crisp and interruptible
 * without sluggish wobble or jarring linear cuts.
 */
export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/** Sliding tab indicators, segmented controls, active room pills. */
export const SPRING_PILL: Transition = {
  type: "spring",
  stiffness: 520,
  damping: 38,
  mass: 0.75,
};

/** Fast micro-interactions: icon swaps, buttons, send/mic morph. */
export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 560,
  damping: 34,
  mass: 0.65,
};

/** Playful pop for reaction chips, quick reactions, floating badges. */
export const SPRING_BOUNCY: Transition = {
  type: "spring",
  stiffness: 480,
  damping: 26,
  mass: 0.7,
};

/** Sidebars, right Room Info island, horizontal tab slides. */
export const SPRING_PANEL: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 36,
  mass: 0.9,
};

/** Smooth height expand/collapse for reply bars, QR card, NowPlayingBar. */
export const TRANSITION_COLLAPSE: Transition = {
  duration: 0.24,
  ease: EASE_OUT_EXPO,
};
