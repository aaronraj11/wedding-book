<script>
  // flourish + couple names at the bottom of each page
  import { C } from "../stores/theme.svelte.js";
  import Flourish from "./Flourish.svelte";

  let { couple = "", date = "" } = $props();
  const when = $derived(date ? new Date(date).toLocaleDateString("en-MY", { day: "numeric", month: "long", year: "numeric" }) : "");
</script>

<footer class="text-center mt-12 mb-4" aria-hidden="true">
  <Flourish />
  {#if couple}
    <div class="wb-serif mt-2" style="font-size:18px;color:{C.gold};font-style:italic">{couple}</div>
  {/if}
  {#if when}
    <div class="text-xs mt-1 uppercase tracking-widest" style="color:{C.muted}">{when}</div>
  {/if}
</footer>
