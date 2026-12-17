<script>
  import { C } from "../stores/theme.svelte.js";
  import Card from "./Card.svelte";

  let { label, value, sub, tone } = $props();
</script>

<Card style="padding:16px">
  <div class="text-xs uppercase tracking-wider mb-1" style="color:{C.muted}">{label}</div>
  <div class="wb-serif" style="color:{tone || C.ink};font-weight:600;font-size:clamp(15px,4.4vw,24px);line-height:1.15;overflow-wrap:normal;word-break:keep-all">{value}</div>
  {#if sub}
    <div class="text-xs mt-1" style="color:{C.muted}">{sub}</div>
  {/if}
</Card>
