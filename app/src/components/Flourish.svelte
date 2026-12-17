<script>
  // thin centred divider: two tapering lines, leaves and a small bloom
  import { C } from "../stores/theme.svelte.js";
</script>

<div class="flex justify-center" aria-hidden="true" style="pointer-events:none">
  <svg viewBox="0 0 320 28" style="width:min(320px,80%);height:auto">
    <path d="M8 14 C 60 14, 100 12, 134 14" fill="none" stroke={C.gold} stroke-width="1" opacity="0.6" />
    <path d="M312 14 C 260 14, 220 12, 186 14" fill="none" stroke={C.gold} stroke-width="1" opacity="0.6" />
    {#each [[-1, 134], [1, 186]] as [d, x] (x)}
      <path d="M{x} 14 C {x + d * 4} 6, {x + d * 14} 5, {x + d * 18} 9 C {x + d * 12} 12, {x + d * 6} 13, {x} 14 Z" fill={C.greenSoft} stroke={C.green} stroke-width="0.8" />
      <path d="M{x} 14 C {x + d * 4} 22, {x + d * 14} 23, {x + d * 18} 19 C {x + d * 12} 16, {x + d * 6} 15, {x} 14 Z" fill={C.greenSoft} stroke={C.green} stroke-width="0.8" />
    {/each}
    <g transform="translate(160 14)">
      {#each [0, 72, 144, 216, 288] as a (a)}
        <ellipse cx="0" cy="-6" rx="3.6" ry="6" transform="rotate({a})" fill={C.goldSoft} stroke={C.gold} stroke-width="0.8" />
      {/each}
      <circle r="2.2" fill={C.gold} />
    </g>
    <circle cx="112" cy="14" r="1.5" fill={C.gold} opacity="0.6" />
    <circle cx="208" cy="14" r="1.5" fill={C.gold} opacity="0.6" />
  </svg>
</div>
