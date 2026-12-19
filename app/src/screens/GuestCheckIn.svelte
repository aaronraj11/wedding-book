<script>
  import { rise } from "../lib/motion.js";
  // guest check-in kiosk (?p=checkin): same look as the guest RSVP page
  import Petals from "../components/Petals.svelte";
  import SideDecor from "../components/SideDecor.svelte";
  import Sprig from "../components/Sprig.svelte";
  import Flourish from "../components/Flourish.svelte";
  import Pill from "../components/Pill.svelte";
  import { C } from "../stores/theme.svelte.js";
  import { app } from "../stores/session.svelte.js";
  import { storage } from "../lib/storage.js";
  import { DATA_KEY, EMPTY } from "../lib/constants.js";
  import { num, RM } from "../lib/utils.js";
  import { membersOf, babyCount } from "../lib/guests.js";
  import Btn from "../components/Btn.svelte";
  import QrScan from "../components/QrScan.svelte";
  import { readPayload } from "../lib/qr.js";
  import { weddingDate } from "../lib/events.js";

  let { onBack, locked } = $props();

  let data = $state(null);
  let search = $state("");
  let sel = $state(null);
  let pax = $state("");
  let babies = $state("");
  let checkedMembers = $state([]);
  let side = $state(null); // "bride" | "groom" — asked first to narrow the search
  let giftIntent = $state(null); // null | "yes" | "no"
  let method = $state(null); // "cash" | "qr"
  let amount = $state("");
  let busy = $state(false);
  let done = $state(false);
  // which screen the kiosk is on, so each change of step animates
  const step = $derived(!data ? "load" : done ? "done" : !sel ? "find" : "form");
  let err = $state("");

  // the kiosk stays open all evening: reload the guest book after each
  // check-in and before giving up on a scanned code, so guests added or
  // checked in elsewhere since it opened are found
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
  const guests = $derived((data && data.guests) || []);
  const q = $derived(search.trim().toLowerCase());
  const matches = $derived(
    q.length >= 3
      ? guests
          .filter(
            (g) =>
              (!side || g.side === side) &&
              ((g.name || "").toLowerCase().includes(q) || membersOf(g).some((m) => m.name.toLowerCase().includes(q)))
          )
          .slice(0, 8)
      : []
  );

  const dateStr = $derived(
    data && weddingDate(data)
      ? new Date(weddingDate(data) + "T00:00").toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : ""
  );

  function pick(g) {
    sel = g;
    pax = String(num(g.confirmedPax || g.invitedPax) || 1);
    babies = String(g.confirmedBabies === "" || g.confirmedBabies === undefined ? num(g.invitedBabies) : num(g.confirmedBabies));
    const mm = membersOf(g);
    const names = mm.map((m) => m.name);
    const start = g.rsvp === "yes" && Array.isArray(g.confirmedMembers) ? g.confirmedMembers.filter((x) => names.includes(x)) : [...names];
    checkedMembers = start;
    if (names.length) {
      pax = String(start.length || 1);
      babies = String(babyCount(mm.filter((x) => start.includes(x.name))));
    }
    giftIntent = null;
    method = null;
    amount = "";
    err = "";
  }

  // QR from the guest's RSVP: jump straight to their invitation
  let scanning = $state(false);
  let scanErr = $state("");
  async function onScan(text) {
    scanning = false;
    const r = readPayload(text, app.wedding);
    let g = r.guestId && guests.find((x) => x.id === r.guestId);
    if (r.guestId && !g) {
      await load();
      g = guests.find((x) => x.id === r.guestId);
    }
    if (!g) {
      scanErr = r.error || "We couldn't find that invitation. Please type your name instead.";
      return;
    }
    scanErr = "";
    side = g.side === "groom" ? "groom" : "bride";
    pick(g);
  }

  function toggleChecked(m, on) {
    const next = on ? checkedMembers.filter((x) => x !== m.name) : [...checkedMembers, m.name];
    checkedMembers = next;
    pax = String(next.length || 1);
    babies = String(babyCount(membersOf(sel).filter((x) => next.includes(x.name))));
  }

  async function submit() {
    if (!sel) return;
    busy = true;
    err = "";
    try {
      // atomic read-modify-write on the latest shared data, so a planner editing at
      // the same moment doesn't lose their change (and neither does this guest)
      await storage.update(DATA_KEY(app.wedding), (cur) => {
        const fresh = cur ? JSON.parse(cur) : { ...EMPTY };
        fresh.guests = (fresh.guests || []).map((g) =>
          g.id === sel.id
            ? {
                ...g,
                checkedInAt: Date.now(),
                checkedInPax: num(pax) || 1,
                checkedInBabies: Math.min(num(babies), num(pax) || 1),
                ...(membersOf(sel).length > 0 ? { checkedInMembers: $state.snapshot(checkedMembers) } : {}),
                pledgeAmount: giftIntent === "yes" ? num(amount) : 0,
                pledgeMethod: giftIntent === "yes" ? method || "cash" : "",
              }
            : g
        );
        return JSON.stringify(fresh);
      });
      done = true;
    } catch (e) {
      err = "Couldn't save your check-in. Please try again, or find one of the ushers.";
    }
    busy = false;
  }

  function reset() {
    done = false;
    sel = null;
    search = "";
    pax = "";
    babies = "";
    checkedMembers = [];
    giftIntent = null;
    method = null;
    amount = "";
    err = "";
    side = null;
    scanErr = "";
    load();
  }

  // each side has their own QR; the shared one from before acts as a fallback
  const sideQr = $derived(side === "groom" ? settings.qrImageGroom || settings.qrImage : settings.qrImageBride || settings.qrImage);

  const step1 = (v, d, min = 0, max = Infinity) => String(Math.max(min, Math.min(max, num(v) + d)));
  const submitDisabled = $derived(busy || !num(pax) || giftIntent === null || (giftIntent === "yes" && (!method || !num(amount))));
</script>

{#snippet choiceButton(active, label, action)}
  <button
    type="button"
    onclick={action}
    aria-pressed={active}
    style="flex:1 1 0;min-height:48px;padding:10px 14px;border-radius:999px;font-weight:600;font-size:15px;cursor:pointer;border:1.5px solid {active ? C.green : C.line};background:{active ? C.greenSoft : C.card};color:{active ? C.green : C.ink};transition:all .15s"
  >
    {label}
  </button>
{/snippet}

{#snippet stepper(label, value, set, min, max)}
  <div class="wb-rsvp-step" style="border-color:{C.line}">
    <span class="text-sm">{label}</span>
    <div class="flex items-center gap-1">
      <button type="button" class="wb-rsvp-pm" aria-label="One less: {label}" disabled={num(value) <= min} onclick={() => set(step1(value, -1, min, max))} style="border-color:{C.line};background:{C.card};color:{C.ink}">−</button>
      <input class="wb-rsvp-num" type="number" inputmode="numeric" min={min} aria-label={label} value={value} oninput={(e) => set(e.target.value)} style="color:{C.ink}" />
      <button type="button" class="wb-rsvp-pm" aria-label="One more: {label}" disabled={num(value) >= max} onclick={() => set(step1(value, 1, min, max))} style="border-color:{C.line};background:{C.card};color:{C.ink}">+</button>
    </div>
  </div>
{/snippet}

{#snippet scanButton()}
  <div class="mt-4 text-center">
    <button type="button" onclick={() => { scanErr = ""; scanning = true; }} style="min-height:44px;padding:8px 18px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid {C.line};background:{C.soft};color:{C.ink}">Scan my QR code</button>
    {#if scanErr}<p class="text-sm mt-2" style="color:{C.red}">{scanErr}</p>{/if}
  </div>
{/snippet}

{#snippet qrBlock()}
  {#if sideQr}
    <div class="text-center mt-3">
      <img
        src={sideQr}
        alt="Payment QR"
        style="max-width:260px;width:100%;border-radius:12px;border:1px solid {C.line};margin:0 auto;background:#fff;padding:8px"
      />
      <p class="text-xs mt-2" style="color:{C.muted}">
        Scan with your banking app to transfer{num(amount) > 0 ? ` ${RM(amount)}` : ""} to the {side === "groom" ? "groom" : "bride"}. Thank you!
      </p>
    </div>
  {:else}
    <p class="text-sm mt-3" style="color:{C.gold}">
      The QR code isn't set up yet. The ushers can help, or you can give cash at the gift box.
    </p>
  {/if}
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
      {#if dateStr}<div class="text-sm mt-2" style="color:{C.muted}">{dateStr}</div>{/if}
      <div class="mt-3"><Pill tone="green">Guest check-in</Pill></div>
    </div>

    <div class="my-4"><Flourish /></div>

    {#key step}
    <div in:rise={{ y: 12, duration: 340 }} class="px-5 py-6" style="background:{C.card};border:1px solid {C.line};border-radius:16px">
    {#if !data}
      <div class="text-center text-sm" style="color:{C.muted}">Loading the guest book…</div>
    {:else if done}
      <div class="text-center">
        <svg class="wb-bounce" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" style="display:block;margin:0 auto">
          <circle cx="24" cy="24" r="22" fill={C.greenSoft} stroke={C.green} stroke-width="1.5" />
          <path d="M15 24.5l6 6 12-13" fill="none" stroke={C.green} stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <h2 class="wb-serif" style="margin:10px 0 0;font-size:26px;font-weight:600">You're checked in!</h2>
        <p class="text-sm mt-1" style="color:{C.muted}">
          {sel.name} · {num(pax)} pax{num(babies) > 0 ? ` (incl. ${num(babies)} baby${num(babies) === 1 ? "" : "s"})` : ""}{giftIntent === "yes" && num(amount) > 0
            ? ` · gift ${RM(amount)} (${method === "qr" ? "QR" : "cash"})`
            : ""}
        </p>
      </div>
      <div class="mt-4 p-3" style="background:{C.goldSoft};border:1px solid {C.gold};border-radius:12px">
        <div class="text-sm font-semibold" style="color:{C.gold}">
          Please collect {num(pax) > 1 ? `your ${num(pax)} wrist bands` : "your wrist band"} from the usher
        </div>
        <div class="text-xs mt-1" style="color:{C.muted}">Wrist bands are needed to enter the hall, one per person.</div>
      </div>
      {#if giftIntent === "yes" && method === "qr"}
        {@render qrBlock()}
      {/if}
      <p class="text-sm mt-3 text-center" style="color:{C.muted}">Enjoy the celebration!</p>
      <div class="mt-4 grid">
        <Btn onclick={reset}>Done</Btn>
      </div>
    {:else if !side}
      <h2 class="wb-serif text-center" style="margin:0;font-size:24px;font-weight:600">Whose guest are you?</h2>
      <div class="flex gap-3 mt-4">
        <button
          type="button"
          onclick={() => (side = "bride")}
          style="flex:1;min-height:64px;padding:12px 10px;border-radius:14px;font-size:16px;font-weight:700;cursor:pointer;border:1.5px solid {C.gold};background:{C.goldSoft};color:{C.gold}"
        >
          Bride's guest
        </button>
        <button
          type="button"
          onclick={() => (side = "groom")}
          style="flex:1;min-height:64px;padding:12px 10px;border-radius:14px;font-size:16px;font-weight:700;cursor:pointer;border:1.5px solid {C.green};background:{C.greenSoft};color:{C.green}"
        >
          Groom's guest
        </button>
      </div>
      <p class="text-xs text-center mt-3" style="color:{C.muted}">Not sure? Pick the side that invited you. The ushers can help.</p>
      {@render scanButton()}
    {:else if !sel}
      <h2 class="wb-serif text-center" style="margin:0;font-size:24px;font-weight:600">Find your invitation</h2>
      <p class="text-sm text-center mt-1 mb-4" style="color:{C.muted}">Type your name, or scan the code from your RSVP.</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input
        class="wb-input"
        style="border-radius:999px;padding:13px 20px;text-align:center;font-size:16px"
        bind:value={search}
        placeholder="Type your name…"
        aria-label="Your name"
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
              {#if via}<span class="text-xs block" style="color:{C.muted}">{via.name} is in this invitation</span>{/if}
              {#if g.checkedInAt}<span class="text-xs block" style="color:{C.green}">Already checked in</span>{/if}
            </span>
            <span style="color:{C.muted};font-size:20px">›</span>
          </button>
        {/each}
        {#if q.length >= 3 && matches.length === 0}
          <p class="text-sm text-center" style="color:{C.muted}">No invitation under that name on this side. Try switching side below, or ask the ushers.</p>
        {/if}
      </div>
      {@render scanButton()}
      <p class="text-xs text-center mt-3" style="color:{C.muted}">
        Searching {side === "bride" ? "the bride's" : "the groom's"} guests ·
        <button
          type="button"
          onclick={() => {
            side = null;
            search = "";
          }}
          style="background:none;border:none;color:{C.green};cursor:pointer;text-decoration:underline;font-size:12px;padding:0"
        >
          switch side
        </button>
      </p>
    {:else}
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="wb-serif" style="margin:0;font-size:24px;font-weight:600;line-height:1.2">{sel.name}</h2>
          <p class="text-xs mt-1" style="color:{C.muted}">
            Invited: {num(sel.invitedPax) || 1} pax{sel.checkedInAt ? " · checked in before, this will update it" : ""}
          </p>
        </div>
        <Btn kind="ghost" small onclick={() => (sel = null)}>Not you?</Btn>
      </div>

      {#if membersOf(sel).length > 0}
        <div class="mt-5">
          <div class="text-sm font-semibold mb-2">Who's here?</div>
          <div class="flex flex-wrap gap-2">
            <!-- keyed by index: real data can contain duplicate member names -->
            {#each membersOf(sel) as m, i (i)}
              {@const on = checkedMembers.includes(m.name)}
              <button
                type="button"
                aria-pressed={on}
                onclick={() => toggleChecked(m, on)}
                style="min-height:40px;padding:6px 14px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid {on ? C.green : C.line};background:{on ? C.greenSoft : C.card};color:{on ? C.green : C.muted};text-decoration:{on ? 'none' : 'line-through'}"
              >
                {on ? "✓ " : ""}{m.name}{m.type === "baby" ? " (baby)" : ""}
              </button>
            {/each}
          </div>
          <p class="text-xs mt-2" style="color:{C.muted}">Tap a name if they couldn't come. {checkedMembers.length} here{num(babies) > 0 ? `, incl. ${num(babies)} baby${num(babies) === 1 ? "" : "s"}` : ""}.</p>
        </div>
      {:else}
        <div class="mt-5 grid gap-2">
          {@render stepper("People here", pax, (v) => (pax = v), 1, Infinity)}
          {@render stepper("Babies", babies, (v) => (babies = v), 0, Math.max(0, num(pax) - 1))}
          <p class="text-xs" style="color:{C.muted}">Babies get a seat but no meal.</p>
        </div>
      {/if}

      <div class="mt-5">
        <div class="text-sm font-semibold mb-2">Would you like to give the couple a monetary gift?</div>
        <div class="flex gap-2">
          {@render choiceButton(giftIntent === "yes", "Yes", () => (giftIntent = "yes"))}
          {@render choiceButton(giftIntent === "no", "No", () => (giftIntent = "no"))}
        </div>
      </div>

      {#if giftIntent === "yes"}
        <div class="mt-5" in:rise={{ y: 8, duration: 260 }}>
          <div class="text-sm font-semibold mb-2">How would you like to give?</div>
          <div class="flex gap-2">
            {@render choiceButton(method === "cash", "Cash", () => (method = "cash"))}
            {@render choiceButton(method === "qr", "QR transfer", () => (method = "qr"))}
          </div>
          <div class="mt-3">
            <label class="text-sm font-semibold mb-2 block" for="ci-amount">Amount (RM)</label>
            <input id="ci-amount" class="wb-input" style="width:160px;border-radius:12px" type="number" inputmode="numeric" min="0" bind:value={amount} placeholder="e.g. 200" />
          </div>
          {#if method === "qr"}
            {@render qrBlock()}
          {/if}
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
          {busy ? "Saving…" : "Check in"}
        </button>
      </div>
    {/if}
    </div>
    {/key}

    {#if !locked}
      <p class="text-xs text-center mt-4">
        <button type="button" onclick={onBack} style="background:none;border:none;color:{C.muted};cursor:pointer;text-decoration:underline">
          Planner sign-in
        </button>
      </p>
    {/if}
  </div>
</div>

{#if scanning}
  <QrScan onresult={onScan} onclose={() => (scanning = false)} />
{/if}
