<script>
  // guest finder: side → group branches (collapsed, with counts) → guests.
  // Tap a guest to open their full card in place. While searching or
  // filtering, every branch with a match opens so you see where they sit.
  import { C } from "../../stores/theme.svelte.js";
  import { branchStats, buildGroupTree, collectGuests } from "../../lib/stats.js";
  import Branch from "./Branch.svelte";
  import SectionTile from "../../components/SectionTile.svelte";

  // summary/leafRight/leafDot let other pages (Gifts) reuse the same tree with
  // their own numbers; defaults are the guest-list ones
  // resetKey: changes when the search or filters change (not when a guest is
  // added, removed or drops out of a filter, which shouldn't fold the tree)
  // hero(gs): the big numbers on a closed side tile, {value, label, sub, pct}
  let { pool, side, narrowing = false, resetKey = "", card, summary = null, leafRight = null, leafDot = null, hero = null } = $props();

  const guestHero = (gs) => {
    const st = branchStats(gs);
    const replied = gs.filter((g) => g.rsvp === "yes" || g.rsvp === "no").length;
    return {
      value: `${st.pax}`,
      label: "pax invited",
      sub: `${st.invites} invite${st.invites === 1 ? "" : "s"} · ${replied} replied · ${st.attending} attending`,
      pct: st.invites ? replied / st.invites : 0,
    };
  };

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
    {@const sideDflt = narrowing || !!side || sideGuests.some((g) => g.id === openId)}
    {@const sideOpen = isOpen(s, sideDflt)}
    {@const h = (hero || guestHero)(sideGuests)}
    <SectionTile
      open={sideOpen}
      onToggle={() => toggle(s, sideDflt)}
      icon={s === "bride" ? "🌸" : "🤵"}
      title={s === "bride" ? "Bride's side" : "Groom's side"}
      {tone}
      {toneSoft}
      value={h.value}
      label={h.label}
      sub={h.sub}
      pct={h.pct}
      compact={summary ? summary(sideGuests, true) : `${st.invites} invite${st.invites === 1 ? "" : "s"} · ${st.pax} pax`}
    >
      {#each Object.entries(tree.children).sort((a, b) => (a[0] === "Ungrouped") - (b[0] === "Ungrouped") || a[0].localeCompare(b[0])) as [name, node] (name)}
        <Branch {name} {node} path={`${s}:${name}`} depth={0} {isOpen} {toggle} {narrowing} {openId} {openGuest} {card} {summary} {leafRight} {leafDot} />
      {/each}
    </SectionTile>
  {/each}
</div>
