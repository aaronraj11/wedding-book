<script>
  import { C } from "../../stores/theme.svelte.js";
  import { num } from "../../lib/utils.js";
  import { membersOf } from "../../lib/guests.js";
  import { rsvpDotInfo } from "../../lib/stats.js";
  import { reveal } from "../../lib/motion.js";

  let { g, open = false, onToggle, card, indent = 0, leafRight = null, leafDot = null } = $props();

  const dot = $derived(leafDot ? leafDot(g) : rsvpDotInfo(g.rsvp));
  const members = $derived(membersOf(g));
</script>

<div style="margin-left:{indent}px">
  <button
    class="w-full flex items-center gap-3 text-left wb-leaf"
    onclick={onToggle}
    aria-expanded={open}
    style="color:{C.ink};background:{open ? C.soft : 'transparent'}"
  >
    <span title={dot.label} aria-label={dot.label} style="width:10px;height:10px;border-radius:999px;background:{C[dot.colorKey]};flex-shrink:0"></span>
    <span class="flex-1 min-w-0">
      <span class="block" style="font-size:15px;overflow-wrap:anywhere">{g.name}</span>
      {#if members.length > 1}
        <span class="block text-xs" style="color:{C.muted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
          {members.map((m) => m.name).join(", ")}
        </span>
      {/if}
    </span>
    <span class="text-xs flex-shrink-0" style="color:{C.muted}">
      {#if leafRight}{leafRight(g)}{:else}{g.invitedPax} pax{num(g.invitedBabies) > 0 ? ` · ${num(g.invitedBabies)} 👶` : ""}{/if}
    </span>
    <span class="wb-caret" class:open style="color:{C.muted}">›</span>
  </button>
  {#if open}
    <div class="py-2" transition:reveal={{ duration: 240 }}>{@render card(g)}</div>
  {/if}
</div>
