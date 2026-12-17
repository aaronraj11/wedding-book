<script>
  // "Your day" timeline inside the home header: every event with its date and
  // countdown, plus one Edit button (owners) that opens a sheet to manage them.
  // One event is the main day: its date IS the wedding date (settings.date),
  // so the two can never disagree. Which one is stored in settings.mainEventId;
  // older data without it falls back to the event dated on the wedding date,
  // then to the first event.
  import { C } from "../stores/theme.svelte.js";
  import { wd, up } from "../stores/wedding.svelte.js";
  import { EVENT_ICONS } from "../lib/constants.js";
  import { uid } from "../lib/utils.js";
  import Btn from "../components/Btn.svelte";
  import Sheet from "../components/Sheet.svelte";

  let { isCouple } = $props();

  let open = $state(false);
  let newEv = $state({ name: "", date: "", icon: "📸" });

  const events = $derived(wd.data.events || []);
  const settings = $derived(wd.data.settings || {});
  const mainId = $derived(
    (events.find((e) => e.id === settings.mainEventId) ||
      (settings.date && events.find((e) => e.date === settings.date)) ||
      events[0] ||
      {}).id
  );
  const dateOf = (e) => (e.id === mainId ? settings.date || e.date || "" : e.date || "");

  const today = () => new Date(new Date().toDateString());
  const daysTo = (d) => (d ? Math.round((new Date(d) - today()) / 86400000) : null);
  const fmt = (d) => new Date(d).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const when = (d) => {
    const n = daysTo(d);
    if (n === null) return "";
    return n > 1 ? `in ${n} days` : n === 1 ? "tomorrow" : n === 0 ? "today" : "done";
  };
  // dated events in date order, undated at the end
  const ordered = $derived(
    [...events].sort((a, b) => {
      const da = dateOf(a), db = dateOf(b);
      if (!da) return 1;
      if (!db) return -1;
      return da.localeCompare(db);
    })
  );

  const patchEv = (id, p) => up({ events: events.map((e) => (e.id === id ? { ...e, ...p } : e)) });
  function setDate(e, date) {
    if (e.id === mainId) up({ settings: { ...settings, date, mainEventId: e.id }, events: events.map((x) => (x.id === e.id ? { ...x, date } : x)) });
    else patchEv(e.id, { date });
  }
  function makeMain(e) {
    const date = e.date || settings.date || "";
    up({ settings: { ...settings, date, mainEventId: e.id }, events: events.map((x) => (x.id === e.id ? { ...x, date } : x)) });
  }
  function addEv() {
    if (!newEv.name.trim()) return;
    const ev = { id: "ev-" + uid(), name: newEv.name.trim(), date: newEv.date, icon: newEv.icon };
    if (!events.length) {
      // first event becomes the main day and carries the wedding date
      ev.date = newEv.date || settings.date || "";
      up({ events: [ev], settings: { ...settings, date: ev.date, mainEventId: ev.id } });
    } else up({ events: [...events, ev] });
    newEv = { name: "", date: "", icon: "🎉" };
  }
  function removeEv(id) {
    if (events.length <= 1 || id === mainId) return;
    up({
      events: events.filter((e) => e.id !== id),
      // untag the deleted event everywhere
      guests: wd.data.guests.map((g) => (g.events ? { ...g, events: g.events.filter((x) => x !== id) } : g)),
      budget: wd.data.budget.map((b) => (b.eventId === id ? { ...b, eventId: "" } : b)),
      caterers: wd.data.caterers.map((c) => (c.eventId === id ? { ...c, eventId: "" } : c)),
    });
  }
</script>

<div class="wb-timeline mt-4 mx-auto text-left" style="border-top:1px solid {C.line}">
  {#each ordered as e (e.id)}
    {@const d = dateOf(e)}
    {@const n = daysTo(d)}
    <div class="flex items-center gap-3" style="padding:10px 2px;border-bottom:1px solid {C.line}">
      <span style="font-size:20px;width:26px;text-align:center">{e.icon || "🎉"}</span>
      <span class="flex-1 min-w-0">
        <span class="block text-sm font-semibold" style="color:{C.ink};overflow-wrap:anywhere">{e.name}</span>
        <span class="block text-xs" style="color:{C.muted}">{d ? fmt(d) : "Date not set"}</span>
      </span>
      {#if d}
        <span class="text-xs font-semibold flex-shrink-0" style="padding:3px 9px;border-radius:999px;background:{n !== null && n >= 0 ? C.goldSoft : C.neutral};color:{n !== null && n >= 0 ? C.gold : C.muted}">{when(d)}</span>
      {:else if isCouple}
        <button class="text-xs font-semibold flex-shrink-0" style="background:none;border:0;color:{C.green};cursor:pointer;text-decoration:underline" onclick={() => (open = true)}>Set date</button>
      {/if}
    </div>
  {/each}
  {#if isCouple}
    <div class="text-center pt-2">
      <button class="text-xs font-semibold" style="background:none;border:0;color:{C.green};cursor:pointer;padding:6px" onclick={() => (open = true)}>✎ Edit events</button>
    </div>
  {/if}
</div>

<Sheet {open} title="Your events" onClose={() => (open = false)}>
  <p class="text-xs mb-3" style="color:{C.muted}">
    The main day's date is the wedding date: it drives the countdown, RSVP page and invitations. Guests are invited to every event unless you untag them on their card.
  </p>
  <div class="grid grid-cols-1 gap-3">
    {#each events as e (e.id)}
      <div class="wb-evrow p-3" style="background:{C.soft};border:1px solid {C.line};border-radius:12px">
        <select class="wb-input wb-evicon" aria-label="Icon" value={e.icon || "🎉"} onchange={(ev) => patchEv(e.id, { icon: ev.target.value })}>
          {#each EVENT_ICONS as i (i)}<option>{i}</option>{/each}
        </select>
        <input class="wb-input wb-evname" aria-label="Event name" value={e.name} oninput={(ev) => patchEv(e.id, { name: ev.target.value })} />
        {#if e.id === mainId}
          <span class="wb-evx text-xs font-semibold" style="color:{C.gold};align-self:center">Main day</span>
        {:else}
          <button class="wb-gact wb-evx" aria-label={`Delete ${e.name}`} style="border-color:{C.line};color:{C.red}" onclick={() => removeEv(e.id)}>✕</button>
        {/if}
        <input class="wb-input wb-evdate" type="date" aria-label={`${e.name} date`} value={dateOf(e)} onchange={(ev) => setDate(e, ev.target.value)} />
        {#if e.id !== mainId}
          <button class="wb-evmain text-xs font-semibold" style="background:none;border:0;color:{C.green};cursor:pointer;text-decoration:underline;justify-self:start;padding:2px 0" onclick={() => makeMain(e)}>Make this the main day</button>
        {/if}
      </div>
    {/each}
    <div class="wb-evrow p-3" style="border:1px dashed {C.line};border-radius:12px">
      <select class="wb-input wb-evicon" aria-label="New event icon" bind:value={newEv.icon}>
        {#each EVENT_ICONS as i (i)}<option>{i}</option>{/each}
      </select>
      <input class="wb-input wb-evname" placeholder="e.g. Engagement dinner" aria-label="New event name" bind:value={newEv.name} onkeydown={(e) => e.key === "Enter" && addEv()} />
      <span class="wb-evx"></span>
      <input class="wb-input wb-evdate" type="date" aria-label="New event date" bind:value={newEv.date} />
      <div class="wb-evadd"><Btn small onclick={addEv} disabled={!newEv.name.trim()}>＋ Add event</Btn></div>
    </div>
  </div>
  <p class="text-xs mt-3" style="color:{C.muted}">Deleting an event removes its tags from guests and vendors but keeps them.</p>
</Sheet>
