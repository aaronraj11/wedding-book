<script>
  // budget tab (couple only) — port of legacy Budget
  import { C } from "../stores/theme.svelte.js";
  import { wd, up } from "../stores/wedding.svelte.js";
  import { BUDGET_CATS } from "../lib/constants.js";
  import { uid, num, RM, pushTrash } from "../lib/utils.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Field from "../components/Field.svelte";
  import Pill from "../components/Pill.svelte";
  import Stat from "../components/Stat.svelte";
  import GroupSelect from "../components/GroupSelect.svelte";
  import Sheet from "../components/Sheet.svelte";
  import OptionList from "../components/OptionList.svelte";
  import Toolbar from "../components/Toolbar.svelte";
  import SectionTile from "../components/SectionTile.svelte";
  import { reveal } from "../lib/motion.js";

  let { stats, readonly = false } = $props();

  // preset categories plus any custom ones already in use, for the picker dropdown
  const categoryOptions = $derived(
    [...new Set([...BUDGET_CATS, ...(wd.data.budget || []).map((b) => b.category).filter(Boolean)])].sort((a, b) =>
      a.localeCompare(b)
    )
  );

  const events = $derived(wd.data.events || []);
  let evFilter = $state("all");
  let bSearch = $state("");
  let adding = $state(false);
  let sheet = $state(null);
  let showEstimate = $state(false);
  const bq = $derived(bSearch.trim().toLowerCase());
  const bMatch = (b) =>
    !bq || [b.item, b.category, b.contactName, b.handledBy, b.paidBy, b.note].some((x) => (x || "").toLowerCase().includes(bq));
  const evLabel = (k) => (k === "untagged" ? "No event" : ((events.find((e) => e.id === k) || {}).name || "Event"));
  let form = $state({
    category: BUDGET_CATS[0],
    eventId: "",
    item: "",
    contactName: "",
    contactPhone: "",
    budgeted: "",
    actual: "",
    paidAmount: "",
    dueDate: "",
    deposit: "",
    handledBy: "",
    paidBy: "",
    note: "",
    status: "confirmed", // "confirmed" | "shortlisted"
  });
  $effect(() => {
    if (!form.eventId && events[0]) form.eventId = events[0].id;
  });
  let editId = $state(null); // vendor id whose details panel is open

  // who's paying: bride/groom presets, plus anyone already used on other vendors
  const PAYER_PRESETS = ["Bride", "Groom"];
  const payerOptions = $derived(
    [...new Set([...PAYER_PRESETS, ...(wd.data.budget || []).map((b) => (b.paidBy || "").trim()).filter(Boolean)])]
  );

  function add() {
    if (!form.item.trim()) return;
    up({
      budget: [
        ...wd.data.budget,
        {
          id: uid(),
          category: form.category,
          eventId: form.eventId,
          item: form.item.trim(),
          contactName: form.contactName.trim(),
          contactPhone: form.contactPhone.trim(),
          budgeted: num(form.budgeted),
          actual: num(form.actual),
          paidAmount: num(form.paidAmount),
          dueDate: form.dueDate,
          deposit: num(form.deposit),
          depositCollected: false,
          handledBy: form.handledBy.trim(),
          paidBy: form.paidBy.trim(),
          note: form.note.trim(),
          status: form.status,
        },
      ],
    });
    secOpen = { ...secOpen, [form.status === "shortlisted" ? "shortlisted" : "confirmed"]: true };
    form = { category: form.category, eventId: form.eventId, item: "", contactName: "", contactPhone: "", budgeted: "", actual: "", paidAmount: "", dueDate: "", deposit: "", handledBy: form.handledBy, paidBy: form.paidBy, note: "", status: form.status };
  }

  // Confirmed / Shortlisted are big summary tiles; tap to open. They open by
  // themselves while searching or filtering so matches are visible.
  let secOpen = $state({});
  const narrowingB = $derived(!!bSearch.trim() || evFilter !== "all");
  $effect(() => {
    narrowingB;
    secOpen = {};
  });
  const RM0 = (n) => "RM " + Math.round(Number(n) || 0).toLocaleString("en-MY");
  const secOf = (b) => (isShortlisted(b) ? "shortlisted" : "confirmed");
  // default open while searching/filtering, or when it holds the vendor
  // being edited (so clearing a search doesn't fold the edit panel away)
  const secDefault = (k) => narrowingB || (editId !== null && (wd.data.budget || []).some((b) => b.id === editId && secOf(b) === k));
  const isSecOpen = (k) => (k in secOpen ? secOpen[k] : secDefault(k));
  // Confirm / Shortlist: open the section the vendor moves into
  function moveTo(b, status) {
    secOpen = { ...secOpen, [status]: true };
    patch(b.id, { status });
  }
  const toggleSec = (k) => (secOpen = { ...secOpen, [k]: !isSecOpen(k) });

  // items with no status (created before this feature) count as confirmed
  const isShortlisted = (b) => b.status === "shortlisted";

  const patch = (id, p) => up({ budget: wd.data.budget.map((b) => (b.id === id ? { ...b, ...p } : b)) });
  function remove(id) {
    const b = wd.data.budget.find((x) => x.id === id);
    up({ budget: wd.data.budget.filter((x) => x.id !== id), trash: pushTrash(wd.data, "budget", b) });
  }

  // migration: old items used a paid checkbox instead of a paid amount
  const paidOf = (b) => num(b.paidAmount !== undefined ? b.paidAmount : b.paid ? b.actual : 0);
  const balanceOf = (b) => num(b.actual) - paidOf(b);
  const isOverdue = (b) => b.dueDate && balanceOf(b) > 0 && new Date(b.dueDate) < new Date(new Date().toDateString());
  const evName = (id) => {
    const e = events.find((x) => x.id === id);
    return e ? `${e.icon || "🎉"} ${e.name}` : null;
  };

  // the vendor being edited stays put (same filter result, same category card)
  // until "Done", so retagging or recategorising it doesn't yank the inputs away
  // mid-typing. editCat is the category it had when editing started.
  let editCat = $state(null);
  const openEdit = (b) => {
    editCat = editId === b.id ? null : b.category;
    editId = editId === b.id ? null : b.id;
  };
  const visible = $derived(
    wd.data.budget.filter(
      (b) => b.id === editId || ((evFilter === "all" || b.eventId === evFilter || (!b.eventId && evFilter === "untagged")) && bMatch(b))
    )
  );
  const filteredTotal = $derived(visible.filter((b) => !isShortlisted(b)).reduce((s, x) => s + num(x.actual), 0));
  const filteredPaid = $derived(visible.filter((b) => !isShortlisted(b)).reduce((s, x) => s + paidOf(x), 0));

  // group by category within a status bucket
  const groupByCat = (list) => {
    const map = {};
    list.forEach((b) => {
      const cat = b.id === editId && editCat !== null ? editCat : b.category;
      (map[cat] = map[cat] || []).push(b);
    });
    return Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]));
  };
  const confirmedByCat = $derived(groupByCat(visible.filter((b) => !isShortlisted(b))));
  const shortlistedByCat = $derived(groupByCat(visible.filter(isShortlisted)));
  const shortlistedTotal = $derived(visible.filter(isShortlisted).reduce((s, x) => s + num(x.actual), 0));

  // ---- estimate vs actual (how much more to spend) — confirmed items only ----
  // planned target falls back to the sum of line budgets when no overall total is set
  const plannedTarget = $derived(num(wd.data.budgetTarget) || stats.budgeted);
  const leftVsPlan = $derived(plannedTarget - stats.actual); // + = still within plan, − = over
  const estVariance = $derived(stats.budgeted - stats.actual); // + = under estimates, − = over

  // per-category: estimated (Σ budgeted) vs actual (Σ committed), confirmed items, all events
  const catEstimate = $derived.by(() => {
    const map = {};
    (wd.data.budget || []).filter((b) => !isShortlisted(b)).forEach((b) => {
      const m = (map[b.category] = map[b.category] || { budgeted: 0, actual: 0 });
      m.budgeted += num(b.budgeted);
      m.actual += num(b.actual);
    });
    return Object.entries(map)
      .map(([cat, v]) => ({ cat, budgeted: v.budgeted, actual: v.actual, diff: v.budgeted - v.actual }))
      .sort((a, b) => a.cat.localeCompare(b.cat));
  });
</script>

<div class="grid grid-cols-1 gap-4">
  <fieldset class="wb-fs" disabled={readonly}>
  <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
    <Card style="padding:16px">
      <div class="text-xs uppercase tracking-wider mb-1" style="color:{C.muted}">Planned budget</div>
      <div class="flex items-center gap-1 min-w-0">
        <span class="text-sm" style="color:{C.muted}">RM</span>
        <input
          class="wb-input"
          style="font-size:18px;font-weight:600;padding:4px 8px;width:100%;min-width:0"
          type="number"
          min="0"
          value={wd.data.budgetTarget || ""}
          oninput={(e) => up({ budgetTarget: e.target.value })}
          placeholder="set your total"
        />
      </div>
      <div class="text-xs mt-1" style="color:{C.muted}">{RM(stats.budgeted)} allocated across vendors</div>
    </Card>
    <Stat
      label="Committed (totals)"
      value={RM(stats.actual)}
      tone={stats.actual > (stats.budgetTarget || stats.budgeted) && (stats.budgetTarget || stats.budgeted) > 0 ? C.red : C.ink}
      sub={(stats.budgetTarget || stats.budgeted) > 0
        ? `${Math.round((stats.actual / (stats.budgetTarget || stats.budgeted)) * 100)}% of plan`
        : undefined}
    />
    <Stat label="Paid out" value={RM(stats.paidOut)} tone={C.green} />
    <Stat
      label="Balance to pay"
      value={RM(stats.balanceToPay)}
      tone={stats.balanceToPay > 0 ? C.gold : C.green}
      sub={stats.depositsToCollect > 0 ? `+ ${RM(stats.depositsToCollect)} deposits to collect back` : undefined}
    />
  </div>
  </fieldset>

  {#if (wd.data.budget || []).length > 0}
    <Card>
      <button class="w-full flex items-center gap-2 text-left" onclick={() => (showEstimate = !showEstimate)} aria-expanded={showEstimate} style="background:none;border:0;cursor:pointer;color:{C.ink};padding:0">
        <span class="wb-serif flex-1" style="font-size:20px;font-weight:600">📊 Estimate vs. actual</span>
        <span class="text-sm font-semibold" style="color:{leftVsPlan >= 0 ? C.green : C.red}">{leftVsPlan >= 0 ? "" : "−"}{RM(Math.abs(leftVsPlan))} {leftVsPlan >= 0 ? "left" : "over"}</span>
        <span class="wb-caret" class:open={showEstimate} style="color:{C.muted}">›</span>
      </button>
      {#if showEstimate}
      <div transition:reveal>
      <p class="text-xs mt-1 mb-3" style="color:{C.muted}">
        How your real costs compare to what you planned, so you can see roughly how much is still left to spend.
      </p>

      <!-- headline: how much of the planned budget is left -->
      <div class="p-3 mb-3" style="background:{leftVsPlan >= 0 ? C.greenSoft : C.redSoft};border:1px solid {leftVsPlan >= 0 ? C.green : C.red};border-radius:12px">
        <div class="text-xs uppercase tracking-wider" style="color:{C.muted}">
          {leftVsPlan >= 0 ? "Left of your planned budget" : "Over your planned budget"}
        </div>
        <div class="wb-serif" style="font-size:30px;font-weight:700;color:{leftVsPlan >= 0 ? C.green : C.red}">
          {RM(Math.abs(leftVsPlan))}
        </div>
        <div class="text-xs mt-1" style="color:{C.muted}">
          Planned {RM(plannedTarget)} − committed {RM(stats.actual)}{num(wd.data.budgetTarget) ? "" : " (no overall total set — using the sum of your line budgets)"}
        </div>
      </div>

      <!-- estimated (line budgets) vs actual committed -->
      <div class="grid grid-cols-3 gap-3 mb-3">
        <div>
          <div class="text-xs uppercase tracking-wider" style="color:{C.muted}">Estimated</div>
          <div class="text-lg" style="font-weight:600;color:{C.ink}">{RM(stats.budgeted)}</div>
          <div class="text-xs" style="color:{C.muted}">sum of line budgets</div>
        </div>
        <div>
          <div class="text-xs uppercase tracking-wider" style="color:{C.muted}">Actual cost</div>
          <div class="text-lg" style="font-weight:600;color:{C.ink}">{RM(stats.actual)}</div>
          <div class="text-xs" style="color:{C.muted}">committed totals</div>
        </div>
        <div>
          <div class="text-xs uppercase tracking-wider" style="color:{C.muted}">Difference</div>
          <div class="text-lg" style="font-weight:600;color:{estVariance >= 0 ? C.green : C.red}">{RM(Math.abs(estVariance))}</div>
          <div class="text-xs" style="color:{C.muted}">{estVariance >= 0 ? "under estimate" : "over estimate"}</div>
        </div>
      </div>

      <!-- per-category breakdown -->
      {#if catEstimate.length > 0}
        <div style="border-top:1px solid {C.line}">
          <div class="grid gap-1 mt-2" style="font-size:13px">
            <div class="flex items-center gap-2 text-xs uppercase tracking-wider" style="color:{C.muted}">
              <span style="flex:1;min-width:0">Category</span>
              <span style="width:min(90px,21vw);flex-shrink:0;text-align:right">Estimated</span>
              <span style="width:min(90px,21vw);flex-shrink:0;text-align:right">Actual</span>
              <span style="width:min(90px,21vw);flex-shrink:0;text-align:right">Difference</span>
            </div>
            {#each catEstimate as c (c.cat)}
              <div class="flex items-center gap-2 py-1" style="border-top:1px solid {C.line}">
                <span style="flex:1;min-width:0;overflow-wrap:anywhere;color:{C.ink}">{c.cat}</span>
                <span style="width:min(90px,21vw);flex-shrink:0;text-align:right;color:{C.muted}">{RM(c.budgeted)}</span>
                <span style="width:min(90px,21vw);flex-shrink:0;text-align:right;color:{C.ink}">{RM(c.actual)}</span>
                <span style="width:min(90px,21vw);flex-shrink:0;text-align:right;font-weight:600;color:{c.diff >= 0 ? C.green : C.red}">
                  {c.diff >= 0 ? "" : "−"}{RM(Math.abs(c.diff))}
                </span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
      </div>
      {/if}
    </Card>
  {/if}

  <Toolbar
    bind:search={bSearch}
    placeholder="Search vendors"
    filterCount={evFilter === "all" ? 0 : 1}
    onFilter={events.length > 1 ? () => (sheet = "filter") : null}
    chips={evFilter === "all" ? [] : [{ label: evLabel(evFilter), clear: () => (evFilter = "all") }]}
  >
    {#snippet actions()}
      {#if !readonly}
        <button class="wb-gact" aria-label="Add vendor" onclick={() => (adding = !adding)} style="border-color:{C.green};background:{adding ? C.greenSoft : C.green};color:{adding ? C.green : C.onGreen}">
          ＋<span class="hidden sm:inline">Add</span>
        </button>
      {/if}
    {/snippet}
  </Toolbar>
  {#if evFilter !== "all"}
    <div class="text-xs -mt-2" style="color:{C.muted}">
      {evLabel(evFilter)}: {RM(filteredPaid)} paid of {RM(filteredTotal)} · balance {RM(Math.max(0, filteredTotal - filteredPaid))}
    </div>
  {/if}

  {#if !readonly && adding}
  <div transition:reveal>
  <Card>
    <div class="mb-3 wb-serif flex items-center gap-2" style="font-size:20px;font-weight:600">
      <span class="flex-1">Add a vendor / expense</span>
      <button class="wb-gact" aria-label="Close add vendor" style="border-color:{C.line};color:{C.muted}" onclick={() => (adding = false)}>✕</button>
    </div>
    <div class="grid md:grid-cols-6 gap-3 items-end">
      <Field label="Category">
        <GroupSelect
          value={form.category}
          options={categoryOptions}
          onChange={(v) => (form.category = v)}
          placeholder="Your own category, e.g. Marquee & tent"
          allowNone={false}
        />
      </Field>
      {#if events.length > 1}
        <Field label="Event">
          <select class="wb-input" bind:value={form.eventId}>
            {#each events as e (e.id)}
              <option value={e.id}>{e.icon || "🎉"} {e.name}</option>
            {/each}
          </select>
        </Field>
      {/if}
      <Field label="Vendor / item" className="md:col-span-2">
        <input class="wb-input" bind:value={form.item} placeholder="e.g. Canopy + haldi decor + welcome board" onkeydown={(e) => e.key === "Enter" && add()} />
      </Field>
      <Field label="Budgeted (RM)">
        <input class="wb-input" type="number" min="0" bind:value={form.budgeted} />
      </Field>
      <Field label="Total (RM)">
        <input class="wb-input" type="number" min="0" bind:value={form.actual} />
      </Field>
      <Field label="Paid so far (RM)">
        <input class="wb-input" type="number" min="0" bind:value={form.paidAmount} />
      </Field>
    </div>
    <div class="grid md:grid-cols-6 gap-3 items-end mt-3">
      <Field label="Contact person">
        <input class="wb-input" bind:value={form.contactName} placeholder="e.g. Meraki / Asha" />
      </Field>
      <Field label="Contact no">
        <input class="wb-input" bind:value={form.contactPhone} placeholder="012-7080865" />
      </Field>
      <Field label="Balance to pay by">
        <input class="wb-input" type="date" bind:value={form.dueDate} />
      </Field>
      <Field label="Deposit to collect (RM)">
        <input class="wb-input" type="number" min="0" bind:value={form.deposit} />
      </Field>
      <Field label="Handled by">
        <input class="wb-input" bind:value={form.handledBy} placeholder="e.g. Kenneth" />
      </Field>
      <Field label="Paid by 💳">
        <GroupSelect
          value={form.paidBy}
          options={payerOptions}
          onChange={(v) => (form.paidBy = v)}
          placeholder="e.g. Joan's dad"
          noneLabel="— not set —"
        />
      </Field>
    </div>
    <div class="grid md:grid-cols-6 gap-3 items-end mt-3">
      <Field label="Notes (optional)" className="md:col-span-3">
        <input class="wb-input" bind:value={form.note} placeholder="e.g. 50% due after food tasting; includes delivery" onkeydown={(e) => e.key === "Enter" && add()} />
      </Field>
      <Field label="Add as" className="md:col-span-2">
        <div class="flex" style="border:1px solid {C.line};border-radius:8px;overflow:hidden">
          {#each [["confirmed", "✅ Confirmed"], ["shortlisted", "🔍 Shortlist"]] as [k, label] (k)}
            <button
              onclick={() => (form.status = k)}
              style="flex:1;padding:8px 6px;font-size:12px;font-weight:600;border:none;cursor:pointer;background:{form.status === k ? (k === 'confirmed' ? C.green : C.gold) : C.card};color:{form.status === k ? '#fff' : C.muted}"
            >
              {label}
            </button>
          {/each}
        </div>
      </Field>
      <div>
        <Btn onclick={add}>Add</Btn>
      </div>
    </div>
    <p class="text-xs mt-2" style="color:{C.muted}">
      Balance to pay is calculated automatically (Total − Paid). "Deposit to collect" is a refundable deposit the
      vendor holds — tick it off once you get the money back after the event. "Paid by" tracks whose money settles
      this vendor — bride, groom, or anyone else.
    </p>
  </Card>
  </div>
  {/if}

  {#if visible.length === 0}
    <Card>
      <span style="color:{C.muted}">{(wd.data.budget || []).length ? "Nothing matches that search or filter." : "No vendors yet. Tap ＋ to add one: venue deposit, photographer, bridal package."}</span>
    </Card>
  {/if}

  <div class="grid grid-cols-1 gap-3">
  {#if confirmedByCat.length > 0}
    {@const n = confirmedByCat.reduce((s, [, items]) => s + items.length, 0)}
    {@const late = visible.filter((b) => !isShortlisted(b) && isOverdue(b))}
    <SectionTile
      open={isSecOpen("confirmed")}
      onToggle={() => toggleSec("confirmed")}
      icon="✅"
      title="Confirmed"
      tone={C.green}
      toneSoft={C.greenSoft}
      value={RM0(filteredTotal)}
      label="committed"
      sub={`${n} vendor${n === 1 ? "" : "s"} · ${RM0(filteredPaid)} paid · ${RM0(Math.max(0, filteredTotal - filteredPaid))} to pay`}
      pct={filteredTotal ? filteredPaid / filteredTotal : 0}
      alert={late.length ? `⚠️ ${late.length} overdue · ${RM0(late.reduce((s, b) => s + balanceOf(b), 0))} past its pay-by date` : ""}
      compact={`${late.length ? `⚠️ ${late.length} overdue · ` : ""}${n} vendor${n === 1 ? "" : "s"} · ${RM0(filteredTotal)}`}
    >
      <div class="grid grid-cols-1 gap-3 pt-1">
        {#each confirmedByCat as [cat, items] (cat)}
          {@render categoryCard(cat, items)}
        {/each}
      </div>
    </SectionTile>
  {/if}

  {#if shortlistedByCat.length > 0}
    {@const n = shortlistedByCat.reduce((s, [, items]) => s + items.length, 0)}
    <SectionTile
      open={isSecOpen("shortlisted")}
      onToggle={() => toggleSec("shortlisted")}
      icon="🔍"
      title="Shortlisted"
      tone={C.gold}
      toneSoft={C.goldSoft}
      value={`${n}`}
      label={`option${n === 1 ? "" : "s"} still deciding`}
      sub={`${RM0(shortlistedTotal)} if you chose them all · not counted as committed`}
      compact={`${n} option${n === 1 ? "" : "s"}`}
    >
      <p class="text-xs px-1 pt-1 pb-2" style="color:{C.muted}">Hit ✓ Confirm on the one you pick and it moves to Confirmed.</p>
      <div class="grid grid-cols-1 gap-3">
        {#each shortlistedByCat as [cat, items] (cat)}
          {@render categoryCard(cat, items)}
        {/each}
      </div>
    </SectionTile>
  {/if}
  </div>
</div>

{#snippet categoryCard(cat, items)}
    {@const catTotal = items.reduce((s, x) => s + num(x.actual), 0)}
    {@const catPaid = items.reduce((s, x) => s + paidOf(x), 0)}
    <div style="border:1px solid {C.line};border-radius:14px;background:{C.card};padding:10px 8px 6px">
      <!-- category: name, paid of total, a thin paid bar -->
      <div class="px-2 pb-2">
        <div class="flex items-baseline gap-2">
          <span class="wb-serif flex-1 min-w-0" style="font-size:18px;font-weight:600;overflow-wrap:anywhere">{cat}</span>
          <span class="text-sm font-semibold flex-shrink-0" style="color:{C.ink}">{RM0(catTotal)}</span>
        </div>
        <div class="text-xs" style="color:{C.muted}">{RM0(catPaid)} paid · {items.length} vendor{items.length === 1 ? "" : "s"}</div>
        <span class="wb-rsvpbar" style="background:{C.line};max-width:none" aria-hidden="true">
          <span style="width:{catTotal ? Math.min(1, catPaid / catTotal) * 100 : 0}%;background:{C.green}"></span>
        </span>
      </div>
      {#each items as b (b.id)}
        {@const bal = balanceOf(b)}
        {@const settled = num(b.actual) > 0 && bal <= 0}
        {@const overdue = isOverdue(b)}
        {@const open = editId === b.id}
        {@const due = b.dueDate ? new Date(b.dueDate).toLocaleDateString("en-MY", { day: "numeric", month: "short" }) : ""}
        <!-- vendor row: tap to open -->
        <button
          class="w-full flex items-center gap-3 text-left wb-leaf"
          onclick={() => openEdit(b)}
          aria-expanded={open}
          style="color:{C.ink};background:{open ? C.soft : 'transparent'}"
        >
          <span class="flex-1 min-w-0">
            <span class="block font-semibold" style="font-size:15px;overflow-wrap:anywhere">{b.item}</span>
            <span class="block text-xs" style="color:{overdue ? C.red : settled ? C.green : C.muted}">
              {#if settled}Settled ✓{:else if bal > 0}{overdue ? "⚠️ Overdue · " : ""}{RM0(bal)} to pay{due ? ` by ${due}` : ""}{:else}No amount yet{/if}{#if (b.paidBy || "").trim()}<span style="color:{C.muted}">{` · 💳 ${b.paidBy}`}</span>{/if}
            </span>
          </span>
          <span class="text-sm font-semibold flex-shrink-0" style="color:{C.ink}">{num(b.actual) > 0 ? RM0(b.actual) : "—"}</span>
          <span class="wb-caret" class:open style="color:{C.muted}">›</span>
        </button>
        {#if open}
          <div class="wb-vcard" transition:reveal={{ duration: 240 }} style="background:{C.soft};border-color:{C.line}">
            <fieldset class="wb-fs" disabled={readonly}>
              <!-- money -->
              <div class="wb-vgrid">
                <Field label="Total (RM)">
                  <input class="wb-input" type="number" min="0" inputmode="decimal" value={b.actual} oninput={(e) => patch(b.id, { actual: e.target.value })} />
                </Field>
                <Field label="Paid (RM)">
                  <input class="wb-input" type="number" min="0" inputmode="decimal" value={b.paidAmount !== undefined ? b.paidAmount : paidOf(b)} oninput={(e) => patch(b.id, { paidAmount: e.target.value })} />
                </Field>
              </div>
              <div class="flex items-center gap-2 mt-2 flex-wrap">
                <span class="text-sm font-semibold flex-1" style="color:{bal > 0 ? (overdue ? C.red : C.gold) : C.green}">
                  {bal > 0 ? `${RM(bal)} to pay` : bal < 0 ? `Overpaid by ${RM(-bal)}` : num(b.actual) > 0 ? "Fully paid ✓" : ""}
                </span>
                {#if !settled && num(b.actual) > 0}
                  <Btn kind="ghost" small onclick={() => patch(b.id, { paidAmount: num(b.actual) })}>Mark fully paid</Btn>
                {/if}
              </div>
              <div class="wb-vgrid mt-3">
                <Field label="Pay by">
                  <input class="wb-input" type="date" value={b.dueDate || ""} onchange={(e) => patch(b.id, { dueDate: e.target.value })} />
                </Field>
                <Field label="Budgeted (RM)">
                  <input class="wb-input" type="number" min="0" inputmode="decimal" value={b.budgeted} oninput={(e) => patch(b.id, { budgeted: e.target.value })} />
                </Field>
                <Field label="Deposit (RM)">
                  <input class="wb-input" type="number" min="0" inputmode="decimal" value={b.deposit || ""} oninput={(e) => patch(b.id, { deposit: e.target.value })} />
                </Field>
                {#if num(b.deposit) > 0}
                  <button
                    class="wb-chip self-end"
                    onclick={() => patch(b.id, { depositCollected: !b.depositCollected })}
                    style="min-height:42px;justify-content:center;border-color:{b.depositCollected ? C.green : C.gold};background:{b.depositCollected ? C.greenSoft : C.goldSoft};color:{b.depositCollected ? C.green : C.gold}"
                  >
                    {b.depositCollected ? "💰 Collected back ✓" : `💰 Collect ${RM0(b.deposit)} back`}
                  </button>
                {/if}
              </div>

              <!-- who and what -->
              <div class="wb-vsec" style="border-color:{C.line}">
                <div class="wb-vgrid">
                  <Field label="Vendor / item" className="wb-vfull">
                    <input class="wb-input" value={b.item} oninput={(e) => patch(b.id, { item: e.target.value })} />
                  </Field>
                  <Field label="Contact person">
                    <input class="wb-input" value={b.contactName || ""} oninput={(e) => patch(b.id, { contactName: e.target.value })} />
                  </Field>
                  <Field label="Contact no">
                    <input class="wb-input" type="tel" value={b.contactPhone || ""} oninput={(e) => patch(b.id, { contactPhone: e.target.value })} />
                  </Field>
                  <Field label="Category" className="wb-vfull">
                    <GroupSelect deferred value={b.category || ""} options={categoryOptions} onChange={(v) => patch(b.id, { category: v })} placeholder="Your own category" allowNone={false} />
                  </Field>
                  {#if events.length > 1}
                    <Field label="Event" className="wb-vfull">
                      <select class="wb-input" value={b.eventId || ""} onchange={(e) => patch(b.id, { eventId: e.target.value })}>
                        <option value="">— untagged —</option>
                        {#each events as e (e.id)}
                          <option value={e.id}>{e.icon || "🎉"} {e.name}</option>
                        {/each}
                      </select>
                    </Field>
                  {/if}
                  <Field label="Handled by">
                    <input class="wb-input" value={b.handledBy || ""} oninput={(e) => patch(b.id, { handledBy: e.target.value })} />
                  </Field>
                  <Field label="Paid by 💳" className="wb-vfull">
                    <GroupSelect deferred value={b.paidBy || ""} options={payerOptions} onChange={(v) => patch(b.id, { paidBy: v })} placeholder="e.g. Joan's dad" noneLabel="— not set —" />
                  </Field>
                  <Field label="Notes" className="wb-vfull">
                    <input class="wb-input" value={b.note || ""} oninput={(e) => patch(b.id, { note: e.target.value })} placeholder="e.g. 50% due after food tasting" />
                  </Field>
                </div>
              </div>
            </fieldset>

            <!-- actions -->
            <div class="flex items-center gap-2 mt-3 flex-wrap">
              {#if b.contactPhone}
                <a class="wb-gact" href={`tel:${b.contactPhone.replace(/[^\d+]/g, "")}`} style="border-color:{C.line};color:{C.ink};text-decoration:none">📞 Call</a>
              {/if}
              {#if !readonly}
                {#if isShortlisted(b)}
                  <button class="wb-gact" style="border-color:{C.gold};background:{C.gold};color:{C.onGold}" onclick={() => moveTo(b, "confirmed")}>✓ Confirm</button>
                {:else}
                  <button class="wb-gact" style="border-color:{C.line};color:{C.ink}" onclick={() => moveTo(b, "shortlisted")}>🔍 Back to shortlist</button>
                {/if}
                <span class="flex-1"></span>
                <button class="wb-gact" aria-label={`Delete ${b.item}`} style="border-color:{C.line};color:{C.red}" onclick={() => remove(b.id)}>🗑</button>
              {/if}
            </div>
          </div>
        {/if}
      {/each}
    </div>
{/snippet}

<Sheet open={sheet === "filter"} title="Filter vendors" onClose={() => (sheet = null)}>
  <OptionList
    label="Event"
    value={evFilter}
    onChange={(k) => ((evFilter = k), (sheet = null))}
    options={[
      { key: "all", label: "All events" },
      ...events.map((e) => ({ key: e.id, label: `${e.icon || "🎉"} ${e.name}`, count: (wd.data.budget || []).filter((b) => b.eventId === e.id).length })),
      { key: "untagged", label: "No event set", count: (wd.data.budget || []).filter((b) => !b.eventId).length },
    ]}
  />
</Sheet>
