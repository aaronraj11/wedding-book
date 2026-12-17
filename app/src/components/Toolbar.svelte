<script>
  // the one control row each list page shares: search, Filter (with count),
  // then page actions (＋ Add, ⋯), and removable chips for active filters
  import { C } from "../stores/theme.svelte.js";
  import { pop } from "../lib/motion.js";

  let {
    search = $bindable(""),
    placeholder = "Search…",
    filterCount = 0,
    onFilter = null,
    chips = [], // [{ label, clear }]
    onClearAll = null,
    actions,
  } = $props();
</script>

<div class="grid grid-cols-1 gap-2">
  <div class="flex items-center gap-2">
    <div class="relative flex-1 min-w-0">
      <span class="absolute" style="left:12px;top:50%;transform:translateY(-50%);color:{C.muted};pointer-events:none">⌕</span>
      <input class="wb-input w-full" style="padding-left:32px" type="search" {placeholder} bind:value={search} aria-label="Search" />
    </div>
    {#if onFilter}
      <button
        class="wb-gact"
        onclick={onFilter}
        aria-label={filterCount ? `Filters, ${filterCount} on` : "Filters"}
        style="border-color:{filterCount ? C.gold : C.line};background:{filterCount ? C.goldSoft : 'transparent'};color:{filterCount ? C.gold : C.ink}"
      >
        ☰<span class="hidden sm:inline">Filter</span>{#if filterCount}<span class="wb-badge" in:pop style="background:{C.gold};color:{C.card}">{filterCount}</span>{/if}
      </button>
    {/if}
    {@render actions?.()}
  </div>
  {#if chips.length}
    <div class="flex flex-wrap items-center gap-1.5">
      {#each chips as c (c.label)}
        <button class="wb-chip" transition:pop onclick={c.clear} aria-label={`Remove filter ${c.label}`} style="border-color:{C.gold};background:{C.goldSoft};color:{C.gold}">
          {c.label} <span aria-hidden="true">✕</span>
        </button>
      {/each}
      {#if onClearAll && chips.length > 1}
        <button class="text-xs underline" style="color:{C.muted};background:none;border:0;cursor:pointer" onclick={onClearAll}>Clear all</button>
      {/if}
    </div>
  {/if}
</div>
