<script>
  // sign-in: "Who's planning today?" -> tap your name -> PIN.
  // Also: first-owner setup for a wedding with nobody in it yet, and the one-time
  // switch from an old role passcode to a 4-digit PIN for migrated people.
  import Petals from "../components/Petals.svelte";
  import SideDecor from "../components/SideDecor.svelte";
  import { C, theme, toggleTheme } from "../stores/theme.svelte.js";
  import { pd, startPeople, changePeople, updatePerson } from "../stores/people.svelte.js";
  import { rise } from "../lib/motion.js";
  import { checkPin, makePin, needsNewPin, roleLabel, TEMPLATES, isPin } from "../lib/access.js";
  import { uid } from "../lib/utils.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Avatar from "../components/Avatar.svelte";
  import PinPad from "../components/PinPad.svelte";

  let { onLogin, onSwitch, wedding } = $props();

  $effect(() => {
    startPeople(wedding);
  });

  const active = $derived(pd.people.filter((p) => p.status === "active"));
  const needsSetup = $derived(pd.loaded && !pd.error && active.length === 0);

  let picked = $state(null); // person id
  let stage = $state("pin"); // pin | legacy | newpin | confirm
  let firstPin = $state("");
  let oldCode = $state("");
  let err = $state("");
  let busy = $state(false);
  let fails = $state(0);
  let lockedUntil = $state(0);
  let now = $state(Date.now());

  const person = $derived(active.find((p) => p.id === picked) || null);
  const locked = $derived(lockedUntil > now);

  // tick while locked out so the countdown and unlock happen on their own
  $effect(() => {
    if (!locked) return;
    const t = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(t);
  });

  function pick(p) {
    picked = p.id;
    stage = needsNewPin(p) ? "legacy" : "pin";
    err = "";
    oldCode = "";
    firstPin = "";
  }
  function back() {
    picked = null;
    err = "";
  }

  function failed(msg) {
    fails += 1;
    if (fails >= 5) {
      lockedUntil = Date.now() + 30000;
      now = Date.now();
      fails = 0;
      err = "Too many tries. Wait 30 seconds, then try again.";
    } else err = msg;
  }

  async function enterPin(pin) {
    if (!person || locked) return;
    busy = true;
    err = "";
    const ok = await checkPin(person, pin);
    busy = false;
    if (ok) {
      fails = 0;
      onLogin(person.id);
    } else failed("That PIN isn't right. Try again.");
  }

  async function enterOldCode() {
    if (!person || locked || !oldCode) return;
    busy = true;
    err = "";
    const ok = await checkPin(person, oldCode);
    busy = false;
    if (ok) {
      fails = 0;
      stage = "newpin";
    } else failed("That passcode isn't right. Try again.");
  }

  function choosePin(pin) {
    if (stage === "newpin") {
      firstPin = pin;
      stage = "confirm";
      err = "";
      return;
    }
    if (pin !== firstPin) {
      firstPin = "";
      stage = "newpin";
      err = "Those didn't match. Choose your PIN again.";
      return;
    }
    savePin(pin);
  }

  async function savePin(pin) {
    busy = true;
    try {
      const hashed = await makePin(pin);
      if (needsSetup) {
        const id = "p-" + uid();
        const name = setupName.trim();
        await changePeople((list) => {
          // someone may have finished setup a moment ago on another phone
          if (list.some((p) => p.status === "active")) throw new Error("already set up");
          return [
            ...list,
            { id, name, template: "owner", scope: "both", perms: { ...TEMPLATES.owner.perms }, status: "active", pin: hashed, invite: null, createdAt: Date.now() },
          ];
        });
        onLogin(id);
      } else {
        await updatePerson(person.id, { pin: hashed });
        onLogin(person.id);
      }
    } catch (e) {
      if (e && e.message === "already set up") {
        err = "Someone has just set this wedding up. Pick your name, or ask them to invite you.";
        setupStarted = false;
        stage = "pin";
      } else {
        err = "Couldn't save your PIN. Check your connection and try again.";
        stage = "newpin";
      }
    }
    busy = false;
  }

  // ---- first-owner setup ----
  let setupName = $state("");
  let setupStarted = $state(false);
  function startSetup() {
    if (!setupName.trim()) return (err = "Enter your name first.");
    err = "";
    setupStarted = true;
    stage = "newpin";
  }

  const pinTitle = $derived(
    stage === "confirm" ? "Enter it once more" : stage === "newpin" ? "Choose a 4-digit PIN" : `Hi ${person ? person.name : ""}`
  );
</script>

<div class="min-h-screen flex justify-center px-4 py-8" style="background:{C.ivory};color:{C.ink};isolation:isolate">
  <Petals />
  <SideDecor />
  <div class="w-full" style="max-width:880px">
    <div class="flex items-center justify-between gap-2 mb-6">
      <div class="min-w-0">
        <div class="text-xs uppercase tracking-widest font-semibold" style="color:{C.gold}">Wedding Book</div>
        <div class="wb-serif truncate" style="font-size:22px;font-weight:600">{wedding}</div>
      </div>
      <Btn kind="ghost" small onclick={toggleTheme}>{theme.mode === "dark" ? "☀️ Light" : "🌙 Dark"}</Btn>
    </div>

    {#if !pd.loaded}
      <div class="text-center py-16" style="color:{C.muted}">Checking who's at the door…</div>
    {:else if pd.error}
      <Card><span style="color:{C.red}">{pd.error}</span></Card>
    {:else if needsSetup && !setupStarted}
      <Card style="max-width:460px;margin:0 auto;padding:24px">
        <h1 class="wb-serif" style="margin:0;font-size:32px;font-weight:600">Set up your wedding book</h1>
        <p class="text-sm mt-2 mb-4" style="color:{C.muted}">
          Nobody has joined this wedding yet. You'll be its first owner, and can invite everyone else from People &amp; access.
        </p>
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Your name</span>
          <input class="wb-input" bind:value={setupName} placeholder="e.g. Joan" onkeydown={(e) => e.key === "Enter" && startSetup()} />
        </label>
        {#if err}<div class="text-sm mt-2" style="color:{C.red}">{err}</div>{/if}
        <div class="mt-4 flex gap-2 flex-wrap">
          <Btn onclick={startSetup}>Continue</Btn>
          <Btn kind="ghost" onclick={onSwitch}>Use a different wedding code</Btn>
        </div>
      </Card>
    {:else if !person && !needsSetup}
      <div class="text-center">
        <h1 class="wb-serif" style="margin:0;font-size:clamp(32px,8vw,48px);font-weight:600;line-height:1.1">Who's planning today?</h1>
        <p class="text-sm mt-2 mb-6" style="color:{C.muted}">Tap your name, then enter your PIN.</p>
        {#if err && !picked}<p class="text-sm -mt-3 mb-4" style="color:{C.red}">{err}</p>{/if}
      </div>
      <!-- one slim row per person; everyone fits on a phone screen -->
      <div class="wb-wholist mx-auto" style="border-color:{C.line};background:{C.card}">
        {#each active as p, i (p.id)}
          <button type="button" onclick={() => pick(p)} class="wb-whorow" in:rise|global={{ delay: 40 + i * 40 }} style="color:{C.ink};border-color:{C.line}">
            <Avatar person={p} size={44} />
            <span class="flex-1 min-w-0 text-left">
              <span class="block font-semibold" style="font-size:16px;overflow-wrap:anywhere">{p.name}</span>
              <span class="block text-xs" style="color:{C.muted}">{roleLabel(p)}</span>
            </span>
            <span class="wb-caret" style="color:{C.muted}">›</span>
          </button>
        {/each}
      </div>
      <p class="text-xs text-center mt-6" style="color:{C.muted}">
        Not listed? Ask one of the couple to invite you from People &amp; access.
        <button type="button" onclick={onSwitch} style="background:none;border:none;color:{C.gold};text-decoration:underline;cursor:pointer;font-size:12px;padding:4px">Different wedding?</button>
      </p>
    {:else}
      <div class="flex flex-col items-center gap-4 text-center" style="max-width:360px;margin:0 auto">
        {#if person}<Avatar {person} size={76} />{/if}
        <h1 class="wb-serif" style="margin:0;font-size:34px;font-weight:600;line-height:1.1">{pinTitle}</h1>
        {#if stage === "legacy"}
          <p class="text-sm" style="color:{C.muted}">
            Sign-in now uses a 4-digit PIN. Enter your old passcode one last time, then choose your PIN.
          </p>
          <input
            class="wb-input"
            type="password"
            autocomplete="current-password"
            placeholder="Old passcode"
            bind:value={oldCode}
            onkeydown={(e) => e.key === "Enter" && enterOldCode()}
            disabled={locked}
            style="max-width:280px;text-align:center"
          />
          <Btn onclick={enterOldCode} disabled={busy || locked || !oldCode}>{busy ? "Checking…" : "Continue"}</Btn>
        {:else}
          <p class="text-sm" style="color:{C.muted}">
            {stage === "pin"
              ? "Enter your PIN"
              : stage === "newpin"
                ? "You'll use it to sign in on any device. Avoid 1234 or your birthday."
                : "Just to be sure you typed what you meant"}
          </p>
          <PinPad
            onComplete={stage === "pin" ? enterPin : (p) => (isPin(p) ? choosePin(p) : null)}
            disabled={busy || locked}
            label={stage === "pin" ? "PIN" : "New PIN"}
          />
        {/if}
        {#if err}
          <div class="text-sm" role="alert" style="color:{C.red}">
            {locked ? `Too many tries. Try again in ${Math.ceil((lockedUntil - now) / 1000)}s.` : err}
          </div>
        {/if}
        {#if busy && stage === "pin"}<div class="text-xs" style="color:{C.muted}">Checking…</div>{/if}
        {#if stage === "pin" || stage === "legacy"}
          <div class="text-xs" style="color:{C.muted}">Forgot it? Ask one of the couple to send you a PIN reset link.</div>
        {/if}
        <button
          type="button"
          onclick={() => (needsSetup ? ((setupStarted = false), (stage = "pin")) : back())}
          style="background:none;border:none;color:{C.gold};text-decoration:underline;cursor:pointer;font-size:14px;min-height:44px"
        >
          {needsSetup ? "Back" : `Not ${person ? person.name : "you"}?`}
        </button>
      </div>
    {/if}
  </div>
</div>
