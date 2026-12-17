<script>
  // botanical line-art for the empty side margins on wide screens: a main
  // vine with leaves and blooms, a finer second vine, flower clusters top and
  // bottom, scattered petals and soft colour washes. Purely decorative:
  // fixed, ignores clicks, hidden when margins are narrow (.wb-decor in app.css).
  import { C } from "../stores/theme.svelte.js";

  const H = 1000;
  const W = 200;
  const vinePath = (fx) =>
    Array.from({ length: 101 }, (_, i) => {
      const y = (i / 100) * H;
      return `${i ? "L" : "M"}${fx(y).toFixed(1)} ${y.toFixed(1)}`;
    }).join(" ");
  // main vine and a finer partner that crosses it
  const x1 = (y) => 100 + 34 * Math.sin(y / 150) + 14 * Math.sin(y / 53);
  const x2 = (y) => 100 - 30 * Math.sin(y / 170 + 1.3) + 9 * Math.sin(y / 41);
  const stem1 = vinePath(x1);
  const stem2 = vinePath(x2);

  const nodes = (fx, n, start, step, seed) =>
    Array.from({ length: n }, (_, i) => {
      const y = start + i * step;
      const dir = (i + seed) % 2 ? 1 : -1;
      return { y, cx: fx(y), dir, ang: dir * (38 + ((i * 17 + seed * 5) % 22)), len: 24 + ((i * 7 + seed) % 14), flower: (i + seed) % 5 === 2, bud: (i + seed) % 7 === 4 };
    });
  const main = nodes(x1, 22, 30, 44, 0);
  const fine = nodes(x2, 16, 60, 58, 3).map((n) => ({ ...n, len: n.len * 0.7, flower: false }));

  // drifting petals in the open space
  const petals = Array.from({ length: 14 }, (_, i) => ({
    x: 18 + ((i * 53) % 164),
    y: 70 + ((i * 137) % 860),
    r: (i * 47) % 180,
    s: 0.7 + ((i * 13) % 6) / 10,
  }));

  const leaf = (len) => `M0 0 C ${len * 0.35} ${-len * 0.32}, ${len * 0.8} ${-len * 0.22}, ${len} 0 C ${len * 0.8} ${len * 0.22}, ${len * 0.35} ${len * 0.32}, 0 0 Z`;
</script>

{#snippet bloom(x, y, r, turn)}
  <g transform="translate({x} {y})">
    {#each [0, 72, 144, 216, 288] as a (a)}
      <ellipse cx="0" cy={-r} rx={r * 0.6} ry={r} transform="rotate({a + turn})" fill={C.goldSoft} stroke={C.gold} stroke-width="0.9" />
    {/each}
    <circle r={r * 0.37} fill={C.gold} />
  </g>
{/snippet}

{#snippet cluster(x, y)}
  <g transform="translate({x} {y})" opacity="0.9">
    {#each [[-26, 8, -30, 26], [24, 10, 210, 24], [-6, 26, 100, 22], [10, -14, -70, 20]] as [lx, ly, a, l] (a)}
      <g transform="translate({lx} {ly}) rotate({a})"><path d={leaf(l)} fill={C.greenSoft} stroke={C.green} stroke-width="0.9" /></g>
    {/each}
    {@render bloom(0, 0, 11, 10)}
    {@render bloom(-20, -10, 7, 40)}
    {@render bloom(18, -6, 6, 80)}
    {@render bloom(8, 20, 5, 20)}
  </g>
{/snippet}

{#snippet vine(flip)}
  <svg viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;{flip ? 'transform:scaleX(-1)' : ''}" aria-hidden="true">
    <defs>
      <radialGradient id="wash-{flip ? 'r' : 'l'}-a"><stop offset="0" stop-color={C.goldSoft} stop-opacity="0.9" /><stop offset="1" stop-color={C.goldSoft} stop-opacity="0" /></radialGradient>
      <radialGradient id="wash-{flip ? 'r' : 'l'}-b"><stop offset="0" stop-color={C.greenSoft} stop-opacity="0.9" /><stop offset="1" stop-color={C.greenSoft} stop-opacity="0" /></radialGradient>
    </defs>
    <!-- soft colour washes behind the vines -->
    <circle cx="70" cy="260" r="120" fill="url(#wash-{flip ? 'r' : 'l'}-a)" />
    <circle cx="140" cy="640" r="130" fill="url(#wash-{flip ? 'r' : 'l'}-b)" />
    <circle cx="60" cy="900" r="90" fill="url(#wash-{flip ? 'r' : 'l'}-a)" />

    <!-- fine partner vine -->
    <path d={stem2} fill="none" stroke={C.green} stroke-width="0.8" stroke-linecap="round" opacity="0.4" />
    {#each fine as n (n.y)}
      <g transform="translate({n.cx} {n.y}) rotate({n.ang + (n.dir > 0 ? 0 : 180)})" opacity="0.55">
        <path d={leaf(n.len)} fill="none" stroke={C.green} stroke-width="0.8" />
      </g>
    {/each}

    <!-- main vine -->
    <path d={stem1} fill="none" stroke={C.gold} stroke-width="1.4" stroke-linecap="round" opacity="0.55" />
    {#each main as n (n.y)}
      <g transform="translate({n.cx} {n.y}) rotate({n.ang + (n.dir > 0 ? 0 : 180)})">
        <path d={leaf(n.len)} fill={C.greenSoft} stroke={C.green} stroke-width="1" opacity="0.7" />
        <path d="M2 0 L{n.len - 4} 0" stroke={C.green} stroke-width="0.6" opacity="0.5" />
      </g>
      {#if n.flower}
        {@const fx = n.cx - n.dir * 22}
        {@const fy = n.y + 8}
        <path d="M{n.cx} {n.y} Q {n.cx - n.dir * 10} {n.y + 2} {fx} {fy}" fill="none" stroke={C.gold} stroke-width="1" opacity="0.5" />
        <g opacity="0.85">{@render bloom(fx, fy, 7, n.y)}</g>
      {/if}
      {#if n.bud}
        <g transform="translate({n.cx + n.dir * 14} {n.y - 6})" opacity="0.75">
          <ellipse rx="3" ry="5.5" fill={C.goldSoft} stroke={C.gold} stroke-width="0.8" transform="rotate({n.dir * 25})" />
        </g>
      {/if}
    {/each}

    <!-- clusters at the top and bottom -->
    {@render cluster(x1(70) + 6, 70)}
    {@render cluster(x2(880) - 4, 880)}

    <!-- drifting petals -->
    {#each petals as p (p.x + "-" + p.y)}
      <ellipse cx={p.x} cy={p.y} rx={2.4 * p.s} ry={4.2 * p.s} transform="rotate({p.r} {p.x} {p.y})" fill={C.goldSoft} stroke={C.gold} stroke-width="0.6" opacity="0.6" />
    {/each}
  </svg>
{/snippet}

<div class="wb-decor wb-decor-l">{@render vine(false)}</div>
<div class="wb-decor wb-decor-r">{@render vine(true)}</div>
