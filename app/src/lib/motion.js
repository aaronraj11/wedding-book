// Shared motion. Everything uses the same few curves and timings so the app
// feels of a piece; people who ask their phone for reduced motion get none.
import { slide, fly, fade, scale } from "svelte/transition";
import { cubicOut, backOut } from "svelte/easing";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const t = (ms) => (reduced() ? 0 : ms);

// open / close a section in place
export const reveal = (node, { duration = 280, delay = 0 } = {}) =>
  slide(node, { duration: t(duration), delay: t(delay), easing: cubicOut });

// content arriving: a short lift and fade
export const rise = (node, { duration = 320, delay = 0, y = 10 } = {}) =>
  fly(node, { y, opacity: 0, duration: t(duration), delay: t(delay), easing: cubicOut });

// small things appearing / leaving (chips, badges)
export const pop = (node, { duration = 200, delay = 0 } = {}) =>
  scale(node, { start: 0.8, opacity: 0, duration: t(duration), delay: t(delay), easing: backOut });

export const fadeT = (node, { duration = 180 } = {}) => fade(node, { duration: t(duration) });

// bottom sheet on phones (slides up), centred dialog on wider screens (grows in)
export const sheet = (node) =>
  typeof matchMedia === "function" && matchMedia("(min-width: 640px)").matches
    ? scale(node, { start: 0.95, opacity: 0.6, duration: t(220), easing: cubicOut })
    : fly(node, { y: 280, opacity: 1, duration: t(300), easing: cubicOut });
