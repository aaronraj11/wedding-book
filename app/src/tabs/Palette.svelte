<script>
  // 🎨 colour palette: the colour options for the wedding, each a named set of
  // swatches. "By colour" groups every swatch into families to compare options.
  // New palettes can be picked from a photo (suggested colours + tap to pick).
  import { C } from "../stores/theme.svelte.js";
  import { reveal } from "../lib/motion.js";
  import { wd, up } from "../stores/wedding.svelte.js";
  import { newColor, newPalette, normHex, inkOn, familyOf, FAMILIES, dominant, guessName, hsl } from "../lib/palette.js";
  import Btn from "../components/Btn.svelte";
  import Card from "../components/Card.svelte";
  import Field from "../components/Field.svelte";
  import Pill from "../components/Pill.svelte";
  import Sheet from "../components/Sheet.svelte";

  let { readonly = false } = $props();

  const palettes = $derived(wd.data.palettes || []);
  const settings = $derived(wd.data.settings || {});
  const setSettings = (p) => up({ settings: { ...settings, ...p } });
  const setPalettes = (next) => up({ palettes: next });
  const patchPal = (id, p) => setPalettes(palettes.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const patchColor = (pid, cid, p) =>
    setPalettes(palettes.map((x) => (x.id === pid ? { ...x, colors: x.colors.map((c) => (c.id === cid ? { ...c, ...p } : c)) } : x)));

  let mode = $state("palette"); // palette | colour
  let editing = $state(null); // { pid, cid } swatch open for editing
  let copied = $state("");
  let confirmDel = $state(null);

  function choose(id) {
    const on = !palettes.find((p) => p.id === id).chosen;
    setPalettes(palettes.map((p) => ({ ...p, chosen: p.id === id ? on : false })));
  }
  function tapSwatch(p, c) {
    if (readonly) return copy(c.hex);
    editing = editing && editing.cid === c.id ? null : { pid: p.id, cid: c.id };
  }
  async function copy(hex) {
    try {
      await navigator.clipboard.writeText(hex);
      copied = hex;
    } catch (e) {
      copied = "";
    }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => (copied = ""), 1600);
  }
  let copyTimer;
  function addColor(p) {
    const c = newColor("#C8B8A6", "New colour");
    patchPal(p.id, { colors: [...p.colors, c] });
    editing = { pid: p.id, cid: c.id };
  }
  function removeColor(p, cid) {
    patchPal(p.id, { colors: p.colors.filter((c) => c.id !== cid) });
    editing = null;
  }
  function moveColor(p, cid, dir) {
    const i = p.colors.findIndex((c) => c.id === cid);
    const j = i + dir;
    if (j < 0 || j >= p.colors.length) return;
    const colors = [...p.colors];
    [colors[i], colors[j]] = [colors[j], colors[i]];
    patchPal(p.id, { colors });
  }
  function removePalette(id) {
    if (confirmDel !== id) return (confirmDel = id);
    setPalettes(palettes.filter((p) => p.id !== id));
    confirmDel = null;
  }
  function addEmpty() {
    setPalettes([...palettes, newPalette(`Option ${palettes.length + 1}`, [newColor("#C8B8A6", "New colour")])]);
  }

  // every swatch grouped into colour families, dark to light
  const families = $derived(
    FAMILIES.map((f) => ({
      ...f,
      items: palettes
        .flatMap((p) => p.colors.map((c) => ({ ...c, pal: p.name || "Untitled", chosen: p.chosen })))
        .filter((c) => familyOf(c.hex) === f.key)
        .sort((a, b) => hsl(a.hex).l - hsl(b.hex).l),
    })).filter((f) => f.items.length)
  );

  // ---- from a photo ----
  let photoOpen = $state(false);
  let photoUrl = $state("");
  let picked = $state([]); // hex list
  let suggested = $state([]);
  let photoName = $state("");
  let canvas;
  let reading = $state(false);
  let photoErr = $state("");
  async function readPhoto(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    photoErr = "";
    reading = true;
    const url = URL.createObjectURL(f);
    try {
      const img = new Image();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = () => {
          URL.revokeObjectURL(url);
          rej(new Error("bad image"));
        };
        img.src = url;
      });
      // keep a working copy at most 600px wide for tap-to-pick
      const scale = Math.min(1, 600 / img.naturalWidth);
      canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      // suggestions from a small copy
      const sw = 90;
      const sh = Math.max(1, Math.round((canvas.height / canvas.width) * sw));
      const small = document.createElement("canvas");
      small.width = sw;
      small.height = sh;
      small.getContext("2d").drawImage(canvas, 0, 0, sw, sh);
      const d = small.getContext("2d").getImageData(0, 0, sw, sh).data;
      const px = [];
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
      suggested = dominant(px, 7);
      picked = [];
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      photoUrl = url;
      photoName = `Option ${palettes.length + 1}`;
    } catch (err) {
      photoErr = "Couldn't open that picture. Try a JPG or PNG.";
    }
    reading = false;
  }
  function pickAt(e) {
    if (!canvas) return;
    // the photo is fitted inside its box (object-fit: contain): map the tap
    // onto the drawn picture, not the whole box, and ignore taps on the bars
    const r = e.currentTarget.getBoundingClientRect();
    const sc = Math.min(r.width / canvas.width, r.height / canvas.height);
    const ox = (r.width - canvas.width * sc) / 2;
    const oy = (r.height - canvas.height * sc) / 2;
    const x = Math.round((e.clientX - r.left - ox) / sc);
    const y = Math.round((e.clientY - r.top - oy) / sc);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
    // median of a small square, so one stray pixel doesn't decide it
    const s = 3;
    const d = canvas.getContext("2d").getImageData(Math.max(0, x - s), Math.max(0, y - s), s * 2 + 1, s * 2 + 1).data;
    const ch = [[], [], []];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) ch[k].push(d[i + k]);
    const med = ch.map((a) => a.sort((p, q) => p - q)[Math.floor(a.length / 2)]);
    const hex = normHex(med.map((v) => v.toString(16).padStart(2, "0")).join(""));
    if (!picked.includes(hex)) picked = [...picked, hex];
  }
  const togglePick = (hex) => (picked = picked.includes(hex) ? picked.filter((h) => h !== hex) : [...picked, hex]);
  function savePhoto() {
    if (!picked.length) return;
    setPalettes([...palettes, newPalette(photoName.trim() || `Option ${palettes.length + 1}`, picked.map((h) => newColor(h, guessName(h))))]);
    closePhoto();
  }
  function closePhoto() {
    photoOpen = false;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = "";
    picked = [];
    suggested = [];
    canvas = null;
  }
</script>

<div class="grid grid-cols-1 gap-3">
  <div class="flex items-center gap-2 flex-wrap">
    <div class="wb-seg" role="radiogroup" aria-label="Show" style="border-color:{C.line}">
      {#each [["palette", "By palette"], ["colour", "By colour"]] as [k, label] (k)}
        <button role="radio" aria-checked={mode === k} onclick={() => (mode = k)} style="background:{mode === k ? C.green : 'transparent'};color:{mode === k ? C.onGreen : C.muted}">{label}</button>
      {/each}
    </div>
    <div class="flex-1"></div>
    {#if !readonly}
      <button class="wb-gact" aria-label="Pick colours from a photo" onclick={() => (photoOpen = true)} style="border-color:{C.green};background:{C.green};color:{C.onGreen}">📷<span>From a photo</span></button>
      <button class="wb-gact" aria-label="New palette" onclick={addEmpty} style="border-color:{C.line};color:{C.ink}">＋</button>
    {/if}
  </div>
  {#if copied}<div class="text-xs" role="status" style="color:{C.green}">Copied {copied}</div>{/if}

  {#if !palettes.length}
    <Card>
      <div class="text-sm" style="color:{C.muted}">
        No colour palettes yet.
        {#if !readonly}Upload a mood board or flower photo and pick its colours, or start a palette and type the colour codes in.{/if}
      </div>
    </Card>
  {:else if mode === "palette"}
    {#each palettes as p (p.id)}
      <Card style="padding:12px;{p.chosen ? `border-color:${C.gold};box-shadow:0 0 0 1px ${C.gold}` : ''}">
        <div class="flex items-center gap-2">
          {#if readonly}
            <div class="wb-serif flex-1 min-w-0" style="font-size:18px;font-weight:600">{p.name || "Untitled"}</div>
          {:else}
            <input
              class="wb-serif flex-1 min-w-0"
              value={p.name}
              oninput={(e) => patchPal(p.id, { name: e.target.value })}
              placeholder="Palette name"
              aria-label="Palette name"
              style="font-size:18px;font-weight:600;border:0;border-bottom:1px dashed {C.line};background:transparent;color:{C.ink};outline:none;padding:1px 0"
            />
          {/if}
          {#if p.chosen}<Pill tone="gold">★ Chosen</Pill>{/if}
        </div>

        <!-- the swatch strip -->
        <div class="wb-swatches mt-3">
          {#each p.colors as c (c.id)}
            {@const open = editing && editing.cid === c.id}
            <button
              class="wb-swatch"
              aria-label="{c.name || 'Colour'} {c.hex}{readonly ? ', tap to copy' : ''}"
              onclick={() => tapSwatch(p, c)}
              style="background:{c.hex};color:{inkOn(c.hex)};outline:{open ? `2px solid ${C.ink}` : 'none'}"
            >
              <span class="wb-swname">{c.name}</span>
              <span class="wb-swhex">{c.hex}</span>
            </button>
          {/each}
          {#if !readonly}
            <button class="wb-swatch wb-swadd" aria-label="Add a colour" onclick={() => addColor(p)} style="border-color:{C.line};color:{C.muted}">＋</button>
          {/if}
        </div>

        {#if editing && editing.pid === p.id}
          {@const c = p.colors.find((x) => x.id === editing.cid)}
          {#if c}
            {@const ci = p.colors.indexOf(c)}
            <div class="wb-vcard mt-2" transition:reveal={{ duration: 200 }} style="background:{C.soft};border-color:{C.line}">
              <div class="flex gap-3 items-end flex-wrap">
                <Field label="Colour">
                  <input type="color" value={c.hex} oninput={(e) => patchColor(p.id, c.id, { hex: normHex(e.target.value) })} style="width:52px;height:44px;border:1px solid {C.line};border-radius:10px;background:transparent;padding:2px;cursor:pointer" />
                </Field>
                <Field label="Code" className="flex-1">
                  <input class="wb-input" value={c.hex} maxlength="7" style="min-width:0;font-variant-numeric:tabular-nums;text-transform:uppercase" onchange={(e) => { const h = normHex(e.target.value); if (h) patchColor(p.id, c.id, { hex: h }); else e.target.value = c.hex; }} />
                </Field>
                <Field label="Name" className="flex-1">
                  <input class="wb-input" value={c.name} style="min-width:0" oninput={(e) => patchColor(p.id, c.id, { name: e.target.value })} placeholder="e.g. Navy" />
                </Field>
              </div>
              <div class="flex gap-2 mt-3 items-center flex-wrap">
                <button class="wb-gact wb-gact-sm" aria-label="Move left" disabled={ci === 0} onclick={() => moveColor(p, c.id, -1)} style="border-color:{C.line};color:{C.ink};opacity:{ci === 0 ? 0.4 : 1}">←</button>
                <button class="wb-gact wb-gact-sm" aria-label="Move right" disabled={ci === p.colors.length - 1} onclick={() => moveColor(p, c.id, 1)} style="border-color:{C.line};color:{C.ink};opacity:{ci === p.colors.length - 1 ? 0.4 : 1}">→</button>
                <button class="wb-gact wb-gact-sm" onclick={() => copy(c.hex)} style="border-color:{C.line};color:{C.ink}">Copy code</button>
                <div class="flex-1"></div>
                <button class="wb-gact wb-gact-sm" aria-label="Remove {c.name || 'colour'}" onclick={() => removeColor(p, c.id)} style="border-color:{C.line};color:{C.red}">🗑<span>Remove</span></button>
              </div>
            </div>
          {/if}
        {/if}

        {#if readonly}
          {#if p.note}<div class="text-sm mt-2" style="color:{C.muted};white-space:pre-wrap">{p.note}</div>{/if}
        {:else}
          <textarea class="wb-input mt-3 w-full" rows="2" value={p.note} oninput={(e) => patchPal(p.id, { note: e.target.value })} placeholder="Notes: where each colour goes (drapes, bridesmaids, flowers…)" style="font-size:14px;resize:vertical"></textarea>
          {#if p.chosen}
            <div class="mt-3 p-3" style="background:{C.soft};border:1px solid {C.line};border-radius:12px">
              <label class="flex items-center gap-2 text-sm font-semibold" style="cursor:pointer">
                <input type="checkbox" checked={settings.paletteOnRsvp !== false} onchange={(e) => setSettings({ paletteOnRsvp: e.target.checked })} style="width:18px;height:18px;accent-color:{C.green}" />
                Show these colours on the guests' RSVP page
              </label>
              {#if settings.paletteOnRsvp !== false}
                <textarea class="wb-input mt-2 w-full" rows="2" value={settings.paletteGuestNote || ""} oninput={(e) => setSettings({ paletteGuestNote: e.target.value })} placeholder="Message for guests, e.g. We'd love you to wear our colours. Please leave white for the bride." aria-label="Message for guests about the colours" style="font-size:14px;resize:vertical"></textarea>
                <p class="text-xs mt-1" style="color:{C.muted}">Guests see the colours with their names and this message. Your notes above stay private.</p>
              {/if}
            </div>
          {/if}
          <div class="flex gap-2 mt-2 items-center flex-wrap">
            <Btn kind={p.chosen ? "ghost" : "gold"} small onclick={() => choose(p.id)}>{p.chosen ? "Unmark chosen" : "★ Choose this palette"}</Btn>
            <div class="flex-1"></div>
            <button class="wb-gact wb-gact-sm" aria-label="Delete palette {p.name}" onclick={() => removePalette(p.id)} style="border-color:{confirmDel === p.id ? C.red : C.line};color:{C.red}">
              🗑<span>{confirmDel === p.id ? "Tap again to delete" : "Delete"}</span>
            </button>
          </div>
        {/if}
      </Card>
    {/each}
  {:else}
    <!-- every colour, grouped by family -->
    {#each families as f (f.key)}
      <Card style="padding:12px">
        <div class="font-semibold text-sm mb-2">{f.label} <span class="text-xs font-normal" style="color:{C.muted}">· {f.items.length}</span></div>
        <div class="grid gap-1.5">
          {#each f.items as c (c.id)}
            <button class="wb-famrow" onclick={() => copy(c.hex)} aria-label="{c.name} {c.hex}, tap to copy" style="color:{C.ink}">
              <span class="wb-famchip" style="background:{c.hex};border-color:{C.line}"></span>
              <span class="flex-1 min-w-0 text-left">
                <span class="block text-sm font-semibold truncate">{c.name || "Colour"}</span>
                <span class="block text-xs truncate" style="color:{C.muted}">{c.pal}{c.chosen ? " ★" : ""}</span>
              </span>
              <span class="text-xs font-semibold" style="font-variant-numeric:tabular-nums;color:{C.muted}">{c.hex}</span>
            </button>
          {/each}
        </div>
      </Card>
    {/each}
  {/if}
</div>

<Sheet open={photoOpen} title="Colours from a photo" onClose={closePhoto}>
  <p class="text-sm" style="color:{C.muted}">
    Choose a mood board or flower photo. Tap the suggested colours you want, or tap anywhere on the picture to pick that exact colour.
    The photo itself isn't saved, only the colours.
  </p>
  <label class="mt-3" style="display:inline-flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;border:1px solid {C.green};background:{photoUrl ? 'transparent' : C.green};color:{photoUrl ? C.green : C.onGreen};font-weight:600;cursor:pointer">
    {reading ? "Reading…" : photoUrl ? "Choose a different photo" : "Choose photo"}
    <input type="file" accept="image/*" onchange={readPhoto} style="display:none" />
  </label>
  {#if photoErr}<div class="text-sm mt-2" role="alert" style="color:{C.red}">{photoErr}</div>{/if}
  {#if photoUrl}
    <div class="mt-3">
      <div class="text-xs uppercase tracking-wider mb-1" style="color:{C.muted}">Suggested</div>
      <div class="flex flex-wrap gap-2">
        {#each suggested as h (h)}
          {@const on = picked.includes(h)}
          <button class="wb-pickchip" aria-pressed={on} onclick={() => togglePick(h)} style="background:{h};color:{inkOn(h)};outline:{on ? `3px solid ${C.green}` : 'none'}">{on ? "✓" : ""}</button>
        {/each}
      </div>
    </div>
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <img src={photoUrl} alt="Your photo: tap to pick a colour" class="wb-pickimg mt-3" onclick={pickAt} />
    <div class="mt-3">
      <div class="text-xs uppercase tracking-wider mb-1" style="color:{C.muted}">Your palette · {picked.length}</div>
      {#if picked.length}
        <div class="wb-swatches">
          {#each picked as h (h)}
            <button class="wb-swatch" aria-label="Remove {h}" onclick={() => togglePick(h)} style="background:{h};color:{inkOn(h)}"><span class="wb-swname">{guessName(h)}</span><span class="wb-swhex">{h}</span></button>
          {/each}
        </div>
      {:else}
        <div class="text-sm" style="color:{C.muted}">Nothing picked yet.</div>
      {/if}
      <Field label="Palette name" className="mt-3"><input class="wb-input" bind:value={photoName} /></Field>
    </div>
  {/if}
  {#snippet footer()}
    <div class="flex gap-2 justify-end">
      <Btn kind="ghost" onclick={closePhoto}>Cancel</Btn>
      <Btn onclick={savePhoto} disabled={!picked.length}>Save palette</Btn>
    </div>
  {/snippet}
</Sheet>
