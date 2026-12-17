<script>
  // initials in a tinted circle; the tint is picked from the person's id so it stays stable
  import { C } from "../stores/theme.svelte.js";
  import { initials } from "../lib/access.js";

  let { person, size = 48 } = $props();

  const tones = $derived([
    [C.greenSoft, C.green],
    [C.goldSoft, C.gold],
    [C.redSoft, C.red],
    [C.neutral, C.ink],
  ]);
  const tone = $derived.by(() => {
    let h = 0;
    for (const ch of person.id || person.name || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return tones[h % tones.length];
  });
</script>

<span
  aria-hidden="true"
  class="wb-serif"
  style="width:{size}px;height:{size}px;flex-shrink:0;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-weight:700;font-size:{Math.round(size * 0.42)}px;background:{tone[0]};color:{tone[1]}"
>
  {initials(person.name)}
</span>
