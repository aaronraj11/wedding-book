<script>
  // 4-digit PIN entry: dots + a thumb-sized keypad. Typing on a keyboard works
  // too. Calls onComplete(pin) once 4 digits are in, then clears itself.
  import { C } from "../stores/theme.svelte.js";
  import { onMount } from "svelte";

  let { onComplete, disabled = false, label = "PIN" } = $props();

  let pin = $state("");
  const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "back"];

  function press(k) {
    if (disabled) return;
    if (k === "back") pin = pin.slice(0, -1);
    else if (k === "clear") pin = "";
    else if (pin.length < 4) {
      pin += k;
      if (pin.length === 4) {
        const done = pin;
        // let the 4th dot paint before handing off
        setTimeout(() => {
          pin = "";
          onComplete(done);
        }, 120);
      }
    }
  }

  onMount(() => {
    const onKey = (e) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else if (e.key === "Escape") press("clear");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
</script>

<div class="flex flex-col items-center gap-5" style="width:100%">
  <div class="flex gap-4" role="status" aria-label="{label}: {pin.length} of 4 digits entered">
    {#each [0, 1, 2, 3] as i (i)}
      <span
        style="width:16px;height:16px;border-radius:999px;border:2px solid {C.gold};background:{i < pin.length ? C.gold : 'transparent'};transition:background .1s"
      ></span>
    {/each}
  </div>
  <div class="grid grid-cols-3 gap-3" style="width:100%;max-width:280px">
    {#each KEYS as k (k)}
      <button
        type="button"
        onclick={() => press(k)}
        {disabled}
        aria-label={k === "back" ? "Delete last digit" : k === "clear" ? "Clear" : k}
        style="height:62px;border-radius:14px;border:1px solid {C.line};background:{k === 'back' || k === 'clear' ? C.neutral : C.card};color:{C.ink};font-size:{k === 'clear' ? 15 : 24}px;font-weight:500;cursor:{disabled ? 'wait' : 'pointer'};touch-action:manipulation;-webkit-tap-highlight-color:transparent"
      >
        {k === "back" ? "⌫" : k === "clear" ? "Clear" : k}
      </button>
    {/each}
  </div>
</div>
