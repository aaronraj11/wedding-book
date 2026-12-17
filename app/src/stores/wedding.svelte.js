// The wedding data store: load → normalize → live sync → debounced save.
//
// Rules:
// - ALL local mutations go through up(patch) so the debounced save fires.
//   Never mutate wd.data directly from components.
// - Sync is a three-way merge, not last-write-wins. `base` is the last state
//   confirmed by the database. When someone else's change arrives it is merged
//   into what this device has (lib/merge.js), so the box you're typing in is
//   left alone and unsaved edits survive. Saves run as a transaction that merges
//   against the latest stored version, so two people saving at once both keep
//   their edits.
import { storage } from "../lib/storage.js";
import { DATA_KEY, EMPTY, defaultEvents } from "../lib/constants.js";
import { trashFresh } from "../lib/utils.js";
import { merge3, deepEqual } from "../lib/merge.js";

export const wd = $state({
  data: null, // the whole wedding doc (EMPTY shape); null until load starts
  loaded: false,
  saveState: "saved", // saved | saving | error
});

const SAVE_DELAY = 400;
const RETRY_DELAY = 3000;

let code = null; // wedding code this store is bound to
let base = null; // last state confirmed by the database (plain object)
let lastWritten = null; // what our last successful save wrote (until its echo arrives)
let saveTimer = null;
let saving = false;
let unsub = null;

const plain = (v) => JSON.parse(JSON.stringify(v));
const localSnapshot = () => plain($state.snapshot(wd.data));

// `prev` is a state already normalized: a doc stored without events reuses its
// default event instead of minting a new id every time it's read
function normalize(parsed, prev) {
  const next = { ...EMPTY, ...parsed, settings: { ...EMPTY.settings, ...(parsed.settings || {}) } };
  if (!next.events || next.events.length === 0)
    next.events = prev && prev.events && prev.events.length ? prev.events : defaultEvents(next.settings);
  // repair icons mangled by an old data migration ("💒" -> "??")
  next.events = next.events.map((e) => (/^\?+$/.test((e.icon || "").trim()) ? { ...e, icon: "💒" } : e));
  // the default event follows the wedding date until it gets its own
  if (next.events.length === 1 && !next.events[0].date && next.settings.date) {
    next.events = [{ ...next.events[0], date: next.settings.date }];
  }
  next.trash = (next.trash || []).filter(trashFresh);
  return next;
}

// open a wedding: load its doc (read-only: normalization is NOT written back
// until the user makes an edit) and start the live-sync subscription
export async function startWedding(weddingCode) {
  stopWedding();
  code = weddingCode;
  const myCode = code;

  let next;
  try {
    const r = await storage.get(DATA_KEY(myCode), true);
    next = normalize(r && r.value ? JSON.parse(r.value) : { ...EMPTY });
  } catch (e) {
    next = normalize({ ...EMPTY });
  }
  if (code !== myCode) return; // switched weddings while loading
  base = plain(next);
  wd.data = next;
  wd.loaded = true;

  // live sync: merge in changes other people make, as they make them
  unsub = storage.subscribe(DATA_KEY(myCode), (r) => {
    if (code !== myCode || !r || typeof r.value !== "string") return;
    let incoming;
    try {
      incoming = normalize(JSON.parse(r.value), base);
    } catch (e) {
      return;
    }
    const local = localSnapshot();
    const merged = merge3(base, local, incoming);
    base = incoming;
    if (lastWritten && deepEqual(incoming, lastWritten)) lastWritten = null; // our save echoed back
    apply(local, merged);
    refreshState();
  });

  document.addEventListener("visibilitychange", flushOnHide);
  window.addEventListener("pagehide", flushOnHide);
}

export function stopWedding() {
  if (unsub) unsub();
  unsub = null;
  clearTimeout(saveTimer);
  saveTimer = null;
  document.removeEventListener("visibilitychange", flushOnHide);
  window.removeEventListener("pagehide", flushOnHide);
  code = null;
  base = null;
  lastWritten = null;
  saving = false;
  wd.data = null;
  wd.loaded = false;
  wd.saveState = "saved";
}

// shallow-merge a patch into the doc and schedule the debounced save
export function up(patch) {
  if (!wd.data) return;
  Object.assign(wd.data, patch);
  scheduleSave(SAVE_DELAY);
}

// write only the top-level keys that actually changed, so untouched tabs and
// inputs don't re-render
function apply(local, merged) {
  for (const k of Object.keys(local)) if (!(k in merged)) delete wd.data[k];
  for (const k of Object.keys(merged)) if (!deepEqual(local[k], merged[k])) wd.data[k] = merged[k];
}

const isDirty = (local) => !deepEqual(local, base) && !(lastWritten && deepEqual(local, lastWritten));

function refreshState() {
  if (saving || saveTimer) return;
  if (isDirty(localSnapshot())) scheduleSave(SAVE_DELAY);
  else wd.saveState = "saved";
}

function scheduleSave(delay) {
  if (wd.saveState !== "error") wd.saveState = "saving";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, delay);
}

// phones kill backgrounded tabs: don't sit on a pending save when the page hides
function flushOnHide(e) {
  if (e.type === "pagehide" || document.visibilityState === "hidden") {
    if (saveTimer) {
      clearTimeout(saveTimer);
      flush();
    }
  }
}

async function flush() {
  saveTimer = null;
  if (!code || !wd.data) return;
  if (saving) return scheduleSave(SAVE_DELAY); // one save at a time
  const sent = localSnapshot();
  if (!isDirty(sent)) {
    wd.saveState = "saved";
    return;
  }
  const myCode = code;
  const from = base;
  saving = true;
  wd.saveState = "saving";
  try {
    const written = await storage.update(DATA_KEY(myCode), (cur) => {
      let latest = from;
      try {
        if (cur) latest = normalize(JSON.parse(cur), from);
      } catch (e) {}
      const merged = merge3(from, sent, latest);
      return deepEqual(merged, latest) ? null : JSON.stringify(merged);
    });
    if (code !== myCode) return;
    const stored = written ? normalize(JSON.parse(written), from) : sent;
    // if the echo of this write already arrived, base is it: keeping a stale
    // lastWritten would later make a real edit back to this state look saved
    lastWritten = deepEqual(base, stored) ? null : stored;
    // pull in whatever the transaction merged from others, keeping anything
    // typed on this device while the save was in flight
    const local = localSnapshot();
    apply(local, merge3(sent, local, stored));
    saving = false;
    wd.saveState = "saved";
    refreshState();
  } catch (e) {
    if (code !== myCode) return;
    saving = false;
    wd.saveState = "error";
    scheduleSave(RETRY_DELAY); // keep retrying; edits stay on screen meanwhile
  } finally {
    if (code === myCode) saving = false;
  }
}
