<script>
  import { rise } from "../lib/motion.js";
  // guest rsvp by link (?p=rsvp) — port of legacy GuestRSVP
  import Petals from "../components/Petals.svelte";
  import SideDecor from "../components/SideDecor.svelte";
  import Sprig from "../components/Sprig.svelte";
  import Flourish from "../components/Flourish.svelte";
  import Pill from "../components/Pill.svelte";
  import { weddingDate } from "../lib/events.js";
  import { weddingEvent, googleCalUrl, icsHref } from "../lib/calendar.js";
  import { checkinPayload, qrPng, qrBlob } from "../lib/qr.js";
  import QrCode from "../components/QrCode.svelte";
  import { C } from "../stores/theme.svelte.js";
  import { app } from "../stores/session.svelte.js";
  import { storage } from "../lib/storage.js";
  import { DATA_KEY, EMPTY } from "../lib/constants.js";
  import { num } from "../lib/utils.js";
  import { membersOf, babyCount } from "../lib/guests.js";
  import Btn from "../components/Btn.svelte";

  let { onBack, locked } = $props();

  let data = $state(null);
  let search = $state("");
  let sel = $state(null);
  let coming = $state(null); // null | "yes" | "no"
  let pax = $state("");
  let babies = $state("");
  let dietary = $state("");
  let selMembers = $state([]);
  let memberDiets = $state({}); // name -> "non" | "veg"
  let vegCount = $state(""); // for invites without named members
  let busy = $state(false);
  let done = $state(false);
  // which screen the kiosk is on, so each change of step animates
  const step = $derived(!data ? "load" : done ? "done" : !sel ? "find" : "form");
  let err = $state("");

  async function load() {
    try {
      const r = await storage.get(DATA_KEY(app.wedding), true);
      data = r && r.value ? JSON.parse(r.value) : { ...EMPTY };
    } catch (e) {
      if (!data) data = { ...EMPTY };
    }
  }
  $effect(() => {
    load();
  });

  const settings = $derived((data && data.settings) || {});
  // guest-facing extras under the reply card: the chosen colours and the Q&A
  const guestPalette = $derived(
    data && settings.paletteOnRsvp !== false ? (data.palettes || []).find((p) => p.chosen && (p.colors || []).length) || null : null
  );
  const faqShown = $derived(((data && data.faq) || []).filter((f) => (f.q || "").trim() && (f.a || "").trim()));
  const guests = $derived((data && data.guests) || []);
  const q = $derived(search.trim().toLowerCase());
  const matches = $derived(
    q.length >= 3
      ? guests
          .filter((g) => (g.name || "").toLowerCase().includes(q) || membersOf(g).some((m) => m.name.toLowerCase().includes(q)))
          .slice(0, 8)
      : []
  );

  const wDate = $derived(data ? weddingDate(data) : "");
  const dateStr = $derived(
    wDate
      ? new Date(wDate + "T00:00").toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : "Date to be announced"
  );
  const daysLeft = $derived(wDate ? Math.round((new Date(wDate + "T00:00") - new Date(new Date().toDateString())) / 86400000) : null);
  // who is coming, for the thank-you summary
  const comingNames = $derived(sel ? membersOf(sel).filter((m) => selMembers.includes(m.name)) : []);
  const step1 = (v, d, min = 0, max = Infinity) => String(Math.max(min, Math.min(max, num(v) + d)));

  function pick(g) {
    sel = g;
    coming = g.rsvp === "yes" ? "yes" : g.rsvp === "no" ? "no" : null;
    pax = String(num(g.confirmedPax || g.invitedPax) || 1);
    babies = String(g.confirmedBabies === "" || g.confirmedBabies === undefined ? num(g.invitedBabies) : num(g.confirmedBabies));
    dietary = g.dietary || "";
    const names = membersOf(g).map((m) => m.name);
    selMembers = Array.isArray(g.confirmedMembers) ? g.confirmedMembers.filter((m) => names.includes(m)) : [...names];
    // with named members, the count is whoever is ticked
    if (names.length) {
      pax = String(selMembers.length || 1);
      babies = String(babyCount(membersOf(g).filter((m) => selMembers.includes(m.name))));
    }
    memberDiets = Object.fromEntries(membersOf(g).map((m) => [m.name, m.diet || "non"]));
    vegCount = String(num(g.confirmedVeg) || 0);
    err = "";
  }

  function toggleSelMember(m, on) {
    const next = on ? selMembers.filter((x) => x !== m.name) : [...selMembers, m.name];
    selMembers = next;
    pax = String(next.length || 1);
    babies = String(babyCount(membersOf(sel).filter((x) => next.includes(x.name))));
  }

  async function submit() {
    if (!sel || !coming) return;
    busy = true;
    err = "";
    let saved = null;
    try {
      // atomic read-modify-write on the latest shared data, so a planner editing at
      // the same moment doesn't lose their change (and neither does this guest)
      await storage.update(DATA_KEY(app.wedding), (cur) => {
        const fresh = cur ? JSON.parse(cur) : { ...EMPTY };
        fresh.guests = (fresh.guests || []).map((g) =>
          g.id === sel.id
            ? coming === "yes"
              ? {
                  ...g,
                  rsvp: "yes",
                  confirmedPax: num(pax) || 1,
                  confirmedBabies: String(num(babies)),
                  dietary: dietary.trim(),
                  rsvpAt: Date.now(),
                  ...(membersOf(sel).length > 0
                    ? {
                        confirmedMembers: $state.snapshot(selMembers),
                        members: membersOf(g).map((m) => ({ ...m, diet: memberDiets[m.name] || m.diet || "non" })),
                      }
                    : { confirmedVeg: Math.min(num(vegCount), num(pax) || 1) }),
                }
              : { ...g, rsvp: "no", confirmedPax: "", confirmedBabies: "", rsvpAt: Date.now() }
            : g
        );
        saved = fresh.guests.find((g) => g.id === sel.id) || null;
        return JSON.stringify(fresh);
      });
      // keep this page's copy in step, so finding the same name again shows
      // the reply just sent rather than the one from when the page opened
      if (saved) {
        data = { ...data, guests: guests.map((g) => (g.id === saved.id ? saved : g)) };
        sel = saved;
      } else sel = { ...sel, rsvp: coming };
      done = true;
    } catch (e) {
      err = "Couldn't save your reply. Please try again, or message the couple directly.";
    }
    busy = false;
  }

  // calendar entry and check-in code for the guest who said yes
  const calEv = $derived(data && sel ? weddingEvent(data, sel.name) : null);
  const timeStr = $derived(
    /^\d{1,2}:\d{2}$/.test(settings.startTime || "")
      ? new Date(`2000-01-01T${settings.startTime.padStart(5, "0")}`).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" })
      : ""
  );
  // Saving the QR. Phones get the share sheet ("Save Image" / "Save to
  // Photos"); the file is made ahead of the tap because iPhones refuse a
  // share that starts after a delay. Computers download it. Anything that
  // can't do either (e.g. WhatsApp's built-in browser) shows the image to
  // press and hold.
  let qrFile = $state(null);
  let qrShow = $state(""); // image shown for press-and-hold
  // what the saved picture shows: who is coming and each person's meal
  const qrOpts = $derived.by(() => {
    if (!sel) return null;
    let rows;
    if (comingNames.length) {
      rows = comingNames.map((m) =>
        m.type === "baby"
          ? { name: m.name, pref: "Baby, no meal", tone: "gold" }
          : memberDiets[m.name] === "veg"
            ? { name: m.name, pref: "Vegetarian", tone: "green" }
            : { name: m.name, pref: "Regular meal", tone: "muted" }
      );
    } else {
      const n = num(pax) || 1, b = num(babies), v = Math.min(num(vegCount), n);
      rows = [{ name: "Seats", pref: String(n), tone: "muted" }];
      if (v > 0) rows.push({ name: "Vegetarian meals", pref: String(v), tone: "green" });
      if (b > 0) rows.push({ name: "Babies, no meal", pref: String(b), tone: "gold" });
    }
    return {
      couple: settings.couple || "Our Wedding",
      when: wDate ? dateStr + (timeStr ? ` · ${timeStr}` : "") : "",
      venue: settings.venueName || "",
      guest: sel.name,
      rows,
      notes: dietary.trim(),
    };
  });
  const qrName = $derived(sel ? `Check-in QR - ${sel.name}.png` : "");
  $effect(() => {
    qrFile = null;
    if (!done || coming !== "yes" || !sel) return;
    let live = true;
    qrBlob(checkinPayload(app.wedding, sel.id), qrOpts).then((b) => {
      if (live && b) qrFile = new File([b], qrName, { type: "image/png" });
    });
    return () => (live = false);
  });
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  async function saveQr() {
    const file = qrFile;
    if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: qrName });
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return; // they closed the sheet
      }
    }
    const url = await qrPng(checkinPayload(app.wedding, sel.id), qrOpts);
    if (!touch) {
      const a = document.createElement("a");
      a.href = url;
      a.download = qrName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    qrShow = url;
  }

  // back to the form with the reply just sent, to change it
  function edit() {
    done = false;
    err = "";
  }

  function reset() {
    done = false;
    sel = null;
    search = "";
    coming = null;
    pax = "";
    babies = "";
    dietary = "";
    err = "";
  }

  const submitDisabled = $derived(busy || !coming || (coming === "yes" && !num(pax)));
</script>

{#snippet choiceButton(active, tone, toneSoft, label, action)}
  <button
    type="button"
    onclick={action}
    aria-pressed={active}
    style="flex:1 1 0;min-height:48px;padding:10px 14px;border-radius:999px;font-weight:600;font-size:15px;cursor:pointer;border:1.5px solid {active ? tone : C.line};background:{active ? toneSoft : C.card};color:{active ? tone : C.ink};transition:all .15s"
  >
    {label}
  </button>
{/snippet}

{#snippet stepper(label, value, set, min, max)}
  <div class="wb-rsvp-step" style="border-color:{C.line}">
    <span class="text-sm">{label}</span>
    <div class="flex items-center gap-1">
      <button type="button" class="wb-rsvp-pm" aria-label="One less: {label}" disabled={num(value) <= min} onclick={() => set(step1(value, -1, min, max))} style="border-color:{C.line};background:{C.card};color:{C.ink}">−</button>
      <input class="wb-rsvp-num" type="number" inputmode="numeric" min={min} max={max === Infinity ? undefined : max} aria-label={label} value={value} oninput={(e) => set(e.target.value)} style="color:{C.ink}" />
      <button type="button" class="wb-rsvp-pm" aria-label="One more: {label}" disabled={num(value) >= max} onclick={() => set(step1(value, 1, min, max))} style="border-color:{C.line};background:{C.card};color:{C.ink}">+</button>
    </div>
  </div>
{/snippet}

<div class="min-h-screen px-3 py-6 sm:py-10" style="background:{C.ivory};color:{C.ink};isolation:isolate">
  <Petals />
  <SideDecor />
  <div class="w-full max-w-md mx-auto" style="position:relative;z-index:1">
    <!-- invitation card, same as the planner's home header -->
    <div class="text-center px-5 pt-6 pb-7 relative overflow-hidden" style="background:{C.card};border:1px solid {C.line};border-radius:16px;isolation:isolate">
      <Sprig corner="bl" size={72} />
      <Sprig corner="br" size={72} />
      <div class="text-xs uppercase tracking-widest mb-1" style="color:{C.gold}">❦ &nbsp;The Wedding of&nbsp; ❦</div>
      <h1 class="wb-serif" style="margin:0;font-size:clamp(28px,8vw,36px);font-weight:600;line-height:1.15">{settings.couple || "Our Wedding"}</h1>
      <div class="text-sm mt-2" style="color:{C.muted}">{dateStr}{timeStr ? ` · ${timeStr}` : ""}</div>
      {#if settings.venueName}
        <div class="text-sm mt-1" style="color:{C.muted}">{settings.venueName}</div>
      {/if}
      {#if daysLeft !== null && daysLeft >= 0}
        <div class="mt-3"><Pill tone="gold">{daysLeft === 0 ? "It's today!" : daysLeft === 1 ? "Tomorrow" : `${daysLeft} days to go`}</Pill></div>
      {/if}
      {#if settings.venueMaps || settings.venueWaze}
        <div class="flex gap-2 justify-center mt-3 flex-wrap">
          {#if settings.venueMaps}
            <a class="wb-rsvp-link" href={settings.venueMaps} target="_blank" rel="noreferrer" style="border-color:{C.line};background:{C.soft};color:{C.green}">Google Maps</a>
          {/if}
          {#if settings.venueWaze}
            <a class="wb-rsvp-link" href={settings.venueWaze} target="_blank" rel="noreferrer" style="border-color:{C.line};background:{C.soft};color:{C.green}">Waze</a>
          {/if}
        </div>
      {/if}
    </div>

    <div class="my-4"><Flourish /></div>

    {#key step}
    <div in:rise={{ y: 12, duration: 340 }} class="px-5 py-6" style="background:{C.card};border:1px solid {C.line};border-radius:16px">
    {#if !data}
      <div class="text-center text-sm" style="color:{C.muted}">Loading…</div>
    {:else if done}
      <div class="text-center">
        <svg class="wb-bounce" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" style="display:block;margin:0 auto">
          <circle cx="24" cy="24" r="22" fill={coming === "yes" ? C.greenSoft : C.goldSoft} stroke={coming === "yes" ? C.green : C.gold} stroke-width="1.5" />
          {#if coming === "yes"}
            <path d="M15 24.5l6 6 12-13" fill="none" stroke={C.green} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
          {:else}
            <path d="M24 33s-9-5.6-9-11.4A4.8 4.8 0 0 1 24 19a4.8 4.8 0 0 1 9 2.6C33 27.4 24 33 24 33z" fill="none" stroke={C.gold} stroke-width="2" stroke-linejoin="round" />
          {/if}
        </svg>
        <h2 class="wb-serif" style="margin:10px 0 0;font-size:26px;font-weight:600">
          {coming === "yes" ? "See you there!" : "We'll miss you"}
        </h2>
        <p class="text-sm mt-1" style="color:{C.muted}">
          {coming === "yes" ? "Your reply is in. Here's what we have:" : `Thank you for letting us know, ${sel.name}.`}
        </p>
      </div>
      {#if coming === "yes"}
        <div class="mt-4 grid gap-1 p-3 text-sm" style="background:{C.soft};border:1px solid {C.line};border-radius:12px">
          <div class="flex justify-between gap-3"><span style="color:{C.muted}">Invitation</span><b class="text-right">{sel.name}</b></div>
          {#if comingNames.length}
            <div class="flex justify-between gap-3"><span style="color:{C.muted}">Coming</span><span class="text-right">{comingNames.map((m) => m.name + (m.type === "baby" ? " (baby)" : memberDiets[m.name] === "veg" ? " (vegetarian)" : "")).join(", ")}</span></div>
          {/if}
          <div class="flex justify-between gap-3"><span style="color:{C.muted}">Seats</span><b>{num(pax)}{num(babies) > 0 ? ` (incl. ${num(babies)} baby${num(babies) === 1 ? "" : "s"})` : ""}</b></div>
          {#if !comingNames.length && num(vegCount) > 0}
            <div class="flex justify-between gap-3"><span style="color:{C.muted}">Vegetarian</span><b>{Math.min(num(vegCount), num(pax))}</b></div>
          {/if}
          {#if dietary.trim()}
            <div class="flex justify-between gap-3"><span style="color:{C.muted}">Notes</span><span class="text-right">{dietary.trim()}</span></div>
          {/if}
        </div>
      {/if}
      {#if coming === "yes"}
        <div class="mt-4 p-4 text-center" style="background:{C.soft};border:1px solid {C.line};border-radius:12px">
          <div class="text-sm font-semibold">Your check-in code</div>
          <div class="flex justify-center mt-3"><QrCode text={checkinPayload(app.wedding, sel.id)} size={176} label="Check-in QR code for {sel.name}" /></div>
          <p class="text-xs mt-2" style="color:{C.muted}">Show this at the door on the day. A screenshot works too.</p>
          <div class="mt-3"><Btn kind="ghost" small onclick={saveQr}>Save QR image</Btn></div>
        </div>
        {#if calEv}
          <div class="mt-3">
            <div class="text-sm font-semibold mb-2 text-center">Add to your calendar</div>
            <div class="flex gap-2">
              <a class="wb-rsvp-cal" href={googleCalUrl(calEv)} target="_blank" rel="noreferrer" style="border-color:{C.line};background:{C.card};color:{C.ink}">Google Calendar</a>
              <a class="wb-rsvp-cal" href={icsHref(calEv, `${app.wedding}-${sel.id}`)} download="wedding.ics" style="border-color:{C.line};background:{C.card};color:{C.ink}">Apple / Outlook</a>
            </div>
          </div>
        {/if}
      {/if}
      <div class="mt-5 grid gap-2">
        <Btn kind="ghost" onclick={edit}>Change my reply</Btn>
        <button type="button" onclick={reset} class="text-sm" style="background:none;border:none;color:{C.muted};cursor:pointer;text-decoration:underline;padding:6px">Reply for someone else</button>
      </div>
    {:else if !sel}
      <h2 class="wb-serif text-center" style="margin:0;font-size:24px;font-weight:600">Will you join us?</h2>
      <p class="text-sm text-center mt-1 mb-4" style="color:{C.muted}">Type your name to find your invitation.</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        class="wb-input"
        style="border-radius:999px;padding:13px 20px;text-align:center;font-size:16px"
        bind:value={search}
        placeholder="Type your name…"
        aria-label="Your name"
        autocomplete="name"
        autofocus
      />
      <div class="grid gap-2 mt-3">
        {#each matches as g (g.id)}
          {@const via = !g.name.toLowerCase().includes(q) && membersOf(g).find((m) => m.name.toLowerCase().includes(q))}
          <button
            type="button"
            onclick={() => pick(g)}
            class="text-left px-4 py-3 flex items-center gap-3"
            style="background:{C.soft};border:1px solid {C.line};border-radius:12px;cursor:pointer;color:{C.ink};min-height:52px"
          >
            <span class="flex-1 min-w-0">
              <span class="font-semibold block truncate">{g.name}</span>
              {#if via}<span class="text-xs" style="color:{C.muted}">{via.name} is in this invitation</span>{/if}
            </span>
            <span style="color:{C.muted};font-size:20px">›</span>
          </button>
        {/each}
        {#if q.length >= 3 && matches.length === 0}
          <p class="text-sm text-center" style="color:{C.muted}">We couldn't find that name. Try how it's written on your invitation, or message the couple.</p>
        {/if}
      </div>
    {:else}
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="wb-serif" style="margin:0;font-size:24px;font-weight:600;line-height:1.2">{sel.name}</h2>
          <p class="text-xs mt-1" style="color:{C.muted}">
            Invitation for {num(sel.invitedPax) || 1}{sel.rsvp === "yes" ? " · you replied: attending" : sel.rsvp === "no" ? " · you replied: can't make it" : ""}
          </p>
        </div>
        <Btn kind="ghost" small onclick={() => (sel = null)}>Not you?</Btn>
      </div>
      {#if sel.rsvp === "yes"}
        <button type="button" onclick={() => { coming = "yes"; done = true; }} class="text-sm mt-2" style="background:none;border:none;padding:4px 0;color:{C.green};cursor:pointer;font-weight:600">Show my check-in code and calendar</button>
      {/if}

      <div class="flex gap-2 mt-4">
        {@render choiceButton(coming === "yes", C.green, C.greenSoft, "I'll be there", () => (coming = "yes"))}
        {@render choiceButton(coming === "no", C.red, C.redSoft, "Can't make it", () => (coming = "no"))}
      </div>

      {#if coming === "yes"}
        <div class="mt-5 grid gap-4" in:rise={{ y: 8, duration: 260 }}>
          {#if membersOf(sel).length > 0}
            <div>
              <div class="text-sm font-semibold mb-2">Who's coming?</div>
              <div class="flex flex-wrap gap-2">
                <!-- keyed by index: real data can contain duplicate member names -->
                {#each membersOf(sel) as m, i (i)}
                  {@const on = selMembers.includes(m.name)}
                  <button
                    type="button"
                    aria-pressed={on}
                    onclick={() => toggleSelMember(m, on)}
                    style="min-height:40px;padding:6px 14px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid {on ? C.green : C.line};background:{on ? C.greenSoft : C.card};color:{on ? C.green : C.muted};text-decoration:{on ? 'none' : 'line-through'}"
                  >
                    {on ? "✓ " : ""}{m.name}{m.type === "baby" ? " (baby)" : ""}
                  </button>
                {/each}
              </div>
              <p class="text-xs mt-2" style="color:{C.muted}">Tap a name to leave them out. {selMembers.length} coming{num(babies) > 0 ? `, incl. ${num(babies)} baby` : ""}.</p>
            </div>
            {#if membersOf(sel).filter((m) => selMembers.includes(m.name) && m.type !== "baby").length > 0}
              <div>
                <div class="text-sm font-semibold mb-2">Meals</div>
                <div class="grid gap-2">
                  {#each membersOf(sel).filter((m) => selMembers.includes(m.name) && m.type !== "baby") as m, i (i)}
                    <div class="wb-rsvp-step" style="border-color:{C.line}">
                      <span class="text-sm min-w-0 truncate">{m.name}</span>
                      <div class="flex gap-1 flex-shrink-0">
                        {#each [["non", "Regular"], ["veg", "Vegetarian"]] as [k, label] (k)}
                          {@const on = (memberDiets[m.name] || "non") === k}
                          <button
                            type="button"
                            aria-pressed={on}
                            onclick={() => (memberDiets = { ...memberDiets, [m.name]: k })}
                            style="min-height:36px;padding:4px 12px;border-radius:999px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid {on ? C.green : C.line};background:{on ? C.greenSoft : C.card};color:{on ? C.green : C.muted}"
                          >
                            {label}
                          </button>
                        {/each}
                      </div>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          {:else}
            <div class="grid gap-2">
              {@render stepper("People coming", pax, (v) => (pax = v), 1, num(sel.invitedPax) || Infinity)}
              {@render stepper("Babies", babies, (v) => (babies = v), 0, Math.max(0, num(pax) - 1))}
              {@render stepper("Vegetarian meals", vegCount, (v) => (vegCount = v), 0, num(pax) || 1)}
              <p class="text-xs" style="color:{C.muted}">Babies get a seat but no meal.</p>
            </div>
          {/if}
          <div>
            <label class="text-sm font-semibold mb-2 block" for="rsvp-notes">Anything we should know? <span style="color:{C.muted};font-weight:400">(optional)</span></label>
            <input
              id="rsvp-notes"
              class="wb-input"
              style="border-radius:12px;padding:11px 14px"
              bind:value={dietary}
              placeholder="Halal, allergies, baby chair…"
            />
          </div>
        </div>
      {/if}

      {#if err}
        <div class="text-sm mt-3" style="color:{C.red}">{err}</div>
      {/if}
      <div class="mt-5">
        <button
          type="button"
          onclick={submit}
          disabled={submitDisabled}
          style="width:100%;min-height:50px;padding:12px 16px;border-radius:999px;font-size:16px;font-weight:700;border:1px solid transparent;cursor:{submitDisabled ? 'not-allowed' : 'pointer'};opacity:{submitDisabled ? 0.5 : 1};background:{C.gold};color:{C.onGold};transition:opacity .15s"
        >
          {busy ? "Sending…" : "Send reply"}
        </button>
      </div>
    {/if}
    </div>
    {/key}

    {#if guestPalette}
      <section class="mt-4 px-5 py-6 text-center" style="background:{C.card};border:1px solid {C.line};border-radius:16px" aria-labelledby="rsvp-colours">
        <h2 id="rsvp-colours" class="wb-serif" style="margin:0;font-size:22px;font-weight:600">Our colours</h2>
        {#if settings.paletteGuestNote}
          <p class="text-sm mt-1" style="color:{C.muted};white-space:pre-wrap">{settings.paletteGuestNote}</p>
        {/if}
        <ul class="wb-rsvp-colours mt-4">
          {#each guestPalette.colors as c (c.id)}
            <li>
              <span class="wb-rsvp-dot" style="background:{c.hex};border-color:{C.line}" aria-hidden="true"></span>
              <span class="text-xs" style="color:{C.ink}">{c.name || c.hex}</span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if faqShown.length}
      <section class="mt-4 px-5 py-6" style="background:{C.card};border:1px solid {C.line};border-radius:16px" aria-labelledby="rsvp-faq">
        <h2 id="rsvp-faq" class="wb-serif text-center" style="margin:0 0 10px;font-size:22px;font-weight:600">Questions & answers</h2>
        {#each faqShown as f (f.id)}
          <details class="wb-faq" style="border-color:{C.line}">
            <summary style="color:{C.ink}">
              <span class="flex-1">{f.q}</span>
              <svg class="wb-faq-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke={C.muted} stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </summary>
            <p class="text-sm" style="color:{C.muted};white-space:pre-wrap;margin:0 0 12px">{f.a}</p>
          </details>
        {/each}
      </section>
    {/if}

    {#if !locked}
      <p class="text-xs text-center mt-4">
        <button type="button" onclick={onBack} style="background:none;border:none;color:{C.muted};cursor:pointer;text-decoration:underline">
          Planner sign-in
        </button>
      </p>
    {/if}
  </div>
</div>

{#if qrShow}
  <div class="wb-scan" role="dialog" aria-modal="true" aria-label="Your check-in QR image">
    <div class="wb-scan-box text-center" style="background:{C.card};border:1px solid {C.line};color:{C.ink}">
      <div class="wb-serif" style="font-size:20px;font-weight:600">Save your check-in code</div>
      <p class="text-sm mt-1 mb-3" style="color:{C.muted}">Press and hold the picture, then choose <b>Save</b> or <b>Add to Photos</b>. A screenshot works too.</p>
      <img src={qrShow} alt="Check-in QR code for {sel ? sel.name : 'you'}" style="width:100%;max-width:300px;margin:0 auto;border-radius:12px;border:1px solid {C.line};-webkit-touch-callout:default" />
      <div class="mt-4"><Btn kind="ghost" onclick={() => (qrShow = "")}>Close</Btn></div>
    </div>
  </div>
{/if}
