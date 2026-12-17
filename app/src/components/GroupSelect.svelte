<script>
  // styled picker: preset + existing options in a normal select, with an
  // "Other" escape hatch for typing a custom value. Reused for guest groups
  // and budget categories, so the labels are configurable.
  let {
    value,
    options,
    onChange,
    placeholder = "Your own tag, e.g. Pastors from FGA (use / to nest)",
    noneLabel = "— no group —",
    allowNone = true,
    // deferred: save on Enter / leaving the box instead of every letter. For
    // boxes that edit a saved guest or item, where each save would move it
    // to another branch and rebuild this box. Form fields stay live so their
    // buttons always see what's typed.
    deferred = false,
  } = $props();

  // custom = the "Other" text box is open. It opens on its own when the current
  // value isn't one of the options. Picking "Other" opens an empty box but leaves
  // the value alone until something is typed: clearing it straight away used to
  // move budget items into an unnamed category and remount this component,
  // which closed the box before anything could be typed.
  // svelte-ignore state_referenced_locally
  let custom = $state(value !== "" && !options.includes(value));
  // svelte-ignore state_referenced_locally
  let draft = $state(custom ? value : "");
  const showCustom = $derived(custom || (value !== "" && !options.includes(value)));
  function commit() {
    if (draft === value) return;
    // an empty box means "still typing", not "remove it", unless empty is allowed
    if (draft.trim() !== "" || allowNone) onChange(draft);
  }
  // keep the box in step when the value changes from elsewhere (another device)
  let lastValue = value;
  $effect(() => {
    if (value !== lastValue) {
      lastValue = value;
      if (showCustom && value !== "") draft = value;
    }
  });
</script>

<div class="flex gap-2 items-center flex-wrap" style="width:100%">
  <select
    class="wb-input"
    style="width:{showCustom ? '150px' : '100%'};min-width:130px;flex:{showCustom ? '0 0 auto' : '1'}"
    value={showCustom ? "__other__" : value}
    onchange={(e) => {
      if (e.target.value === "__other__") {
        custom = true;
        draft = "";
      } else {
        custom = false;
        draft = "";
        onChange(e.target.value);
      }
    }}
  >
    {#if allowNone}<option value="">{noneLabel}</option>{/if}
    {#each options as o (o)}
      <option value={o}>{o}</option>
    {/each}
    <option value="__other__">✏️ Other — type my own…</option>
  </select>
  {#if showCustom}
    <input
      class="wb-input"
      style="flex:1;min-width:150px"
      value={draft}
      {placeholder}
      oninput={(e) => {
        draft = e.target.value;
        if (!deferred) commit();
      }}
      onchange={commit}
      onkeydown={(e) => e.key === "Enter" && commit()}
    />
  {/if}
</div>
