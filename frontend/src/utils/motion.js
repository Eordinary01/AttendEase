/**
 * AttendEase Motion System
 * Centralized presets replacing ad-hoc animation declarations.
 * Fully respects WCAG 2.1 prefers-reduced-motion preferences.
 */

const REDUCED_MOTION =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const safe = (variants) =>
  REDUCED_MOTION
    ? { initial: {}, animate: {}, exit: {}, transition: { duration: 0 } }
    : variants;

// Page-level entrance: gentle fade + lift
export const pageEnter = safe({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] },
});

// Card entrance: scale from center
export const cardEnter = safe({
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: 0.2, ease: 'easeOut' },
});

// Stat value count-up / pop
export const statPop = safe({
  initial: { opacity: 0, y: 6, scale: 0.95 },
  animate: { opacity: 1, y: 0, scale: 1 },
  transition: { type: 'spring', stiffness: 300, damping: 24 },
});

// Slide in from right (drawers, side panels)
export const slideRight = safe({
  initial: { x: '100%' },
  animate: { x: 0 },
  exit: { x: '100%' },
  transition: { type: 'spring', damping: 26, stiffness: 220 },
});

// Slide in from left
export const slideLeft = safe({
  initial: { x: '-100%' },
  animate: { x: 0 },
  exit: { x: '-100%' },
  transition: { type: 'spring', damping: 26, stiffness: 220 },
});

// Slide up from bottom (bottom sheets)
export const slideUp = safe({
  initial: { y: '100%' },
  animate: { y: 0 },
  exit: { y: '100%' },
  transition: { type: 'spring', damping: 28, stiffness: 260 },
});

// Fade only (overlays, scrims)
export const fadeIn = safe({
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.15 },
});

// List item stagger
export const listItem = safe({
  initial: { opacity: 0, x: -8 },
  animate: { opacity: 1, x: 0 },
  transition: { duration: 0.2, ease: 'easeOut' },
});

// Hover lift for cards
export const hoverLift = REDUCED_MOTION
  ? {}
  : { y: -2, transition: { duration: 0.15 } };

// Press feedback
export const pressScale = REDUCED_MOTION
  ? {}
  : { scale: 0.98 };

// Stagger children helper
export const staggerContainer = (staggerMs = 50) =>
  safe({
    animate: {
      transition: {
        staggerChildren: staggerMs / 1000,
      },
    },
  });
