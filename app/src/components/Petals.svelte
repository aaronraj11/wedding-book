<script>
  // faint scattered-blossom pattern over the page background, every screen
  // size. Sits behind content: the page root needs isolation:isolate and this
  // layer uses z-index:-1 (see .wb-petals in app.css).
  import { C, theme } from "../stores/theme.svelte.js";

  // one 180px tile: a few small blooms, leaves and dots at varied angles
  const blooms = [
    [24, 30, 4.2, 10],
    [118, 62, 3.4, 50],
    [66, 128, 3.8, 30],
    [160, 150, 3, 70],
  ];
  const leaves = [
    [88, 22, 30],
    [20, 98, -40],
    [140, 104, 120],
    [104, 166, -10],
  ];
  const dots = [
    [52, 66],
    [150, 20],
    [12, 160],
    [94, 96],
    [172, 88],
  ];
</script>

<svg class="wb-petals" aria-hidden="true" style="opacity:{theme.mode === 'dark' ? 0.1 : 0.16}">
  <defs>
    <pattern id="wb-petal-tile" width="180" height="180" patternUnits="userSpaceOnUse">
      {#each blooms as [x, y, r, t] (x)}
        <g transform="translate({x} {y})">
          {#each [0, 72, 144, 216, 288] as a (a)}
            <ellipse cx="0" cy={-r} rx={r * 0.6} ry={r} transform="rotate({a + t})" fill={C.goldSoft} stroke={C.gold} stroke-width="0.6" />
          {/each}
          <circle r={r * 0.35} fill={C.gold} />
        </g>
      {/each}
      {#each leaves as [x, y, a] (x)}
        <path d="M0 0 C 3 -3, 8 -2, 10 0 C 8 2, 3 3, 0 0 Z" transform="translate({x} {y}) rotate({a})" fill={C.greenSoft} stroke={C.green} stroke-width="0.6" />
      {/each}
      {#each dots as [x, y] (x)}
        <circle cx={x} cy={y} r="1.1" fill={C.gold} />
      {/each}
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#wb-petal-tile)" />
</svg>
