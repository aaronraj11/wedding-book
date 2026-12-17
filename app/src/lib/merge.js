// Three-way merge for the wedding doc.
//
// base   = the last version both sides agreed on (last state seen from the database)
// local  = this device's current state (base + edits not yet confirmed saved)
// remote = the version just read from the database (base + other people's edits)
//
// Rules, applied recursively:
// - a value only one side changed takes that side's change
// - lists of records with an `id` (guests, budget, todos, team roles…) merge per
//   record: adds and deletes from both sides are kept, edits merge field by field
// - plain objects (settings, a single guest) merge key by key
// - when both sides changed the same field differently, local wins, since that's
//   what the person on this device is looking at or typing into
//
// Unchanged subtrees keep the `local` reference so callers can cheaply tell
// what actually moved.

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a).filter((k) => a[k] !== undefined);
  const kb = Object.keys(b).filter((k) => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!deepEqual(a[k], b[k])) return false;
  return true;
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isRecordList = (v) => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === "string" && x.id !== "");

export function merge3(base, local, remote) {
  if (deepEqual(local, remote)) return local;
  if (deepEqual(local, base)) return remote;
  if (deepEqual(remote, base)) return local;

  // both sides changed this value
  if (isRecordList(local) && isRecordList(remote) && (base === undefined || isRecordList(base))) {
    return mergeRecords(base || [], local, remote);
  }
  if (isObj(local) && isObj(remote)) {
    const b = isObj(base) ? base : {};
    const out = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const inL = k in local && local[k] !== undefined;
      const inR = k in remote && remote[k] !== undefined;
      const inB = k in b && b[k] !== undefined;
      let v;
      if (inL && inR) v = merge3(b[k], local[k], remote[k]);
      else if (inL) v = inB && deepEqual(local[k], b[k]) ? undefined : local[k]; // remote removed it, we didn't touch it
      else if (inR) v = inB && deepEqual(remote[k], b[k]) ? undefined : remote[k]; // we removed it, remote didn't touch it
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return local;
}

function mergeRecords(base, local, remote) {
  const bMap = new Map(base.map((x) => [x.id, x]));
  const lMap = new Map(local.map((x) => [x.id, x]));
  const rMap = new Map(remote.map((x) => [x.id, x]));

  const keep = (id) => {
    const inB = bMap.has(id);
    const inL = lMap.has(id);
    const inR = rMap.has(id);
    if (inL && inR) return true;
    if (!inB) return inL || inR; // newly added on one side
    return false; // existed before and one side deleted it
  };

  // order: if this device reordered (or added/removed) things, keep its order and
  // slot remote additions in; otherwise follow the remote order
  const bIds = base.map((x) => x.id);
  const localReordered = !deepEqual(local.map((x) => x.id), bIds);
  const primary = localReordered ? local : remote;
  const secondary = localReordered ? remote : local;

  const ids = primary.map((x) => x.id).filter(keep);
  const seen = new Set(ids);
  secondary.forEach((x, i) => {
    if (seen.has(x.id) || !keep(x.id)) return;
    // insert next to the record that precedes it on its own side
    const prev = i > 0 ? secondary[i - 1].id : null;
    const at = prev === null ? 0 : ids.indexOf(prev) + 1;
    ids.splice(at > 0 ? at : i === 0 ? 0 : ids.length, 0, x.id);
    seen.add(x.id);
  });

  return ids.map((id) => {
    const l = lMap.get(id);
    const r = rMap.get(id);
    if (l && r) return merge3(bMap.get(id), l, r);
    return l || r;
  });
}
