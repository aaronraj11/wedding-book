<script>
  // small botanical corner ornament (leaves on a curved stem + two blooms).
  // Drawn for the top-left corner; other corners are mirrored.
  import { C } from "../stores/theme.svelte.js";

  let { corner = "tl", size = 120 } = $props();
  const flip = $derived(
    { tl: "", tr: "scaleX(-1)", bl: "scaleY(-1)", br: "scale(-1,-1)" }[corner] || ""
  );
  const pos = $derived(
    { tl: "top:0;left:0", tr: "top:0;right:0", bl: "bottom:0;left:0", br: "bottom:0;right:0" }[corner]
  );
  const leaf = (l) => `M0 0 C ${l * 0.35} ${-l * 0.34}, ${l * 0.8} ${-l * 0.22}, ${l} 0 C ${l * 0.8} ${l * 0.22}, ${l * 0.35} ${l * 0.34}, 0 0 Z`;
  const leaves = [
    { x: 30, y: 14, a: -10, l: 22 },
    { x: 52, y: 20, a: 30, l: 18 },
    { x: 20, y: 34, a: 70, l: 20 },
    { x: 72, y: 18, a: -20, l: 16 },
    { x: 14, y: 58, a: 100, l: 18 },
    { x: 92, y: 12, a: 10, l: 13 },
    { x: 10, y: 80, a: 80, l: 13 },
  ];
</script>

<svg
  class="wb-sprig"
  viewBox="0 0 120 120"
  width={size}
  height={size}
  aria-hidden="true"
  style="position:absolute;{pos};transform:{flip};pointer-events:none"
>
  <path d="M4 4 C 30 10, 70 8, 110 4" fill="none" stroke={C.gold} stroke-width="1.1" opacity="0.6" />
  <path d="M4 4 C 10 30, 8 70, 4 110" fill="none" stroke={C.gold} stroke-width="1.1" opacity="0.6" />
  {#each leaves as f (f.x + "-" + f.y)}
    <g transform="translate({f.x} {f.y}) rotate({f.a})">
      <path d={leaf(f.l)} fill={C.greenSoft} stroke={C.green} stroke-width="0.9" opacity="0.75" />
      <path d="M2 0 L{f.l - 3} 0" stroke={C.green} stroke-width="0.5" opacity="0.5" />
    </g>
  {/each}
  {#each [[40, 40, 7], [64, 32, 5]] as [cx, cy, r] (cx)}
    <g transform="translate({cx} {cy})" opacity="0.85">
      {#each [0, 72, 144, 216, 288] as a (a)}
        <ellipse cx="0" cy={-r} rx={r * 0.6} ry={r} transform="rotate({a + cx})" fill={C.goldSoft} stroke={C.gold} stroke-width="0.8" />
      {/each}
      <circle r={r * 0.38} fill={C.gold} />
    </g>
  {/each}
  {#each [[86, 30], [30, 86], [54, 50]] as [x, y] (x)}
    <circle cx={x} cy={y} r="1.6" fill={C.gold} opacity="0.55" />
  {/each}
</svg>
