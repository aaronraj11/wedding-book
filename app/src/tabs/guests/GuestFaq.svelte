<script>
  // Questions & answers for the guests' RSVP page. Only entries with both a
  // question and an answer are shown to guests.
  import { C } from "../../stores/theme.svelte.js";
  import { wd, up } from "../../stores/wedding.svelte.js";
  import { app } from "../../stores/session.svelte.js";
  import { uid } from "../../lib/utils.js";
  import Btn from "../../components/Btn.svelte";
  import Card from "../../components/Card.svelte";

  let { onClose = null } = $props();

  const faq = $derived(wd.data.faq || []);
  const setFaq = (next) => up({ faq: next });
  const patch = (id, p) => setFaq(faq.map((x) => (x.id === id ? { ...x, ...p } : x)));
  let confirmDel = $state(null);

  const COMMON = [
    "When should I reply by?",
    "Is there a dress code?",
    "Can I bring a plus one?",
    "Are children welcome?",
    "Where can I park?",
    "What about gifts?",
  ];
  const missing = $derived(COMMON.filter((q) => !faq.some((x) => x.q.trim().toLowerCase() === q.toLowerCase())));
  const shown = $derived(faq.filter((x) => x.q.trim() && x.a.trim()).length);
  const rsvpLink = $derived(`${location.origin}${location.pathname}?w=${app.wedding}&p=rsvp`);

  const add = (q = "") => setFaq([...faq, { id: "fq-" + uid(), q, a: "" }]);
  function move(i, d) {
    const j = i + d;
    if (j < 0 || j >= faq.length) return;
    const next = [...faq];
    [next[i], next[j]] = [next[j], next[i]];
    setFaq(next);
  }
  function remove(id) {
    if (confirmDel !== id) return (confirmDel = id);
    setFaq(faq.filter((x) => x.id !== id));
    confirmDel = null;
  }
</script>

<Card>
  <div class="wb-serif flex items-center gap-2" style="font-size:20px;font-weight:600">
    <span class="flex-1">Questions & answers</span>
    {#if onClose}<button class="wb-gact" aria-label="Close questions and answers" style="border-color:{C.line};color:{C.muted}" onclick={onClose}>✕</button>{/if}
  </div>
  <p class="text-xs mt-1" style="color:{C.muted}">
    Shown at the bottom of the guests' RSVP page. {shown} of {faq.length} ready (a question needs an answer before guests see it).
    <a href={rsvpLink} target="_blank" rel="noreferrer" style="color:{C.green};font-weight:600">Open the RSVP page</a>
  </p>

  <div class="grid gap-3 mt-3">
    {#each faq as f, i (f.id)}
      <div class="p-3" style="background:{C.soft};border:1px solid {C.line};border-radius:12px">
        <div class="flex items-center gap-2">
          <input class="wb-input flex-1 min-w-0" style="font-weight:600" value={f.q} oninput={(e) => patch(f.id, { q: e.target.value })} placeholder="Question" aria-label="Question {i + 1}" />
          <button class="wb-gact wb-gact-sm" aria-label="Move question {i + 1} up" disabled={i === 0} onclick={() => move(i, -1)} style="border-color:{C.line};color:{C.ink};opacity:{i === 0 ? 0.35 : 1}">↑</button>
          <button class="wb-gact wb-gact-sm" aria-label="Move question {i + 1} down" disabled={i === faq.length - 1} onclick={() => move(i, 1)} style="border-color:{C.line};color:{C.ink};opacity:{i === faq.length - 1 ? 0.35 : 1}">↓</button>
        </div>
        <textarea class="wb-input mt-2 w-full" rows="2" value={f.a} oninput={(e) => patch(f.id, { a: e.target.value })} placeholder="Answer" aria-label="Answer {i + 1}" style="resize:vertical;font-family:inherit"></textarea>
        <div class="flex items-center mt-1">
          {#if !f.a.trim() || !f.q.trim()}<span class="text-xs" style="color:{C.gold}">Hidden until it has a question and an answer</span>{/if}
          <div class="flex-1"></div>
          <button class="text-xs" onclick={() => remove(f.id)} style="background:none;border:none;cursor:pointer;color:{C.red};padding:6px 0">{confirmDel === f.id ? "Tap again to delete" : "Delete"}</button>
        </div>
      </div>
    {/each}
  </div>

  <div class="flex gap-2 mt-3 flex-wrap">
    <Btn small onclick={() => add()}>Add a question</Btn>
    {#if missing.length}
      <Btn kind="ghost" small onclick={() => setFaq([...faq, ...missing.map((q) => ({ id: "fq-" + uid(), q, a: "" }))])}>Add common questions ({missing.length})</Btn>
    {/if}
  </div>
</Card>
