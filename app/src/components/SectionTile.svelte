<script>
  // Big summary tile that folds into a slim header when opened.
  // Closed: icon, title, a headline number, one line of detail and a progress
  // bar, so the page reads at a glance. Open: the same tile shrinks to a header
  // (the number moves into one line) and the contents slide in underneath.
  import { C } from "../stores/theme.svelte.js";
  import { reveal } from "../lib/motion.js";

  let {
    open = false,
    onToggle,
    icon = "",
    title,
    tone, // accent colour
    toneSoft, // tile background
    value = "", // headline number when closed
    label = "", // under the number
    sub = "", // detail line when closed
    pct = null, // 0..1 progress bar, null for none
    compact = "", // one-line summary when open
    alert = "", // red warning line when closed (e.g. overdue payments)
    children,
  } = $props();
</script>

<section class="wb-tile" class:open style="border-color:{C.line};background:{C.card}">
  <button class="wb-tile-head" onclick={onToggle} aria-expanded={open} style="background:{toneSoft};color:{tone}">
    <span class="wb-tile-top">
      <span class="wb-tile-icon" aria-hidden="true">{icon}</span>
      <span class="wb-tile-title">{title}</span>
      <span class="wb-tile-compact" style="color:{C.muted}">{compact}</span>
      <span class="wb-caret" class:open style="color:{tone}">›</span>
    </span>
    <span class="wb-tile-body" aria-hidden={open}>
      <span class="wb-tile-inner">
        <span class="wb-tile-value" style="color:{C.ink}">{value}</span>
        {#if label}<span class="wb-tile-label" style="color:{C.muted}">{label}</span>{/if}
        {#if sub}<span class="wb-tile-sub" style="color:{C.muted}">{sub}</span>{/if}
        {#if alert}<span class="wb-tile-sub font-semibold" style="color:{C.red}">{alert}</span>{/if}
        {#if pct !== null}
          <span class="wb-tile-bar" style="background:{C.line}">
            <span style="width:{Math.max(0, Math.min(1, pct)) * 100}%;background:{tone}"></span>
          </span>
        {/if}
      </span>
    </span>
  </button>
  {#if open}
    <div class="wb-tile-content" transition:reveal>
      {@render children?.()}
    </div>
  {/if}
</section>
