<script>
  import { C } from "../stores/theme.svelte.js";
  import { docView, closeDoc } from "../stores/docview.svelte.js";
  import { fadeT } from "../lib/motion.js";

  let frame = $state(null);

  // hide the page's own print button on screen; our bar has one
  const srcdoc = $derived(docView.html.replace("</head>", "<style>@media screen { .noprint { display: none !important; } }</style></head>"));

  $effect(() => {
    if (!docView.open) return;
    const onPop = () => closeDoc(true);
    const onKey = (e) => e.key === "Escape" && closeDoc();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
    };
  });

  function print() {
    const w = frame && frame.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  }
</script>

{#if docView.open}
  <div class="wb-docview" transition:fadeT role="dialog" aria-modal="true" aria-label={docView.title} style="background:{C.ivory}">
    <div class="wb-docbar" style="background:{C.card};border-color:{C.line};color:{C.ink}">
      <button class="wb-gact" style="border-color:{C.line};color:{C.ink}" onclick={() => closeDoc()}>← Back</button>
      <span class="flex-1 min-w-0 text-sm font-semibold truncate text-center">{docView.title}</span>
      <button class="wb-gact" style="border-color:{C.gold};background:{C.gold};color:{C.onGold}" onclick={print}>🖨️ Print / PDF</button>
    </div>
    <iframe bind:this={frame} title={docView.title} srcdoc={srcdoc} class="wb-docframe"></iframe>
  </div>
{/if}
