<script>
  // 📋 run sheet: the minute-by-minute programme for each event, in blocks.
  // Tap an item to open it; edit in place. On the event's own day the item on
  // now is highlighted. Import from a spreadsheet run sheet (.xlsx / .csv).
  import { C } from "../stores/theme.svelte.js";
  import { reveal } from "../lib/motion.js";
  import { wd, up } from "../stores/wedding.svelte.js";
  import { uid } from "../lib/utils.js";
  import { mainEvent, eventDate } from "../lib/events.js";
  import {
    newItem,
    newBlock,
    sheetFor,
    toMin,
    fromMin,
    fmtTime,
    fmtDur,
    outOfOrder,
    nowNext,
    todayISO,
    parseWorkbook,
    matchEvent,
    iconFor,
  } from "../lib/runsheet.js";
  import { buildRunsheetHtml } from "../lib/exports.js";
  import { openDoc } from "../stores/docview.svelte.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Field from "../components/Field.svelte";
  import Pill from "../components/Pill.svelte";
  import Sheet from "../components/Sheet.svelte";

  let { readonly = false } = $props();

  const events = $derived(wd.data.events || []);
  const sheets = $derived(wd.data.runsheet || []);
  // start on the event happening today, else the main event
  let evId = $state(null);
  const curId = $derived(
    events.some((e) => e.id === evId) ? evId : (events.find((e) => eventDate(wd.data, e) === todayISO()) || mainEvent(wd.data) || events[0] || {}).id
  );
  const event = $derived(events.find((e) => e.id === curId) || null);
  const sheet = $derived(sheetFor(wd.data, curId));
  const blocks = $derived((sheet && sheet.blocks) || []);
  const itemCount = $derived(blocks.reduce((s, b) => s + b.items.length, 0));
  const countFor = (id) => ((sheetFor(wd.data, id) || {}).blocks || []).reduce((s, b) => s + b.items.length, 0);

  // people on the Team tab, suggested in the PIC box
  const teamNames = $derived([...new Set((wd.data.team || []).flatMap((c) => c.roles.map((r) => (r.person || "").trim())).filter(Boolean))].sort());

  // ---- clock: what's on now (only on the event's own day) ----
  const minsNow = () => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  };
  let nowMin = $state(minsNow());
  $effect(() => {
    const t = setInterval(() => (nowMin = minsNow()), 30000);
    return () => clearInterval(t);
  });
  const evDate = $derived(eventDate(wd.data, event));
  const isToday = $derived(!!event && evDate === todayISO());
  const live = $derived(isToday ? nowNext(sheet, nowMin) : { now: null, next: null });

  // ---- edits ----
  function setBlocks(fn) {
    if (sheet) up({ runsheet: sheets.map((s) => (s.id === sheet.id ? { ...s, blocks: fn(s.blocks) } : s)) });
    else up({ runsheet: [...sheets, { id: "rs-" + uid(), eventId: curId, blocks: fn([]) }] });
  }
  const patchBlock = (bid, p) => setBlocks((bs) => bs.map((b) => (b.id === bid ? { ...b, ...p } : b)));
  const patchItem = (bid, iid, p) =>
    setBlocks((bs) => bs.map((b) => (b.id === bid ? { ...b, items: b.items.map((i) => (i.id === iid ? { ...i, ...p } : i)) } : b)));

  let openId = $state(null);
  let confirmDel = $state(null); // item or block id waiting for a second tap
  const toggle = (id) => {
    openId = openId === id ? null : id;
    confirmDel = null;
  };

  function addItem(b) {
    // start where the last timed item ends
    const timed = b.items.filter((i) => toMin(i.time) !== null);
    const last = timed[timed.length - 1];
    const time = last ? fromMin(toMin(last.time) + (Number(last.dur) || 0)) : "";
    const it = newItem({ time });
    patchBlock(b.id, { items: [...b.items, it] });
    openId = it.id;
  }
  function moveItem(b, iid, dir) {
    const i = b.items.findIndex((x) => x.id === iid);
    const j = i + dir;
    if (j < 0 || j >= b.items.length) return;
    const items = [...b.items];
    [items[i], items[j]] = [items[j], items[i]];
    patchBlock(b.id, { items });
  }
  function removeItem(b, iid) {
    if (confirmDel !== iid) return (confirmDel = iid);
    patchBlock(b.id, { items: b.items.filter((x) => x.id !== iid) });
    confirmDel = null;
    openId = null;
  }

  let newBlockName = $state("");
  let addingBlock = $state(false);
  function addBlock() {
    const b = newBlock(newBlockName.trim() || "Programme");
    setBlocks((bs) => [...bs, b]);
    newBlockName = "";
    addingBlock = false;
  }
  function moveBlock(bid, dir) {
    setBlocks((bs) => {
      const i = bs.findIndex((x) => x.id === bid);
      const j = i + dir;
      if (j < 0 || j >= bs.length) return bs;
      const next = [...bs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }
  function removeBlock(bid) {
    if (confirmDel !== bid) return (confirmDel = bid);
    setBlocks((bs) => bs.filter((x) => x.id !== bid));
    confirmDel = null;
  }

  // "4:00 – 6:15 PM" for a block header
  function span(b) {
    const timed = b.items.filter((i) => toMin(i.time) !== null);
    if (!timed.length) return "";
    const first = timed[0];
    const last = timed[timed.length - 1];
    const end = Number(last.dur) ? fromMin(toMin(last.time) + Number(last.dur)) : last.time;
    return end === first.time ? fmtTime(first.time) : `${fmtTime(first.time)} – ${fmtTime(end)}`;
  }

  const printSheet = () => openDoc(`Run sheet · ${event ? event.name : ""}`, buildRunsheetHtml($state.snapshot(wd.data), { ...$state.snapshot(event), date: evDate }, $state.snapshot(sheet)));

  // ---- import from a spreadsheet ----
  let importOpen = $state(false);
  let importing = $state(false);
  let importErr = $state("");
  let parsed = $state([]); // [{ tab, label, blocks, date, count, fixes, warnings, target }]
  async function readFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    importErr = "";
    importing = true;
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const main = mainEvent(wd.data);
      parsed = parseWorkbook(XLSX, wb).map((t) => ({ ...t, target: matchEvent(events, t.label, main && main.id) }));
      if (!parsed.length) importErr = "No run sheet found in that file. It needs a header row with at least Time and Programme columns.";
    } catch (err) {
      importErr = "Couldn't read that file. Please choose an .xlsx, .xls or .csv file.";
      parsed = [];
    }
    importing = false;
  }
  const chosen = $derived(parsed.filter((t) => t.target !== "skip"));
  function doImport() {
    let evs = [...events];
    const byEvent = new Map();
    for (const t of chosen) {
      let id = t.target;
      if (id === "new") {
        const ev = { id: "ev-" + uid(), name: t.label, icon: iconFor(t.label), date: t.date || "" };
        evs = [...evs, ev];
        id = ev.id;
      } else if (t.date) {
        evs = evs.map((e) => (e.id === id && !e.date ? { ...e, date: t.date } : e));
      }
      byEvent.set(id, [...(byEvent.get(id) || []), ...$state.snapshot(t.blocks)]);
    }
    let rs = sheets.filter((s) => !byEvent.has(s.eventId));
    for (const [eventId, bl] of byEvent) {
      const old = sheets.find((s) => s.eventId === eventId);
      rs.push({ id: old ? old.id : "rs-" + uid(), eventId, blocks: bl });
    }
    up({ events: evs, runsheet: rs });
    evId = [...byEvent.keys()][0] || evId;
    closeImport();
  }
  function closeImport() {
    importOpen = false;
    parsed = [];
    importErr = "";
  }
  const evName = (id) => {
    const e = events.find((x) => x.id === id);
    return e ? `${e.icon || ""} ${e.name}`.trim() : "";
  };
</script>

<div class="grid grid-cols-1 gap-3">
  <!-- which event -->
  {#if events.length > 1}
    <div class="flex gap-2 wb-noscrollbar" style="overflow-x:auto;-webkit-overflow-scrolling:touch" role="tablist" aria-label="Event">
      {#each events as e (e.id)}
        {@const on = e.id === curId}
        <button
          role="tab"
          aria-selected={on}
          class="wb-chip"
          onclick={() => {
            evId = e.id;
            openId = null;
          }}
          style="flex-shrink:0;padding:5px 12px;min-height:34px;border-radius:999px;font-size:12.5px;font-weight:600;cursor:pointer;border:1px solid {on ? C.gold : C.line};background:{on ? C.goldSoft : C.card};color:{on ? C.ink : C.muted}"
        >
          {e.icon || "🎉"} {e.name}{countFor(e.id) ? ` · ${countFor(e.id)}` : ""}
        </button>
      {/each}
    </div>
  {/if}

  <div class="flex items-center gap-2 flex-wrap">
    <div class="flex-1 min-w-0">
      {#if events.length <= 1}<div class="font-semibold text-sm truncate">{event ? `${event.icon || ""} ${event.name}` : "Run sheet"}</div>{/if}
      <div class="text-xs" style="color:{C.muted}">
        {evDate ? new Date(evDate + "T00:00").toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "No date set"}
        · {itemCount} {itemCount === 1 ? "item" : "items"}
      </div>
    </div>
    {#if itemCount}
      <button class="wb-gact wb-gact-sm" aria-label="Print or save as PDF" onclick={printSheet} style="border-color:{C.line};color:{C.ink}">🖨️<span class="hidden sm:inline">Print</span></button>
    {/if}
    {#if !readonly}
      <button class="wb-gact wb-gact-sm" aria-label="Import from spreadsheet" onclick={() => (importOpen = true)} style="border-color:{C.line};color:{C.ink}">📥<span class="hidden sm:inline">Import</span></button>
    {/if}
  </div>

  {#if isToday && (live.now || live.next)}
    <div class="wb-rsnow" style="background:{C.greenSoft};border-color:{C.green}">
      {#if live.now}
        <div><span class="wb-rslabel" style="color:{C.green}">Now</span> <b>{live.now.title || "Untitled"}</b>{live.now.pic ? ` · 👤 ${live.now.pic}` : ""}</div>
      {/if}
      {#if live.next}
        <div class="text-sm" style="color:{C.muted}"><span class="wb-rslabel">Next</span> {fmtTime(live.next.time)} · {live.next.title || "Untitled"}</div>
      {/if}
    </div>
  {/if}

  {#if !blocks.length}
    <Card>
      <div class="text-sm" style="color:{C.muted}">
        No run sheet for {event ? event.name : "this event"} yet.
        {#if !readonly}Add a block (like "Morning preparation" or "Ceremony") and its items, or import your existing run sheet from Excel or Google Sheets.{/if}
      </div>
      {#if !readonly}
        <div class="flex gap-2 flex-wrap mt-3">
          <Btn onclick={() => (addingBlock = true)}>＋ Add a block</Btn>
          <Btn kind="ghost" onclick={() => (importOpen = true)}>📥 Import from spreadsheet</Btn>
        </div>
      {/if}
    </Card>
  {/if}

  {#each blocks as b, bi (b.id)}
    {@const bad = outOfOrder(b)}
    <Card style="padding:10px 10px 4px">
      {#if readonly}
        <div class="wb-serif wb-rsblock">{b.name || "Programme"}</div>
      {:else}
        <input
          class="wb-serif wb-rsblock w-full"
          value={b.name}
          oninput={(e) => patchBlock(b.id, { name: e.target.value })}
          placeholder="Block name"
          aria-label="Block name"
          style="border:0;border-bottom:1px dashed {C.line};background:transparent;color:{C.ink};outline:none;padding:1px 0"
        />
      {/if}
      <div class="flex items-center gap-1.5 mt-1 mb-1">
        <div class="text-xs flex-1 min-w-0" style="color:{C.muted}">{b.items.length} {b.items.length === 1 ? "item" : "items"}{span(b) ? ` · ${span(b)}` : ""}</div>
        {#if !readonly}
          <button class="wb-gact wb-gact-sm" aria-label="Move block up" disabled={bi === 0} onclick={() => moveBlock(b.id, -1)} style="border-color:{C.line};color:{C.muted};opacity:{bi === 0 ? 0.4 : 1}">↑</button>
          <button class="wb-gact wb-gact-sm" aria-label="Move block down" disabled={bi === blocks.length - 1} onclick={() => moveBlock(b.id, 1)} style="border-color:{C.line};color:{C.muted};opacity:{bi === blocks.length - 1 ? 0.4 : 1}">↓</button>
          <button class="wb-gact wb-gact-sm" aria-label="Delete block {b.name}" onclick={() => removeBlock(b.id)} style="border-color:{confirmDel === b.id ? C.red : C.line};color:{C.red}">
            🗑{#if confirmDel === b.id}<span>Delete {b.items.length} items?</span>{/if}
          </button>
        {/if}
      </div>

      <div class="wb-rslist" style="--rs-line:{C.line}">
        {#each b.items as it, ii (it.id)}
          {@const open = openId === it.id}
          {@const isNow = live.now && live.now.id === it.id}
          <div class="wb-rsrow" style="background:{isNow ? C.greenSoft : open ? C.soft : 'transparent'};border-color:{isNow ? C.green : 'transparent'}">
            {#if !readonly}
              <button
                class="wb-rscheck"
                aria-label="{it.done ? 'Mark not done' : 'Mark done'}: {it.title || 'item'}"
                aria-pressed={!!it.done}
                onclick={() => patchItem(b.id, it.id, { done: !it.done })}
                style="border-color:{it.done ? C.green : C.line};background:{it.done ? C.green : C.card};color:{it.done ? C.onGreen : 'transparent'}"
              >✓</button>
            {/if}
            <button class="wb-leaf wb-rsmain" aria-expanded={open} onclick={() => toggle(it.id)} style="color:{C.ink}">
              <span class="wb-rstime">
                <b style="color:{bad.has(it.id) ? C.red : C.gold}">{fmtTime(it.time) || "·"}</b>
                {#if fmtDur(it.dur)}<small style="color:{C.muted}">{fmtDur(it.dur)}</small>{/if}
              </span>
              <span class="flex-1 min-w-0">
                <span class="wb-rstitle" style="text-decoration:{it.done ? 'line-through' : 'none'};color:{it.done ? C.muted : C.ink}">{it.title || "Untitled"}</span>
                {#if it.location || it.pic || isNow || bad.has(it.id) || (readonly && it.done)}
                  <span class="wb-rssub" style="color:{C.muted}">
                    {#if isNow}<b style="color:{C.green}">● Now </b>{/if}
                    {#if bad.has(it.id)}<b style="color:{C.red}">⚠ Earlier than the item above </b>{/if}
                    {#if readonly && it.done}<b style="color:{C.green}">✓ Done </b>{/if}
                    {[it.location && `📍 ${it.location}`, it.pic && `👤 ${it.pic}`].filter(Boolean).join(" · ")}
                  </span>
                {/if}
              </span>
              {#if it.notes}<span class="wb-rsnote" aria-label="Has remarks">📝</span>{/if}
              <span class="wb-caret" class:open style="color:{C.muted}">›</span>
            </button>
          </div>
          {#if open}
            <div class="wb-vcard" transition:reveal={{ duration: 220 }} style="background:{C.soft};border-color:{C.line}">
              {#if readonly}
                {#if it.notes}<div class="text-sm" style="white-space:pre-wrap;overflow-wrap:anywhere">{it.notes}</div>{:else}<div class="text-sm" style="color:{C.muted}">No remarks.</div>{/if}
              {:else}
                <div class="wb-vgrid">
                  <Field label="Time">
                    <input class="wb-input" type="time" value={it.time} onchange={(e) => patchItem(b.id, it.id, { time: e.target.value })} />
                  </Field>
                  <Field label="Minutes">
                    <input class="wb-input" type="number" min="0" inputmode="numeric" value={it.dur} oninput={(e) => patchItem(b.id, it.id, { dur: e.target.value === "" ? "" : Math.max(0, Math.round(+e.target.value)) })} />
                  </Field>
                  <Field label="Location">
                    <input class="wb-input" value={it.location} oninput={(e) => patchItem(b.id, it.id, { location: e.target.value })} placeholder="e.g. Main hall" />
                  </Field>
                  <Field label="Person in charge">
                    <input class="wb-input" list="rs-people" value={it.pic} oninput={(e) => patchItem(b.id, it.id, { pic: e.target.value })} placeholder="e.g. Suzanna" />
                  </Field>
                </div>
                <Field label="Programme" className="mt-3">
                  <textarea class="wb-input" rows="2" value={it.title} oninput={(e) => patchItem(b.id, it.id, { title: e.target.value })} placeholder="What happens"></textarea>
                </Field>
                <Field label="Remarks" className="mt-3">
                  <textarea class="wb-input" rows="5" value={it.notes} oninput={(e) => patchItem(b.id, it.id, { notes: e.target.value })} placeholder="Cues, slides, songs, who stands where"></textarea>
                </Field>
                <div class="flex gap-2 mt-3 flex-wrap items-center">
                  <button class="wb-gact" aria-label="Move up" disabled={ii === 0} onclick={() => moveItem(b, it.id, -1)} style="border-color:{C.line};color:{C.ink};opacity:{ii === 0 ? 0.4 : 1}">↑</button>
                  <button class="wb-gact" aria-label="Move down" disabled={ii === b.items.length - 1} onclick={() => moveItem(b, it.id, 1)} style="border-color:{C.line};color:{C.ink};opacity:{ii === b.items.length - 1 ? 0.4 : 1}">↓</button>
                  <div class="flex-1"></div>
                  <button class="wb-gact" aria-label="Delete {it.title || 'item'}" onclick={() => removeItem(b, it.id)} style="border-color:{confirmDel === it.id ? C.red : C.line};color:{C.red}">
                    🗑<span>{confirmDel === it.id ? "Tap again to delete" : "Delete"}</span>
                  </button>
                </div>
              {/if}
            </div>
          {/if}
        {/each}
      </div>
      {#if !readonly}
        <button class="wb-rsadd" onclick={() => addItem(b)} style="color:{C.green}">＋ Add item</button>
      {/if}
    </Card>
  {/each}

  {#if !readonly && (blocks.length || addingBlock)}
    {#if addingBlock}
      <div transition:reveal>
        <Card>
          <div class="flex gap-2 items-end flex-wrap">
            <Field label="New block" className="flex-1">
              <input class="wb-input" bind:value={newBlockName} placeholder="e.g. Reception" onkeydown={(e) => e.key === "Enter" && addBlock()} />
            </Field>
            <Btn onclick={addBlock}>Add block</Btn>
            <Btn kind="ghost" onclick={() => (addingBlock = false)}>Cancel</Btn>
          </div>
        </Card>
      </div>
    {:else}
      <div><Btn kind="ghost" onclick={() => (addingBlock = true)}>＋ Add a block</Btn></div>
    {/if}
  {/if}

  <datalist id="rs-people">
    {#each teamNames as n (n)}<option value={n}></option>{/each}
  </datalist>
</div>

<Sheet open={importOpen} title="Import a run sheet" onClose={closeImport}>
  <p class="text-sm" style="color:{C.muted}">
    Choose your run sheet as an Excel or CSV file. In Google Sheets: File → Download → Microsoft Excel. Each tab with a Time and a
    Programme column becomes one event's run sheet.
  </p>
  <label class="wb-btn mt-3" style="display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;border:1px solid {C.green};background:{C.green};color:{C.onGreen};font-weight:600;cursor:pointer">
    {importing ? "Reading…" : parsed.length ? "Choose a different file" : "Choose file"}
    <input type="file" accept=".xlsx,.xls,.csv" onchange={readFile} style="display:none" />
  </label>
  {#if importErr}<div class="text-sm mt-3" role="alert" style="color:{C.red}">{importErr}</div>{/if}
  {#if parsed.length}
    <div class="grid gap-3 mt-4">
      {#each parsed as t (t.tab)}
        {@const existing = t.target !== "new" && t.target !== "skip" ? countFor(t.target) : 0}
        <div style="border:1px solid {C.line};border-radius:12px;padding:10px 12px">
          <div class="font-semibold">{t.label} <span class="text-xs font-normal" style="color:{C.muted}">tab</span></div>
          <div class="text-xs" style="color:{C.muted}">{t.count} items in {t.blocks.length} {t.blocks.length === 1 ? "block" : "blocks"}: {t.blocks.map((b) => b.name).join(", ")}</div>
          <label class="flex items-center gap-2 mt-2 text-sm">
            <span style="color:{C.muted}">Into</span>
            <select class="wb-input flex-1" style="min-width:0" bind:value={t.target}>
              {#each events as e (e.id)}<option value={e.id}>{e.icon || ""} {e.name}</option>{/each}
              <option value="new">New event: {t.label}</option>
              <option value="skip">Skip this tab</option>
            </select>
          </label>
          {#if existing}<div class="text-xs mt-1" style="color:{C.gold}">Replaces the {existing} items already on {evName(t.target)}.</div>{/if}
          {#each t.fixes as f (f)}<div class="text-xs mt-1" style="color:{C.green}">✓ Fixed AM/PM: {f}</div>{/each}
          {#each t.warnings as w (w)}<div class="text-xs mt-1" style="color:{C.red}">⚠ {w}. Check the times after importing.</div>{/each}
        </div>
      {/each}
    </div>
  {/if}
  {#snippet footer()}
    <div class="flex gap-2 justify-end">
      <Btn kind="ghost" onclick={closeImport}>Cancel</Btn>
      <Btn onclick={doImport} disabled={!chosen.length}>Import {chosen.reduce((s, t) => s + t.count, 0) || ""} items</Btn>
    </div>
  {/snippet}
</Sheet>
