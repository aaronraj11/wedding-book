<script>
  import Branch from "./Branch.svelte";
  import GuestLeaf from "./GuestLeaf.svelte";
  import { C } from "../../stores/theme.svelte.js";
  import { branchStats, collectGuests } from "../../lib/stats.js";
  import { reveal } from "../../lib/motion.js";

  let { name, node, path, depth, isOpen, toggle, narrowing, openId, openGuest, card, summary = null, leafRight = null, leafDot = null } = $props();

  const all = $derived(collectGuests(node));
  const st = $derived(branchStats(all));
  const yes = $derived(all.filter((g) => g.rsvp === "yes").length);
  const no = $derived(all.filter((g) => g.rsvp === "no").length);
  // open by default only while searching/filtering, or when it holds the open card
  const dflt = $derived(narrowing || all.some((g) => g.id === openId));
  const open = $derived(isOpen(path, dflt));
  const subBranches = $derived(Object.entries(node.children).sort((a, b) => a[0].localeCompare(b[0])));
</script>

<div style="margin-left:{depth ? 12 : 0}px;{depth ? `border-left:2px solid ${C.line};padding-left:8px` : ''}">
  <button
    class="w-full flex items-center gap-2 text-left wb-branch"
    onclick={() => toggle(path, dflt)}
    aria-expanded={open}
    style="color:{C.ink};border-color:{C.line}"
  >
    <span class="flex-1 min-w-0">
      <span class="block font-semibold" style="font-size:15px;overflow-wrap:anywhere">{name}</span>
      <span class="block text-xs" style="color:{C.muted}">
        {#if summary}{summary(all, false)}{:else}{st.invites} invite{st.invites === 1 ? "" : "s"} · {st.pax} pax{st.babies > 0 ? ` · ${st.babies} 👶` : ""}{yes ? ` · ${yes} attending` : ""}{/if}
      </span>
      <!-- reply progress: attending / declined / waiting -->
      {#if !summary}
      <span class="wb-rsvpbar" style="background:{C.line}" aria-hidden="true">
        <span style="width:{(yes / st.invites) * 100}%;background:{C.green}"></span><span style="width:{(no / st.invites) * 100}%;background:{C.red}"></span>
      </span>
      {/if}
    </span>
    <span class="wb-caret" class:open style="color:{C.muted}">›</span>
  </button>
  {#if open}
    <div class="pb-1" transition:reveal={{ duration: 240 }}>
      {#each subBranches as [n, child] (n)}
        <Branch name={n} node={child} path={`${path}/${n}`} depth={depth + 1} {isOpen} {toggle} {narrowing} {openId} {openGuest} {card} {summary} {leafRight} {leafDot} />
      {/each}
      {#each node.guests as g (g.id)}
        <GuestLeaf {g} open={openId === g.id} onToggle={() => openGuest(g.id)} {card} indent={depth ? 12 : 0} {leafRight} {leafDot} />
      {/each}
    </div>
  {/if}
</div>
