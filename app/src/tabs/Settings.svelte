<script>
  // ⚙️ settings: who's signed in, light/dark, the admin areas (people, data) and sign-out
  import { C, theme, toggleTheme } from "../stores/theme.svelte.js";
  import { roleLabel } from "../lib/access.js";
  import Avatar from "../components/Avatar.svelte";
  import Card from "../components/Card.svelte";
  import Btn from "../components/Btn.svelte";

  let { me, admin = false, wedding = "", owner = false, menu = [], go, onLogout } = $props();

  const ICON = { people: "👥", data: "🗄️" };
  const SUB = { people: "Who can open what, invites and PINs", data: "Backup, Excel export and import, gift QR codes" };
</script>

<div class="grid grid-cols-1 gap-4" style="max-width:560px">
  <Card>
    <div class="flex items-center gap-3">
      <Avatar person={me} size={44} />
      <div class="flex-1 min-w-0">
        <div class="font-semibold truncate" style="font-size:16px">{me.name}</div>
        <div class="text-xs truncate" style="color:{C.muted}">{roleLabel(me)}</div>
      </div>
      <Btn kind="ghost" small onclick={onLogout}>{admin ? "Exit" : "Switch person"}</Btn>
    </div>
  </Card>

  <Card>
    <div class="flex items-center gap-3">
      <div class="flex-1">
        <div class="font-semibold text-sm">Appearance</div>
        <div class="text-xs" style="color:{C.muted}">Saved on this device</div>
      </div>
      <div class="wb-seg" role="radiogroup" aria-label="Appearance" style="border-color:{C.line}">
        {#each [["light", "☀️ Light"], ["dark", "🌙 Dark"]] as [k, label] (k)}
          <button
            role="radio"
            aria-checked={theme.mode === k}
            onclick={() => theme.mode !== k && toggleTheme()}
            style="background:{theme.mode === k ? C.green : 'transparent'};color:{theme.mode === k ? C.onGreen : C.muted}"
          >{label}</button>
        {/each}
      </div>
    </div>
  </Card>

  {#if menu.length}
    <Card style="padding:4px 14px">
      <div class="wb-menu">
        {#each menu as a (a.key)}
          <button onclick={() => go(a.key)} style="border-color:{C.line};color:{C.ink}">
            <span style="font-size:20px">{ICON[a.key] || "•"}</span>
            <span class="flex-1 min-w-0">
              <span class="block font-semibold text-sm">{a.label}</span>
              <span class="block text-xs" style="color:{C.muted}">{SUB[a.key] || ""}</span>
            </span>
            <span class="wb-caret" style="color:{C.muted}">›</span>
          </button>
        {/each}
      </div>
    </Card>
  {/if}

  {#if owner && wedding}
    <div class="text-xs text-center" style="color:{C.muted}">Wedding code: <b style="color:{C.ink};letter-spacing:1px">{wedding}</b></div>
  {/if}
</div>
