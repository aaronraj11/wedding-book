<script>
  // the check-in code on screen: round dots and soft-cornered eyes, on white
  // (scanners need the contrast, even in dark mode)
  import { qrShapes, QR_INK, QR_EYE, DOT_R } from "../lib/qr.js";
  let { text, size = 200, label = "QR code" } = $props();
  const q = $derived(qrShapes(text));
  const rect = (x, y, w, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${w - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
</script>

<svg role="img" aria-label={label} viewBox="-3 -3 {q.n + 6} {q.n + 6}" width={size} height={size} style="display:block;background:#fff;border-radius:12px">
  {#each q.dots as [r, c] (r * 1000 + c)}
    <rect x={c} y={r} width="1.02" height="1.02" rx={DOT_R} fill={QR_INK} />
  {/each}
  {#each q.eyes as [r, c] (r * 1000 + c)}
    <path d="{rect(c, r, 7, 2.2)}{rect(c + 1, r + 1, 5, 1.5)}" fill={QR_EYE} fill-rule="evenodd" />
    <path d={rect(c + 2, r + 2, 3, 1)} fill={QR_EYE} />
  {/each}
</svg>
