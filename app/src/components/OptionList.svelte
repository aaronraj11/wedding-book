<script>
  // single-choice list for filter sheets: label, optional count, check mark
  import { C } from "../stores/theme.svelte.js";

  let { label = "", options, value, onChange } = $props(); // options: [{ key, label, count? }]
</script>

<div class="mb-4">
  {#if label}
    <div class="text-xs uppercase tracking-wider mb-2" style="color:{C.muted}">{label}</div>
  {/if}
  <div role="radiogroup" aria-label={label} class="wb-optlist" style="border-color:{C.line}">
    {#each options as o (o.key)}
      {@const on = value === o.key}
      <button role="radio" aria-checked={on} onclick={() => onChange(o.key)} style="color:{on ? C.green : C.ink};background:{on ? C.greenSoft : 'transparent'};border-color:{C.line}">
        <span class="flex-1 text-left">{o.label}</span>
        {#if o.count !== undefined}<span class="text-xs" style="color:{C.muted}">{o.count}</span>{/if}
        <span style="width:18px;text-align:right">{on ? "✓" : ""}</span>
      </button>
    {/each}
  </div>
</div>
