<script>
  // bottom sheet on phones, centred dialog on wider screens; for filters and
  // occasional tools so pages don't show everything at once
  import { C } from "../stores/theme.svelte.js";
  import { fadeT, sheet } from "../lib/motion.js";

  let { open = false, title = "", onClose, children, footer } = $props();

  $effect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  });
</script>

{#if open}
  <div class="wb-sheet-wrap">
    <!-- only the backdrop fades; the sheet itself slides in solid -->
    <div class="wb-sheet-backdrop" transition:fadeT role="presentation" onclick={() => onClose?.()}></div>
    <div class="wb-sheet text-left" transition:sheet role="dialog" aria-modal="true" aria-label={title} style="background:{C.card};color:{C.ink};border-color:{C.line}">
      <div class="wb-sheet-grip" style="background:{C.line}"></div>
      <div class="flex items-center gap-2 px-5 pt-2 pb-3">
        <div class="wb-serif flex-1" style="font-size:20px;font-weight:600">{title}</div>
        <button class="wb-gact" aria-label="Close" style="border-color:{C.line};color:{C.muted}" onclick={() => onClose?.()}>✕</button>
      </div>
      <div class="wb-sheet-body px-5 pb-4">
        {@render children?.()}
      </div>
      {#if footer}
        <div class="px-5 py-3" style="border-top:1px solid {C.line}">{@render footer()}</div>
      {/if}
    </div>
  </div>
{/if}
