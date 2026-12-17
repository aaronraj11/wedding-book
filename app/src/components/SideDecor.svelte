<script>
  // botanical line-art vines for the empty side margins on wide screens.
  // Purely decorative: fixed, behind content, ignores clicks, hidden when
  // the margins are too narrow (see .wb-decor in app.css).
  import { C } from "../stores/theme.svelte.js";

  const H = 1000;
  const W = 200;
  // stem: gentle S-curve down the margin
  const x = (y) => 100 + 34 * Math.sin(y / 150) + 14 * Math.sin(y / 53);
  const stem = Array.from({ length: 101 }, (_, i) => {
    const y = (i / 100) * H;
    return `${i ? "L" : "M"}${x(y).toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");

  // leaves alternate sides along the stem; every few nodes a small flower
  const nodes = Array.from({ length: 22 }, (_, i) => {
    const y = 30 + i * 44;
    const dir = i % 2 ? 1 : -1;
    const ang = dir * (38 + ((i * 17) % 20));
    return { y, cx: x(y), dir, ang, len: 26 + ((i * 7) % 14), flower: i % 5 === 2 };
  });
  const leaf = (len) => `M0 0 C ${len * 0.35} ${-len * 0.32}, ${len * 0.8} ${-len * 0.22}, ${len} 0 C ${len * 0.8} ${len * 0.22}, ${len * 0.35} ${len * 0.32}, 0 0 Z`;
</script>

{#snippet vine(flip)}
  <svg viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;{flip ? 'transform:scaleX(-1)' : ''}" aria-hidden="true">
    <path d={stem} fill="none" stroke={C.gold} stroke-width="1.4" stroke-linecap="round" opacity="0.55" />
    {#each nodes as n (n.y)}
      <g transform="translate({n.cx} {n.y}) rotate({n.ang + (n.dir > 0 ? 0 : 180)})">
        <path d={leaf(n.len)} fill={C.greenSoft} stroke={C.green} stroke-width="1" opacity="0.7" />
        <path d="M2 0 L{n.len - 4} 0" stroke={C.green} stroke-width="0.6" opacity="0.5" />
      </g>
      {#if n.flower}
        {@const fx = n.cx - n.dir * 22}
        {@const fy = n.y + 8}
        <path d="M{n.cx} {n.y} Q {n.cx - n.dir * 10} {n.y + 2} {fx} {fy}" fill="none" stroke={C.gold} stroke-width="1" opacity="0.5" />
        <g transform="translate({fx} {fy})" opacity="0.8">
          {#each [0, 72, 144, 216, 288] as a (a)}
            <ellipse cx="0" cy="-7" rx="4.2" ry="7" transform="rotate({a + n.y})" fill={C.goldSoft} stroke={C.gold} stroke-width="0.9" />
          {/each}
          <circle r="2.6" fill={C.gold} />
        </g>
      {/if}
    {/each}
  </svg>
{/snippet}

<div class="wb-decor wb-decor-l">{@render vine(false)}</div>
<div class="wb-decor wb-decor-r">{@render vine(true)}</div>
