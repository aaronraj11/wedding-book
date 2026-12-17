// Shared open/close motion. Everything expandable slides with the same
// timing; people who ask their phone for reduced motion get none.
import { slide } from "svelte/transition";
import { cubicOut } from "svelte/easing";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export const reveal = (node, { duration = 280, delay = 0 } = {}) =>
  slide(node, { duration: reduced() ? 0 : duration, delay: reduced() ? 0 : delay, easing: cubicOut });
