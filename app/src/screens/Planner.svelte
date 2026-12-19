<script>
  // signed-in shell: home dashboard (one tile per area this person can open) and
  // the area screens. What shows, and whether it can be changed, comes from the
  // person's access (lib/access.js).
  import Petals from "../components/Petals.svelte";
  import PageFooter from "../components/PageFooter.svelte";
  import { weddingDate, eventDate } from "../lib/events.js";
  import { rise } from "../lib/motion.js";
  import DocViewer from "../components/DocViewer.svelte";
  import { C, theme, toggleTheme } from "../stores/theme.svelte.js";
  import { wd, startWedding, stopWedding, up } from "../stores/wedding.svelte.js";
  import { pd, startPeople } from "../stores/people.svelte.js";
  import { AREAS, ADMIN_PERSON, canView, canEdit, levelOf, isOwner, sideOf, roleLabel } from "../lib/access.js";
  import { RM, num } from "../lib/utils.js";
  import { computeStats } from "../lib/stats.js";
  import Btn from "../components/Btn.svelte";
  import Pill from "../components/Pill.svelte";
  import Avatar from "../components/Avatar.svelte";
  import EventBar from "../tabs/EventBar.svelte";
  import SideDecor from "../components/SideDecor.svelte";
  import Flourish from "../components/Flourish.svelte";
  import Sprig from "../components/Sprig.svelte";
  import Overview from "../tabs/Overview.svelte";
  import Guests from "../tabs/guests/Guests.svelte";
  import Catering from "../tabs/Catering.svelte";
  import Budget from "../tabs/Budget.svelte";
  import Todos from "../tabs/Todos.svelte";
  import Team from "../tabs/Team.svelte";
  import RunSheet from "../tabs/RunSheet.svelte";
  import Palette from "../tabs/Palette.svelte";
  import { sheetFor, toMin, fmtTime, todayISO } from "../lib/runsheet.js";
  import Gifts from "../tabs/Gifts.svelte";
  import DayOf from "../tabs/DayOf.svelte";
  import DataPanel from "../tabs/DataPanel.svelte";
  import People from "../tabs/People.svelte";
  import Settings from "../tabs/Settings.svelte";

  let { session, onLogout, wedding } = $props();

  $effect(() => {
    startWedding(wedding);
    startPeople(wedding);
    // the people subscription stays up: the sign-in screen uses it next
    return () => stopWedding();
  });

  const me = $derived(session.admin ? ADMIN_PERSON : pd.people.find((p) => p.id === session.personId) || null);
  // removed, or never finished joining: back to the sign-in screen
  $effect(() => {
    if (pd.loaded && !pd.error && !session.admin && (!me || me.status !== "active")) onLogout();
  });

  const side = $derived(me ? sideOf(me) : null);
  const owner = $derived(me ? isOwner(me) : false);
  const areas = $derived(me ? AREAS.filter((a) => canView(me, a.key)) : []);
  // phones get a bottom tab bar (Home, Overview, Run sheet, Settings), with
  // people & data moved under Settings; computers keep the full home screen
  const phoneMq = window.matchMedia("(max-width: 767px)");
  let isPhone = $state(phoneMq.matches);
  $effect(() => {
    const on = (e) => (isPhone = e.matches);
    phoneMq.addEventListener("change", on);
    return () => phoneMq.removeEventListener("change", on);
  });
  const MENU_KEYS = ["people", "data"];
  const tileAreas = $derived(isPhone ? areas.filter((a) => !MENU_KEYS.includes(a.key)) : areas);
  const menuAreas = $derived(areas.filter((a) => MENU_KEYS.includes(a.key)));
  const showOverview = $derived(!!me && (canView(me, "guests") || canView(me, "budget") || canView(me, "gifts")));

  // bottom tab bar
  const tabs = $derived(
    [
      { key: "home", icon: "🏠", label: "Home" },
      showOverview && { key: "overview", icon: "📊", label: "Overview" },
      me && canView(me, "runsheet") && { key: "runsheet", icon: "📋", label: "Run sheet" },
      { key: "settings", icon: "⚙️", label: "Settings" },
    ].filter(Boolean)
  );
  const PAGES = ["home", "overview", "settings"];
  const activeTab = $derived(
    view === "overview" || view === "runsheet" ? view : view === "settings" || MENU_KEYS.includes(view) ? "settings" : "home"
  );

  let view = $state("home");
  // access taken away while looking at an area: go home
  $effect(() => {
    if (!PAGES.includes(view) && me && !canView(me, view)) view = "home";
    if (view === "overview" && !showOverview) view = "home";
    // phone-only pages: back to home when the window grows past phone size
    if (!isPhone && (view === "overview" || view === "settings")) view = "home";
  });
  function go(k) {
    view = k;
    window.scrollTo({ top: 0 });
  }

  const ready = $derived(wd.loaded && pd.loaded && !!me);
  const stats = $derived(ready ? computeStats(wd.data, side) : null);

  const daysLeft = $derived.by(() => {
    const d = ready && weddingDate(wd.data);
    if (!d) return null;
    return Math.round((new Date(d) - new Date(new Date().toDateString())) / 86400000);
  });

  const greeting = $derived.by(() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  });

  // tiles show whole ringgit so figures fit on one line
  const RM0 = (n) => "RM " + Math.round(Number(n) || 0).toLocaleString("en-MY");
  // the headline figure on each home tile
  const tileStat = $derived.by(() => {
    if (!ready) return {};
    const d = wd.data;
    const pool = side ? d.guests.filter((g) => g.side === side) : d.guests;
    const todos = d.todos || [];
    const today = new Date(new Date().toDateString());
    const overdue = todos.filter((t) => !t.done && t.due && new Date(t.due) < today).length;
    const roles = (d.team || []).flatMap((c) => c.roles || []);
    const arrived = pool.filter((g) => g.checkedInAt).length;
    const activePeople = pd.people.filter((p) => p.status === "active").length;
    const pending = pd.people.length - activePeople;
    const s = stats;
    return {
      guests: [`${s.guestCount - s.pending} / ${s.guestCount}`, `replied · ${s.confirmedPax} pax confirmed`],
      gifts: [RM0(s.gifts), "gift money recorded"],
      budget: s.budgetTarget > 0
        ? [RM0(s.budgetTarget), `budget · ${RM0(s.actual)} committed · ${RM0(s.balanceToPay)} still to pay`]
        : [RM0(s.actual), `committed · ${RM0(s.balanceToPay)} still to pay`],
      catering: [
        `${s.attendingCount > 0 ? s.confirmedEating : s.invitedEating} eating`,
        s.attendingCount > 0 ? "confirmed so far, before buffer" : "invited so far, before buffer",
      ],
      todos: [overdue > 0 ? `${overdue} overdue` : `${todos.filter((t) => !t.done).length} open`, `${todos.filter((t) => t.done).length} of ${todos.length} done`],
      team: [`${roles.filter((r) => (r.person || "").trim()).length} / ${roles.length}`, "roles filled"],
      runsheet: runsheetStat(d),
      palette: paletteStat(d),
      dayof: [`${arrived} arrived`, `of ${pool.filter((g) => g.rsvp === "yes").length} attending invites`],
      data: ["Backup", "export, restore, gift QR codes"],
      people: [`${activePeople} ${activePeople === 1 ? "person" : "people"}`, pending > 0 ? `${pending} invite${pending === 1 ? "" : "s"} pending` : "PINs and access"],
    };
  });

  // colour palette tile: the chosen palette's swatches, else how many options
  function paletteStat(d) {
    const pals = d.palettes || [];
    const chosen = pals.find((p) => p.chosen);
    if (chosen) return [chosen.name || "Chosen", "★ chosen palette"];
    return [`${pals.length} ${pals.length === 1 ? "option" : "options"}`, pals.length ? "none chosen yet" : "pick your wedding colours"];
  }

  // run sheet tile: today's next item on an event day, else how much is planned
  function runsheetStat(d) {
    const sheets = (d.runsheet || []).filter((s) => (d.events || []).some((e) => e.id === s.eventId));
    const items = sheets.flatMap((s) => s.blocks.flatMap((b) => b.items));
    const today = (d.events || []).find((e) => eventDate(d, e) === todayISO() && sheetFor(d, e.id));
    if (today) {
      const n = new Date();
      const now = n.getHours() * 60 + n.getMinutes();
      const next = sheetFor(d, today.id).blocks.flatMap((b) => b.items).filter((i) => toMin(i.time) > now).sort((a, b) => toMin(a.time) - toMin(b.time))[0];
      if (next) return [fmtTime(next.time), `next: ${next.title.split("\n")[0]}`];
    }
    return [`${items.length} ${items.length === 1 ? "item" : "items"}`, sheets.length ? `across ${sheets.length} ${sheets.length === 1 ? "event" : "events"}` : "timings for each event"];
  }

  // phones go back with the tab bar; only People/Data get a "← Settings"
  const backTo = $derived(isPhone ? (MENU_KEYS.includes(view) ? "settings" : null) : "home");
  const areaLabel = $derived(view === "overview" ? "Overview" : view === "settings" ? "Settings" : AREAS.find((a) => a.key === view)?.label || "");
  const ro = (k) => !canEdit(me, k);

  const saveText = $derived(
    wd.saveState === "saving" ? "Saving…" : wd.saveState === "error" ? "⚠️ Not saved yet. Retrying, keep this page open" : "Saved"
  );
</script>

{#if !ready}
  <div class="min-h-screen flex items-center justify-center" style="background:{C.ivory};color:{C.muted}">
    Loading your wedding book…
  </div>
{:else}
  <div class="min-h-screen {isPhone ? 'wb-hastabs' : 'pb-16'}" style="background:{C.ivory};color:{C.ink};isolation:isolate">
    <Petals />
    <SideDecor />
    {#if view !== "home"}
      <!-- area screens: slim sticky bar, then quick-switch chips -->
      <div class="sticky top-0 z-10" style="background:{C.ivory};border-bottom:1px solid {C.line}">
        <div class="max-w-5xl mx-auto px-3 flex items-center gap-2" style="min-height:{isPhone ? 48 : 56}px">
          {#if backTo}
          <button
            type="button"
            onclick={() => go(backTo)}
            aria-label="Back to {backTo}"
            style="display:inline-flex;align-items:center;gap:6px;padding:{isPhone ? '6px 10px' : '8px 12px'};min-height:{isPhone ? 38 : 44}px;border-radius:10px;border:1px solid {C.line};background:{C.card};color:{C.ink};font-weight:600;font-size:14px;cursor:pointer"
          >
            ← {backTo === "settings" ? "Settings" : "Home"}
          </button>
          {/if}
          <div class="wb-serif flex-1 min-w-0 truncate" style="font-size:clamp(19px,5vw,22px);font-weight:600">{areaLabel}</div>
          {#if levelOf(me, view) === "view"}<Pill tone="gold">View only</Pill>{/if}
          <span class="text-xs hidden sm:inline" style="color:{wd.saveState === 'error' ? C.red : C.muted};font-weight:{wd.saveState === 'error' ? 700 : 400}">{saveText}</span>
        </div>
        {#if !isPhone && tileAreas.length > 1 && tileAreas.some((a) => a.key === view)}
          <nav class="max-w-5xl mx-auto px-3 pb-2 flex gap-2 wb-noscrollbar" style="overflow-x:auto;-webkit-overflow-scrolling:touch" aria-label="Areas">
            {#each tileAreas as a (a.key)}
              <button
                type="button"
                onclick={() => go(a.key)}
                aria-current={view === a.key ? "page" : undefined}
                style="flex-shrink:0;padding:7px 14px;min-height:36px;border-radius:999px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid {view === a.key ? C.green : C.line};background:{view === a.key ? C.green : C.card};color:{view === a.key ? C.onGreen : C.ink}"
              >
                {a.short}
              </button>
            {/each}
          </nav>
        {/if}
        {#if wd.saveState === "error"}
          <div class="sm:hidden text-xs text-center pb-2" style="color:{C.red};font-weight:700">{saveText}</div>
        {/if}
      </div>
    {/if}

    <div class="max-w-5xl mx-auto px-3 sm:px-4 {view === 'home' ? 'pt-4 sm:pt-8' : 'pt-4'}">
      {#key view}
      <div in:rise={{ y: 8, duration: 280 }}>
      {#if view === "home"}
        <!-- header: invitation card -->
        <div class="text-center px-4 py-5 sm:px-6 sm:py-7 relative overflow-hidden" style="background:{C.card};border:1px solid {C.line};border-radius:16px;isolation:isolate">
          <Sprig corner="bl" size={72} />
          <Sprig corner="br" size={72} />
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <Avatar person={me} size={32} />
              <div class="text-left min-w-0">
                <div class="text-sm font-semibold truncate">{me.name}</div>
                <div class="text-xs truncate" style="color:{C.muted}">{roleLabel(me)}</div>
              </div>
            </div>
            {#if !isPhone}
              <div class="flex gap-2 flex-shrink-0">
                <Btn kind="ghost" small onclick={toggleTheme}>{theme.mode === "dark" ? "☀️" : "🌙"}</Btn>
                <Btn kind="ghost" small onclick={onLogout}>{session.admin ? "Exit" : "Switch person"}</Btn>
              </div>
            {/if}
          </div>
          <div class="text-xs uppercase tracking-widest mt-3 mb-1" style="color:{C.gold}">❦ &nbsp;The Wedding of&nbsp; ❦</div>
          <input
            value={wd.data.settings.couple}
            oninput={(e) => up({ settings: { ...wd.data.settings, couple: e.target.value } })}
            placeholder="Your names here"
            disabled={!owner}
            aria-label="Couple's names"
            class="text-center w-full wb-serif"
            style="font-size:clamp(26px,7vw,32px);font-weight:600;border:none;background:transparent;color:{C.ink};outline:none;padding:0"
          />
          {#if daysLeft !== null}
            <div class="mt-2">
              <Pill tone={daysLeft >= 0 ? "gold" : "neutral"}>
                {daysLeft > 0 ? `${daysLeft} days to go` : daysLeft === 0 ? "It's today! 🎉" : "Married!"}
              </Pill>
            </div>
          {/if}
          <EventBar isCouple={owner} />
          <div class="text-xs mt-2" style="color:{wd.saveState === 'error' ? C.red : C.muted};font-weight:{wd.saveState === 'error' ? 700 : 400}">
            {wd.saveState === "saved" ? "Saved · shared with your team" : saveText}
          </div>
        </div>

        <h1 class="wb-serif mt-6 mb-3" style="font-size:clamp(26px,7vw,34px);font-weight:600;line-height:1.15">
          {greeting}, {me.name}
        </h1>
        {#if tileAreas.length === 0}
          <div class="text-sm" style="color:{C.muted}">You don't have access to anything yet. Ask one of the couple to set it up in People &amp; access.</div>
        {/if}
        <div class="grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr))">
          {#each tileAreas as a, i (a.key)}
            {@const edit = canEdit(me, a.key)}
            {@const st = tileStat[a.key] || ["", ""]}
            <button
              type="button"
              onclick={() => go(a.key)}
              in:rise|global={{ delay: 60 + i * 45 }}
              class="text-left flex flex-col gap-1"
              style="padding:clamp(12px,3.5vw,16px);border-radius:16px;border:1px solid {C.line};background:{C.card};color:{C.ink};cursor:pointer;min-width:0"
            >
              <span class="flex items-start justify-between gap-2 w-full">
                <span class="wb-serif" style="font-size:clamp(17px,4.6vw,21px);font-weight:600;line-height:1.15;min-width:0">{a.label}</span>
                <span class="text-xs font-semibold flex-shrink-0" style="padding:2px 9px;border-radius:999px;background:{edit ? C.greenSoft : C.goldSoft};color:{edit ? C.green : C.gold}">
                  {edit ? "Edit" : "View"}
                </span>
              </span>
              <span style="font-size:clamp(18px,5vw,22px);font-weight:600;color:{C.green};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">{st[0]}</span>
              <span class="text-xs" style="color:{C.muted}">{st[1]}{side && (a.key === "guests" || a.key === "gifts" || a.key === "dayof") ? ` · ${side}'s side` : ""}</span>
              {#if a.key === "palette"}
                {@const pal = (wd.data.palettes || []).find((x) => x.chosen) || (wd.data.palettes || [])[0]}
                {#if pal && pal.colors.length}
                  <span class="wb-tilestrip" aria-hidden="true">{#each pal.colors as c (c.id)}<span style="background:{c.hex}"></span>{/each}</span>
                {/if}
              {/if}
            </button>
          {/each}
        </div>

        {#if !isPhone && showOverview}
          <div class="mt-6"><Flourish /></div>
          <div class="mt-4">
            <Overview
              {stats}
              {side}
              showGuests={canView(me, "guests")}
              showMoney={canView(me, "budget")}
              showGifts={canView(me, "gifts")}
              setTab={(k) => go(k === "guests" ? "guests" : k)}
              canAddGuests={canEdit(me, "guests")}
            />
          </div>
        {/if}
      {:else if view === "overview"}
        <Overview
          {stats}
          {side}
          showGuests={canView(me, "guests")}
          showMoney={canView(me, "budget")}
          showGifts={canView(me, "gifts")}
          setTab={(k) => go(k === "guests" ? "guests" : k)}
          canAddGuests={canEdit(me, "guests")}
        />
      {:else if view === "settings"}
        <Settings {me} admin={!!session.admin} {wedding} {owner} menu={menuAreas} {go} {onLogout} />
      {:else if view === "guests"}
        <Guests {side} readonly={ro("guests")} showGifts={canView(me, "gifts")} />
      {:else if view === "catering"}
        <Catering readonly={ro("catering")} />
      {:else if view === "budget"}
        <Budget {stats} readonly={ro("budget")} />
      {:else if view === "palette"}
        <Palette readonly={ro("palette")} />
      {:else if view === "runsheet"}
        <RunSheet readonly={ro("runsheet")} />
      {:else if view === "todos"}
        <Todos readonly={ro("todos")} />
      {:else if view === "team"}
        <Team readonly={ro("team")} />
      {:else if view === "gifts"}
        <Gifts {side} readonly={ro("gifts")} />
      {:else if view === "dayof"}
        <DayOf {side} readonly={ro("dayof")} showGifts={canView(me, "gifts")} />
      {:else if view === "data"}
        <DataPanel readonly={ro("data")} />
      {:else if view === "people"}
        <People {me} {wedding} readonly={ro("people")} />
      {/if}
      </div>
      {/key}
      <!-- the couple's sign-off closes the home page only, not every area -->
      {#if view === "home"}<PageFooter couple={wd.data.settings.couple} date={weddingDate(wd.data)} />{/if}
      <DocViewer />
    </div>
    {#if isPhone}
    <nav class="wb-tabbar" aria-label="Main" style="background:{C.card};border-color:{C.line}">
      <div class="wb-tabbar-in" style="grid-template-columns:repeat({tabs.length},minmax(0,1fr))">
        {#each tabs as t (t.key)}
          {@const on = activeTab === t.key}
          <button type="button" onclick={() => go(t.key)} aria-current={on ? "page" : undefined} style="color:{on ? C.green : C.muted}">
            <span class="wb-tabicon" style="background:{on ? C.greenSoft : 'transparent'}">{t.icon}</span>
            <span class="wb-tablabel" style="font-weight:{on ? 700 : 500}">{t.label}</span>
          </button>
        {/each}
      </div>
    </nav>
    {/if}
  </div>
{/if}
