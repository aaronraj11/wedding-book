<script>
  // opened from an invite or PIN-reset link (?w=<code>&join=<token>):
  // welcome -> choose PIN -> confirm -> signed in. The link works once.
  import Petals from "../components/Petals.svelte";
  import SideDecor from "../components/SideDecor.svelte";
  import { C } from "../stores/theme.svelte.js";
  import { pd, startPeople, changePeople } from "../stores/people.svelte.js";
  import { AREAS, levelOf, roleLabel, makePin, sha256, inviteExpired } from "../lib/access.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Avatar from "../components/Avatar.svelte";
  import PinPad from "../components/PinPad.svelte";

  let { wedding, token, onJoined, onCancel } = $props();

  let tokenHash = $state(null);
  let stage = $state("welcome"); // welcome | newpin | confirm
  let firstPin = $state("");
  let err = $state("");
  let busy = $state(false);

  $effect(() => {
    startPeople(wedding);
    sha256(token).then((h) => (tokenHash = h));
  });

  const person = $derived(tokenHash ? pd.people.find((p) => p.invite && p.invite.tokenHash === tokenHash) || null : null);
  const checking = $derived(!pd.loaded || !tokenHash);
  const valid = $derived(!!person && !inviteExpired(person));
  const isReset = $derived(!!person && person.invite && person.invite.kind === "reset");
  const areas = $derived(person ? AREAS.filter((a) => levelOf(person, a.key) !== "none") : []);

  function choose(pin) {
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
    save(pin);
  }

  async function save(pin) {
    busy = true;
    err = "";
    const id = person.id;
    try {
      const hashed = await makePin(pin);
      let used = false;
      await changePeople((list) => {
        used = false; // the callback reruns if the transaction retries
        return list.map((p) => {
          // re-check against the latest copy: the link may have just been used or replaced
          if (p.id !== id || !p.invite || p.invite.tokenHash !== tokenHash || p.invite.expiresAt < Date.now()) return p;
          used = true;
          return { ...p, pin: hashed, status: "active", invite: null };
        });
      });
      if (!used) throw new Error("link no longer valid");
      onJoined(id);
    } catch (e) {
      err = "This link has just been used or replaced. Ask for a new one.";
      stage = "welcome";
    }
    busy = false;
  }
</script>

<div class="min-h-screen flex justify-center px-4 py-10" style="background:{C.ivory};color:{C.ink};isolation:isolate">
  <Petals />
  <SideDecor />
  <div class="w-full flex flex-col items-center gap-4 text-center" style="max-width:440px">
    <div class="text-xs uppercase tracking-widest font-semibold" style="color:{C.gold}">Wedding Book</div>
    {#if checking}
      <div class="py-16" style="color:{C.muted}">Opening your invite…</div>
    {:else if !valid}
      <Card style="padding:24px;width:100%">
        <h1 class="wb-serif" style="margin:0;font-size:30px;font-weight:600">This link has expired or been used</h1>
        <p class="text-sm mt-2" style="color:{C.muted}">
          Invite and PIN reset links work once and last {person ? "7 days" : "a week"}. Ask one of the couple for a fresh one
          from People &amp; access.
        </p>
        <div class="mt-4"><Btn kind="ghost" onclick={onCancel}>Go to sign-in</Btn></div>
      </Card>
    {:else}
      <Avatar {person} size={80} />
      {#if stage === "welcome"}
        <h1 class="wb-serif" style="margin:0;font-size:clamp(32px,9vw,42px);font-weight:600;line-height:1.1">
          {isReset ? `Reset your PIN, ${person.name}` : `Welcome, ${person.name}`}
        </h1>
        {#if isReset}
          <p class="text-base" style="color:{C.muted}">Choose a new 4-digit PIN. Your old one stops working once you do.</p>
        {:else}
          <p class="text-base" style="color:{C.muted}">
            {person.invite.by ? `${person.invite.by} added you` : "You've been added"} to help plan this wedding as
            <b style="color:{C.ink}">{roleLabel(person)}</b>. You'll be able to open:
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            {#each areas as a (a.key)}
              {@const edit = levelOf(person, a.key) === "edit"}
              <span
                class="text-sm font-semibold"
                style="padding:6px 12px;border-radius:999px;background:{edit ? C.greenSoft : C.goldSoft};color:{edit ? C.green : C.gold}"
              >
                {a.label} · {edit ? "can edit" : "view only"}
              </span>
            {/each}
          </div>
        {/if}
        {#if err}<div class="text-sm" role="alert" style="color:{C.red}">{err}</div>{/if}
        <button
          type="button"
          onclick={() => (stage = "newpin")}
          style="margin-top:8px;padding:14px 28px;min-height:48px;border-radius:999px;border:none;background:{C.green};color:{C.onGreen};font-size:16px;font-weight:600;cursor:pointer"
        >
          Choose my PIN
        </button>
      {:else}
        <h1 class="wb-serif" style="margin:0;font-size:34px;font-weight:600">
          {stage === "confirm" ? "Enter it once more" : "Choose a 4-digit PIN"}
        </h1>
        <p class="text-sm" style="color:{C.muted}">
          {stage === "confirm" ? "Just to be sure you typed what you meant" : "You'll use it to sign in on any device."}
        </p>
        <PinPad onComplete={choose} disabled={busy} label={stage === "confirm" ? "Confirm PIN" : "New PIN"} />
        {#if err}<div class="text-sm" role="alert" style="color:{C.red}">{err}</div>{/if}
        {#if busy}<div class="text-xs" style="color:{C.muted}">Saving…</div>{/if}
      {/if}
    {/if}
  </div>
</div>
