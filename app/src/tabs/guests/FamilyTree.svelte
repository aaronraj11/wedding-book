<script>
  // guest finder: side → group branches (collapsed, with counts) → guests.
  // Tap a guest to open their full card in place. While searching or
  // filtering, every branch with a match opens so you see where they sit.
  import { C } from "../../stores/theme.svelte.js";
  import { branchStats, buildGroupTree, collectGuests } from "../../lib/stats.js";
  import Branch from "./Branch.svelte";

  // summary/leafRight/leafDot let other pages (Gifts) reuse the same tree with
  // their own numbers; defaults are the guest-list ones
  // resetKey: changes when the search or filters change (not when a guest is
  // added, removed or drops out of a filter, which shouldn't fold the tree)
  let { pool, side, narrowing = false, resetKey = "", card, summary = null, leafRight = null, leafDot = null } = $props();

  let expanded = $state({}); // path → true/false (explicit choice beats the default)
  let openId = $state(null); // guest whose card is open
  const isOpen = (path, dflt) => (path in expanded ? expanded[path] : dflt);
  const toggle = (path, dflt) => (expanded[path] = !isOpen(path, dflt));
  const openGuest = (id) => (openId = openId === id ? null : id);

  // a new search/filter resets manual open/close so matches are visible
  $effect(() => {
    narrowing;
    resetKey;
    expanded = {};
  });

  const sides = $derived(side ? [side] : ["bride", "groom"].filter((s) => pool.some((g) => g.side === s)));
</script>

<div class="grid grid-cols-1 gap-3">
  {#each sides as s (s)}
    {@const sideGuests = pool.filter((g) => g.side === s)}
    {@const tree = buildGroupTree(sideGuests)}
    {@const st = branchStats(sideGuests)}
    {@const tone = s === "bride" ? C.gold : C.green}
    {@const toneSoft = s === "bride" ? C.goldSoft : C.greenSoft}
    {@const sideOpen = isOpen(s, true)}
    <section style="border:1px solid {C.line};border-radius:16px;background:{C.card};overflow:hidden">
      <button
        class="w-full flex items-center gap-2 text-left"
        onclick={() => toggle(s, true)}
        aria-expanded={sideOpen}
        style="padding:12px 14px;background:{toneSoft};border:0;cursor:pointer;color:{tone}"
      >
        <span class="font-semibold flex-1">{s === "bride" ? "🌸 Bride's side" : "🤵 Groom's side"}</span>
        <span class="text-xs" style="color:{C.muted}">{summary ? summary(sideGuests, true) : `${st.invites} invite${st.invites === 1 ? "" : "s"} · ${st.pax} pax`}</span>
        <span class="wb-caret" class:open={sideOpen} style="color:{tone}">›</span>
      </button>
      {#if sideOpen}
        <div style="padding:4px 8px 8px">
          {#each Object.entries(tree.children).sort((a, b) => (a[0] === "Ungrouped") - (b[0] === "Ungrouped") || a[0].localeCompare(b[0])) as [name, node] (name)}
            <Branch {name} {node} path={`${s}:${name}`} depth={0} {isOpen} {toggle} {narrowing} {openId} {openGuest} {card} {summary} {leafRight} {leafDot} />
          {/each}
        </div>
      {/if}
    </section>
  {/each}
</div>
