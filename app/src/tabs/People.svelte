<script>
  import { reveal } from "../lib/motion.js";
  // People & access (owners): add people by invite link, set what each can open,
  // resend invites, reset PINs, remove people. One card per person so it works
  // the same on a phone as on a laptop.
  import { C } from "../stores/theme.svelte.js";
  import { wd } from "../stores/wedding.svelte.js";
  import { pd, changePeople, updatePerson } from "../stores/people.svelte.js";
  import {
    AREAS,
    TEMPLATES,
    TEMPLATE_KEYS,
    SIDED_AREAS,
    INVITE_DAYS,
    newPerson,
    makeInvite,
    joinLink,
    roleLabel,
    isOwner,
    inviteExpired,
    levelOf,
    withAllAreas,
  } from "../lib/access.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Avatar from "../components/Avatar.svelte";

  let { me, wedding, readonly = false } = $props();

  let adding = $state(false);
  let form = $state({ name: "", template: "coordinator", scope: "both" });
  let link = $state(null); // { personId, name, url, kind } for the card just made
  let copied = $state(false);
  let openId = $state(null); // person card whose access details are expanded
  let confirmRemove = $state(null);
  let err = $state("");
  let busy = $state(false);

  const people = $derived(pd.people);
  const owners = $derived(people.filter((p) => isOwner(p) && p.status === "active"));
  const lastOwner = (p) => isOwner(p) && owners.length <= 1 && owners[0] && owners[0].id === p.id;
  const couple = $derived((wd.data && wd.data.settings.couple) || "the couple");

  function statusOf(p) {
    if (p.status === "pending") {
      if (inviteExpired(p)) return { text: "Invite expired", tone: C.red };
      const days = Math.max(1, Math.ceil((p.invite.expiresAt - Date.now()) / 86400000));
      return { text: `Invite pending · expires in ${days} day${days === 1 ? "" : "s"}`, tone: C.gold };
    }
    if (p.invite && !inviteExpired(p)) return { text: "PIN reset link sent", tone: C.gold };
    if (p.pin && p.pin.kind === "legacy") return { text: "Old passcode, switches to a PIN at next sign-in", tone: C.muted };
    return { text: "PIN set", tone: C.muted };
  }

  async function run(fn) {
    busy = true;
    err = "";
    try {
      await fn();
    } catch (e) {
      err = "Couldn't save that change. Check your connection and try again.";
    }
    busy = false;
  }

  async function issueLink(p, kind) {
    const { token, invite } = await makeInvite(kind, me.name);
    await updatePerson(p.id, { invite });
    link = { personId: p.id, name: p.name, url: joinLink(wedding, token), kind };
    copied = false;
  }

  const create = () =>
    run(async () => {
      const name = form.name.trim();
      if (!name) return (err = "Enter their name.");
      if (people.some((p) => p.name.trim().toLowerCase() === name.toLowerCase()))
        return (err = `There's already someone called ${name}. Add a surname or nickname so the sign-in screen can tell them apart.`);
      const p = newPerson(form);
      await changePeople((list) => [...list, p]);
      await issueLink(p, "invite");
      adding = false;
      form = { name: "", template: form.template, scope: "both" };
    });

  const setTemplate = (p, t, el) =>
    run(async () => {
      if (lastOwner(p) && t !== "owner") {
        if (el) el.value = "owner"; // put the dropdown back, the change was refused
        return (err = `${p.name} is the only owner. Make someone else an owner first.`);
      }
      await updatePerson(p.id, t === "custom" ? { template: "custom" } : { template: t, perms: { ...TEMPLATES[t].perms } });
    });

  const setLevel = (p, area, level) =>
    run(async () => {
      if (area === "people" && level !== "edit" && lastOwner(p))
        return (err = `${p.name} is the only owner. Make someone else an owner first.`);
      await updatePerson(p.id, (cur) => ({ template: "custom", perms: { ...withAllAreas(cur).perms, [area]: level } }));
    });

  const rename = (p, name) =>
    run(async () => {
      const n = name.trim();
      if (!n || n === p.name) return;
      await updatePerson(p.id, { name: n });
    });

  const remove = (p) =>
    run(async () => {
      if (p.id === me.id) return (err = "You can't remove yourself.");
      if (lastOwner(p)) return (err = `${p.name} is the only owner and can't be removed.`);
      await changePeople((list) => list.filter((x) => x.id !== p.id));
      if (link && link.personId === p.id) link = null;
      confirmRemove = null;
    });

  const message = $derived(
    link
      ? link.kind === "reset"
        ? `Hi ${link.name}, here's your link to reset your Wedding Book PIN for ${couple}'s wedding. It works once, for ${INVITE_DAYS} days:\n${link.url}`
        : `Hi ${link.name}, you've been added to ${couple}'s Wedding Book. Open this link to choose your PIN. It works once, for ${INVITE_DAYS} days:\n${link.url}`
      : ""
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url);
      copied = true;
    } catch (e) {
      copied = false;
      err = "Couldn't copy automatically. Press and hold the link to copy it.";
    }
  }
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  async function share() {
    try {
      await navigator.share({ title: "Wedding Book", text: message });
    } catch (e) {}
  }

  const levelTone = (lv) =>
    lv === "edit"
      ? `background:${C.greenSoft};color:${C.green};border-color:${C.green}`
      : lv === "view"
        ? `background:${C.goldSoft};color:${C.gold};border-color:${C.gold}`
        : `background:${C.card};color:${C.muted};border-color:${C.line}`;
  const summary = (p) => {
    const on = AREAS.filter((a) => levelOf(p, a.key) !== "none");
    if (on.length === AREAS.length && AREAS.every((a) => levelOf(p, a.key) === "edit")) return "Everything";
    return on.map((a) => a.short + (levelOf(p, a.key) === "view" ? " (view)" : "")).join(" · ") || "Nothing yet";
  };
</script>

<div class="grid grid-cols-1 gap-4">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <p class="text-sm" style="color:{C.muted};max-width:620px;margin:0">
      Invite people with a one-time link, then choose what each person can open. Changes apply straight away on their
      devices.
    </p>
    {#if !adding && !readonly}
      <Btn
        onclick={() => {
          adding = true;
          link = null;
          err = "";
        }}>＋ Add person</Btn
      >
    {/if}
  </div>

  {#if adding}
  <div transition:reveal>
    <Card style="border:1px dashed {C.gold}">
      <div class="wb-serif mb-3" style="font-size:20px;font-weight:600">Add a person</div>
      <div class="grid grid-cols-1 gap-3" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Name</span>
          <input class="wb-input" bind:value={form.name} placeholder="e.g. Mei" onkeydown={(e) => e.key === "Enter" && create()} />
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Access</span>
          <select class="wb-input" bind:value={form.template}>
            {#each TEMPLATE_KEYS as t (t)}<option value={t}>{TEMPLATES[t].label}</option>{/each}
          </select>
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Side</span>
          <select class="wb-input" bind:value={form.scope}>
            <option value="both">Both sides</option>
            <option value="bride">Bride's side</option>
            <option value="groom">Groom's side</option>
          </select>
        </label>
      </div>
      <div class="text-xs mt-2" style="color:{C.muted}">
        {TEMPLATES[form.template].label}: {summary({ perms: TEMPLATES[form.template].perms })}. You can fine-tune it after.
      </div>
      <div class="flex gap-2 mt-3 flex-wrap">
        <Btn onclick={create} disabled={busy || !form.name.trim()}>{busy ? "Creating…" : "Create invite link"}</Btn>
        <Btn kind="ghost" onclick={() => ((adding = false), (err = ""))}>Cancel</Btn>
      </div>
    </Card>
  </div>
  {/if}

  {#if err}<div class="text-sm" role="alert" style="color:{C.red}">{err}</div>{/if}

  {#if link}
    <Card style="background:{C.greenSoft};border-color:{C.green}">
      <div class="wb-serif" style="font-size:22px;font-weight:600">
        {link.kind === "reset" ? `PIN reset link for ${link.name}` : `Invite ready for ${link.name}`}
      </div>
      <p class="text-sm mt-1 mb-3" style="color:{C.ink}">
        Send it to {link.name} only. It works once and expires in {INVITE_DAYS} days. They choose their own PIN; nobody else
        sees it. This is the only time the link is shown.
      </p>
      <div class="text-sm p-3 mb-3" style="background:{C.card};border:1px solid {C.line};border-radius:10px;overflow-wrap:anywhere;font-family:ui-monospace,monospace">
        {link.url}
      </div>
      <div class="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noopener"
          style="display:inline-flex;align-items:center;padding:9px 16px;min-height:40px;border-radius:8px;background:{C.waBtn};color:#fff;font-weight:600;font-size:14px;text-decoration:none"
        >
          💬 Send on WhatsApp
        </a>
        {#if canShare}<Btn kind="ghost" onclick={share}>Share…</Btn>{/if}
        <Btn kind="ghost" onclick={copy}>{copied ? "✓ Copied" : "Copy link"}</Btn>
        <Btn kind="ghost" onclick={() => (link = null)}>Done</Btn>
      </div>
    </Card>
  {/if}

  <fieldset class="wb-fs" disabled={readonly}>
  <div class="grid grid-cols-1 gap-4">
  {#each people as p (p.id)}
    {@const st = statusOf(p)}
    {@const open = openId === p.id}
    <Card style="padding:14px">
      <div class="flex items-start gap-3">
        <Avatar person={p} size={44} />
        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-x-2">
            <input
              class="wb-inline-edit font-semibold"
              style="font-size:16px;max-width:100%;width:{Math.max(6, p.name.length + 2)}ch"
              value={p.name}
              aria-label="Name"
              onchange={(e) => rename(p, e.target.value)}
            />
            {#if p.id === me.id}<span class="text-xs" style="color:{C.muted}">(you)</span>{/if}
          </div>
          <div class="text-xs mt-1" style="color:{st.tone}">{st.text}</div>
          <div class="text-xs mt-1" style="color:{C.muted}">{roleLabel(p)} · {summary(p)}</div>
        </div>
      </div>

      <div class="grid gap-2 mt-3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Access</span>
          <select class="wb-input" value={TEMPLATES[p.template] ? p.template : "custom"} onchange={(e) => setTemplate(p, e.target.value, e.target)} disabled={busy}>
            {#each TEMPLATE_KEYS as t (t)}<option value={t}>{TEMPLATES[t].label}</option>{/each}
            <option value="custom">Custom</option>
          </select>
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-xs uppercase tracking-wider" style="color:{C.muted}">Side</span>
          <select class="wb-input" value={p.scope || "both"} onchange={(e) => run(() => updatePerson(p.id, { scope: e.target.value }))} disabled={busy}>
            <option value="both">Both sides</option>
            <option value="bride">Bride's side</option>
            <option value="groom">Groom's side</option>
          </select>
        </label>
      </div>

      <div class="flex flex-wrap gap-2 mt-3">
        <Btn kind="ghost" small onclick={() => (openId = open ? null : p.id)}>{open ? "Hide details" : "Fine-tune access"}</Btn>
        {#if p.status === "pending"}
          <Btn kind="ghost" small onclick={() => run(() => issueLink(p, "invite"))} disabled={busy}>New invite link</Btn>
        {:else if p.id !== me.id}
          <Btn kind="ghost" small onclick={() => run(() => issueLink(p, "reset"))} disabled={busy}>Reset PIN</Btn>
        {/if}
        {#if p.id !== me.id && !lastOwner(p)}
          <Btn kind="danger" small onclick={() => (confirmRemove = confirmRemove === p.id ? null : p.id)}>Remove</Btn>
        {/if}
      </div>

      {#if confirmRemove === p.id}
        <div class="p-3 mt-3" style="background:{C.redSoft};border:1px solid {C.red};border-radius:10px">
          <div class="text-sm font-semibold" style="color:{C.red}">Remove {p.name}?</div>
          <div class="text-xs mt-1" style="color:{C.ink}">They're signed out on every device and their invite link stops working. Wedding data isn't touched.</div>
          <div class="flex gap-2 mt-2">
            <Btn small onclick={() => remove(p)} disabled={busy}>Yes, remove</Btn>
            <Btn kind="ghost" small onclick={() => (confirmRemove = null)}>Cancel</Btn>
          </div>
        </div>
      {/if}

      {#if open}
        <div class="grid gap-2 mt-3" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,230px),1fr))">
          {#each AREAS as a (a.key)}
            {@const lv = levelOf(p, a.key)}
            <div class="flex items-center justify-between gap-2 p-2" style="background:{C.soft};border:1px solid {C.line};border-radius:10px">
              <span class="text-sm min-w-0">
                {a.label}
                {#if SIDED_AREAS.includes(a.key) && p.scope !== "both" && lv !== "none"}
                  <span class="text-xs" style="color:{C.muted}">({p.scope}'s side)</span>
                {/if}
              </span>
              <div class="flex flex-shrink-0" role="radiogroup" aria-label="{a.label} access for {p.name}">
                {#each [["none", "None"], ["view", "View"], ["edit", "Edit"]] as [k, label], i (k)}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={lv === k}
                    disabled={busy}
                    onclick={() => lv !== k && setLevel(p, a.key, k)}
                    style="padding:6px 9px;min-height:34px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid;{lv === k ? levelTone(k) : `background:${C.card};color:${C.muted};border-color:${C.line}`};border-radius:{i === 0 ? '8px 0 0 8px' : i === 2 ? '0 8px 8px 0' : '0'};margin-left:{i ? '-1px' : '0'}"
                  >
                    {label}
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </Card>
  {/each}
  </div>
  </fieldset>

  <p class="text-xs" style="color:{C.muted}">
    Access controls what each person sees and can change in the app. Anyone with the wedding code could still read the
    shared data with technical tools, so keep the code within the family.
  </p>
</div>
