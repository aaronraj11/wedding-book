<script>
  // gift money: find a guest in the family tree (or list), tap, type the
  // angpow amount. Gifts from people not on the list live underneath.
  import { C } from "../stores/theme.svelte.js";
  import { wd, up } from "../stores/wedding.svelte.js";
  import { uid, num, RM, cap, pushTrash } from "../lib/utils.js";
  import { membersOf } from "../lib/guests.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Field from "../components/Field.svelte";
  import Pill from "../components/Pill.svelte";
  import Stat from "../components/Stat.svelte";
  import Sheet from "../components/Sheet.svelte";
  import OptionList from "../components/OptionList.svelte";
  import Toolbar from "../components/Toolbar.svelte";
  import FamilyTree from "./guests/FamilyTree.svelte";
  import { reveal } from "../lib/motion.js";

  let { side, readonly = false } = $props();

  let extra = $state({ name: "", amount: "", method: "cash", note: "", side: "bride" });
  $effect(() => {
    if (side) extra.side = side;
  });
  let search = $state("");
  let show = $state("all"); // all | given | none | pledged
  let sideF = $state("all");
  let view = $state("tree");
  let sheet = $state(null);
  let adding = $state(false);
  let openList = $state(null); // list view: guest whose entry is open

  const pool = $derived(side ? wd.data.guests.filter((g) => g.side === side) : wd.data.guests);
  // a guest you're editing stays on screen until the filters change, so typing
  // an amount under "No gift recorded yet" doesn't make them vanish mid-entry
  let keep = $state([]);
  const patch = (id, p) => {
    if (!keep.includes(id)) keep = [...keep, id];
    up({ guests: wd.data.guests.map((g) => (g.id === id ? { ...g, ...p } : g)) });
  };

  const extras = $derived(side ? wd.data.extraGifts.filter((x) => (x.side || "bride") === side) : wd.data.extraGifts);
  const givers = $derived(pool.filter((g) => num(g.giftAmount) > 0));
  const totalGuest = $derived(givers.reduce((s, g) => s + num(g.giftAmount), 0));
  const totalExtra = $derived(extras.reduce((s, x) => s + num(x.amount), 0));
  const total = $derived(totalGuest + totalExtra);
  const count = $derived(givers.length + extras.length);

  const q = $derived(search.trim().toLowerCase());
  const matches = (g) =>
    !q || g.name.toLowerCase().includes(q) || (g.group || "").toLowerCase().includes(q) || membersOf(g).some((m) => m.name.toLowerCase().includes(q));
  const showOk = (g, k) =>
    k === "all" || (k === "given" && num(g.giftAmount) > 0) || (k === "none" && !(num(g.giftAmount) > 0)) || (k === "pledged" && num(g.pledgeAmount) > 0);
  const base = $derived(pool.filter((g) => (sideF === "all" || g.side === sideF) && matches(g)));
  const shown = $derived(base.filter((g) => showOk(g, show) || keep.includes(g.id)));
  $effect(() => {
    show, sideF, q;
    keep = [];
  });
  const SHOW = [
    ["all", "Everyone"],
    ["given", "Gift recorded"],
    ["none", "No gift recorded yet"],
    ["pledged", "Pledged at RSVP"],
  ];
  const chips = $derived(
    [
      show !== "all" && { label: SHOW.find((s) => s[0] === show)[1], clear: () => (show = "all") },
      sideF !== "all" && { label: sideF === "bride" ? "Bride's side" : "Groom's side", clear: () => (sideF = "all") },
    ].filter(Boolean)
  );
  const clearAll = () => ((show = "all"), (sideF = "all"));
  const narrowing = $derived(!!q || chips.length > 0);

  // tree labels: money instead of pax
  const giftSum = (gs) => gs.reduce((s, g) => s + num(g.giftAmount), 0);
  const summary = (gs) => {
    const n = gs.filter((g) => num(g.giftAmount) > 0).length;
    return n ? `${RM(giftSum(gs))} · ${n} of ${gs.length} gave` : `${gs.length} invite${gs.length === 1 ? "" : "s"} · no gifts yet`;
  };
  const leafRight = (g) => (num(g.giftAmount) > 0 ? RM(g.giftAmount) : num(g.pledgeAmount) > 0 ? `pledged ${RM(g.pledgeAmount)}` : "—");
  const leafDot = (g) =>
    num(g.giftAmount) > 0 ? { colorKey: "gold", label: "Gift recorded" } : { colorKey: "line", label: "No gift recorded" };

  function addExtra() {
    if (!extra.name.trim() || !num(extra.amount)) return;
    up({ extraGifts: [...wd.data.extraGifts, { id: uid(), ...$state.snapshot(extra), side: side || extra.side, amount: num(extra.amount) }] });
    extra = { name: "", amount: "", method: "cash", note: "", side: side || extra.side };
  }
  function removeExtra(id) {
    const x = wd.data.extraGifts.find((e) => e.id === id);
    up({ extraGifts: wd.data.extraGifts.filter((e) => e.id !== id), trash: pushTrash(wd.data, "extraGift", x) });
  }

  // whole ringgit for the stat cards so they fit three across on a phone
  const RM0 = (n) => "RM " + Math.round(Number(n) || 0).toLocaleString("en-MY");
  // closed side tile: money received, and how many invites have given
  const hero = (gs) => {
    const n = gs.filter((g) => num(g.giftAmount) > 0).length;
    const pledged = gs.filter((g) => num(g.pledgeAmount) > 0).length;
    return {
      value: RM0(giftSum(gs)),
      label: "received",
      sub: `${n} of ${gs.length} invite${gs.length === 1 ? "" : "s"} gave${pledged ? ` · ${pledged} pledged` : ""}`,
      pct: gs.length ? n / gs.length : 0,
    };
  };
  const methods = ["cash", "bank transfer", "e-wallet", "cheque", "other"];
</script>

{#snippet entry(g)}
  <Card style="padding:14px">
    <fieldset class="wb-fs" disabled={readonly}>
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="font-semibold flex-1 min-w-0" style="overflow-wrap:anywhere">{g.name}</span>
        {#if !side}<Pill tone={g.side === "bride" ? "gold" : "green"}>{cap(g.side)}</Pill>{/if}
        {#if g.rsvp === "yes"}<Pill tone="green">Attending</Pill>{/if}
        {#if num(g.pledgeAmount) > 0}
          <Pill tone="gold">pledged {RM(g.pledgeAmount)} ({g.pledgeMethod === "qr" ? "QR" : "cash"})</Pill>
        {/if}
      </div>
      <div class="wb-giftrow mt-3">
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Amount (RM)</span>
          <input class="wb-input" type="number" inputmode="decimal" min="0" placeholder="0.00" value={g.giftAmount} oninput={(e) => patch(g.id, { giftAmount: e.target.value })} />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Method</span>
          <select class="wb-input" value={g.giftMethod || "cash"} onchange={(e) => patch(g.id, { giftMethod: e.target.value })}>
            {#each methods as m (m)}<option>{m}</option>{/each}
          </select>
        </label>
        <label class="flex flex-col gap-1 wb-giftnote">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Note</span>
          <input class="wb-input" placeholder="For the thank-you card" value={g.giftNote || ""} oninput={(e) => patch(g.id, { giftNote: e.target.value })} />
        </label>
      </div>
    </fieldset>
  </Card>
{/snippet}

<div class="grid grid-cols-1 gap-3">
  <div class="grid grid-cols-3 gap-2 sm:gap-3">
    <Stat label={side ? `${cap(side)}'s total` : "Received"} value={RM0(total)} tone={C.gold} />
    <Stat label="Gifts" value={count} />
    <Stat label="Average" value={RM0(count ? total / count : 0)} />
  </div>

  <Toolbar bind:search placeholder="Search guests" filterCount={chips.length} onFilter={() => (sheet = "filter")} {chips} onClearAll={clearAll}>
    {#snippet actions()}
      {#if !readonly}
        <button class="wb-gact" aria-label="Add a gift from someone not on the list" onclick={() => (adding = !adding)} style="border-color:{C.gold};background:{adding ? C.goldSoft : C.gold};color:{adding ? C.gold : C.card}">
          ＋<span class="hidden sm:inline">Other gift</span>
        </button>
      {/if}
    {/snippet}
  </Toolbar>

  <div class="flex items-center gap-2 flex-wrap">
    <div class="wb-seg" role="radiogroup" aria-label="View" style="border-color:{C.line}">
      {#each [["tree", "🌳 Tree"], ["list", "📋 List"]] as [k, label] (k)}
        <button role="radio" aria-checked={view === k} onclick={() => (view = k)} style="background:{view === k ? C.green : 'transparent'};color:{view === k ? C.onGreen : C.muted}">{label}</button>
      {/each}
    </div>
    <span class="text-xs ml-auto" style="color:{C.muted}">{givers.length} of {pool.length} invites gave · {RM(totalGuest)}</span>
  </div>

  {#if !readonly && adding}
  <div transition:reveal>
    <Card>
      <div class="mb-3 wb-serif flex items-center gap-2" style="font-size:20px;font-weight:600">
        <span class="flex-1">Gift from someone not on the list</span>
        <button class="wb-gact" aria-label="Close" style="border-color:{C.line};color:{C.muted}" onclick={() => (adding = false)}>✕</button>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
        <Field label="From" className="col-span-2">
          <input class="wb-input" bind:value={extra.name} placeholder="e.g. Dad's business partner" onkeydown={(e) => e.key === "Enter" && addExtra()} />
        </Field>
        {#if !side}
          <Field label="Side">
            <select class="wb-input" bind:value={extra.side}>
              <option value="bride">Bride</option>
              <option value="groom">Groom</option>
            </select>
          </Field>
        {/if}
        <Field label="Amount (RM)">
          <input class="wb-input" type="number" inputmode="decimal" min="0" bind:value={extra.amount} />
        </Field>
        <Field label="Method">
          <select class="wb-input" bind:value={extra.method}>
            {#each methods as m (m)}<option>{m}</option>{/each}
          </select>
        </Field>
        <div><Btn kind="gold" onclick={addExtra}>Add gift</Btn></div>
      </div>
    </Card>
  </div>
  {/if}

  {#if pool.length === 0}
    <Card><span class="text-sm" style="color:{C.muted}">The guest list is empty. Add guests first, then log gifts here.</span></Card>
  {:else if shown.length === 0}
    <Card><span class="text-sm" style="color:{C.muted}">Nobody matches that search or filter.</span></Card>
  {:else if view === "tree"}
    <FamilyTree pool={shown} {side} {narrowing} resetKey={[q, show, sideF].join("|")} card={entry} {summary} {leafRight} {leafDot} {hero} />
  {:else}
    <div style="border:1px solid {C.line};border-radius:16px;background:{C.card};padding:4px 8px">
      {#each shown as g (g.id)}
        <button class="w-full flex items-center gap-3 text-left wb-leaf" aria-expanded={openList === g.id} onclick={() => (openList = openList === g.id ? null : g.id)} style="color:{C.ink};background:{openList === g.id ? C.soft : 'transparent'}">
          <span style="width:10px;height:10px;border-radius:999px;flex-shrink:0;background:{num(g.giftAmount) > 0 ? C.gold : C.line}"></span>
          <span class="flex-1 min-w-0" style="font-size:15px;overflow-wrap:anywhere">{g.name}</span>
          <span class="text-xs flex-shrink-0" style="color:{num(g.giftAmount) > 0 ? C.gold : C.muted}">{leafRight(g)}</span>
          <span class="wb-caret" class:open={openList === g.id} style="color:{C.muted}">›</span>
        </button>
        {#if openList === g.id}<div class="py-2" transition:reveal={{ duration: 240 }}>{@render entry(g)}</div>{/if}
      {/each}
    </div>
  {/if}

  {#if extras.length > 0}
    <Card>
      <div class="wb-serif flex items-center gap-2" style="font-size:18px;font-weight:600">
        <span class="flex-1">Other gifts</span>
        <span class="text-sm" style="color:{C.gold}">{RM(totalExtra)}</span>
      </div>
      <fieldset class="wb-fs" disabled={readonly}>
        <div class="grid gap-2 mt-3">
          {#each extras as x (x.id)}
            <div class="flex items-center gap-2 p-2 flex-wrap" style="background:{C.soft};border:1px solid {C.line};border-radius:10px">
              <span class="text-sm font-medium flex-1 min-w-0">{x.name}</span>
              <Pill>{x.method}</Pill>
              {#if !side}<Pill tone={(x.side || "bride") === "bride" ? "gold" : "green"}>{cap(x.side || "bride")}</Pill>{/if}
              <span class="font-semibold">{RM(x.amount)}</span>
              {#if !readonly}<button class="wb-gact" aria-label={`Remove gift from ${x.name}`} style="border-color:{C.line};color:{C.red}" onclick={() => removeExtra(x.id)}>✕</button>{/if}
            </div>
          {/each}
        </div>
      </fieldset>
    </Card>
  {/if}
</div>

<Sheet open={sheet === "filter"} title="Filter gifts" onClose={() => (sheet = null)}>
  <OptionList label="Show" value={show} onChange={(k) => (show = k)} options={SHOW.map(([key, label]) => ({ key, label, count: base.filter((g) => showOk(g, key)).length }))} />
  {#if !side}
    <OptionList
      label="Side"
      value={sideF}
      onChange={(k) => (sideF = k)}
      options={[
        { key: "all", label: "Both sides" },
        { key: "bride", label: "Bride's side", count: pool.filter((g) => g.side === "bride").length },
        { key: "groom", label: "Groom's side", count: pool.filter((g) => g.side === "groom").length },
      ]}
    />
  {/if}
  {#snippet footer()}
    <div class="flex gap-2 items-center">
      <Btn kind="ghost" onclick={clearAll} disabled={chips.length === 0}>Clear</Btn>
      <div class="flex-1"></div>
      <Btn onclick={() => (sheet = null)}>Show {shown.length}</Btn>
    </div>
  {/snippet}
</Sheet>
