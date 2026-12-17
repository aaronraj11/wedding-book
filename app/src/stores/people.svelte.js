// People store: the wedding's people doc (who can sign in, with what access).
// Small doc, so changes are whole-doc transactions applied to the latest copy;
// the live subscription keeps every device's view (and permissions) current.
import { storage } from "../lib/storage.js";
import { PEOPLE_KEY, ACCT_KEY } from "../lib/constants.js";
import { migrateAccounts, withAllAreas } from "../lib/access.js";

export const pd = $state({
  people: [], // Person[] (see lib/access.js)
  loaded: false,
  error: "",
});

let code = null;
let unsub = null;

const parse = (v) => {
  try {
    const d = JSON.parse(v);
    return { v: 1, people: Array.isArray(d.people) ? d.people.map(withAllAreas) : [] };
  } catch (e) {
    return { v: 1, people: [] };
  }
};

// first open after the update: build people from the old role passcodes
async function migrate(weddingCode) {
  // a failed read throws to startPeople (shows the error, writes nothing):
  // writing an empty list here would wipe the sign-ins and open the
  // "first owner" setup to anyone with the wedding code
  const a = await storage.get(ACCT_KEY(weddingCode), true);
  let accounts = {};
  try {
    accounts = a && a.value ? JSON.parse(a.value) : {};
  } catch (e) {}
  const people = migrateAccounts(accounts);
  // write only if nobody created the doc meanwhile
  const written = await storage.update(PEOPLE_KEY(weddingCode), (cur) => (cur ? null : JSON.stringify({ v: 1, people })));
  return parse(written || JSON.stringify({ v: 1, people }));
}

export async function startPeople(weddingCode) {
  if (code === weddingCode && unsub) return;
  stopPeople();
  code = weddingCode;
  pd.loaded = false;
  pd.error = "";
  try {
    const r = await storage.get(PEOPLE_KEY(weddingCode), true);
    const doc = r && r.value ? parse(r.value) : await migrate(weddingCode);
    if (code !== weddingCode) return;
    pd.people = doc.people;
  } catch (e) {
    if (code !== weddingCode) return;
    pd.error = "Couldn't load the people list. Check your connection and try again.";
  }
  pd.loaded = true;
  unsub = storage.subscribe(PEOPLE_KEY(weddingCode), (r) => {
    if (code !== weddingCode || !r || typeof r.value !== "string") return;
    pd.people = parse(r.value).people;
  });
}

export function stopPeople() {
  if (unsub) unsub();
  unsub = null;
  code = null;
  pd.people = [];
  pd.loaded = false;
}

// apply fn(people) -> people to the latest stored list, atomically
export async function changePeople(fn) {
  if (!code) throw new Error("no wedding open");
  const myCode = code;
  const written = await storage.update(PEOPLE_KEY(myCode), (cur) => {
    const doc = cur ? parse(cur) : { v: 1, people: [] };
    const next = fn(doc.people.map((p) => ({ ...p })));
    return JSON.stringify({ v: 1, people: next });
  });
  if (code === myCode && written) pd.people = parse(written).people;
}

export const updatePerson = (id, patch) =>
  changePeople((list) => list.map((p) => (p.id === id ? { ...p, ...(typeof patch === "function" ? patch(p) : patch) } : p)));

export const findPerson = (id) => pd.people.find((p) => p.id === id) || null;
