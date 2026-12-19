<script>
  // a crisp SVG QR code on white (scanners need the contrast, even in dark mode)
  import { qrPath } from "../lib/qr.js";
  let { text, size = 200, label = "QR code" } = $props();
  const q = $derived(qrPath(text));
</script>

<svg role="img" aria-label={label} viewBox="-3 -3 {q.n + 6} {q.n + 6}" width={size} height={size} style="display:block;background:#fff;border-radius:10px" shape-rendering="crispEdges">
  <path d={q.d} fill="#1f1d1b" />
</svg>
