// People & access: who can open which part of the planner.
//
// Stored in its own shared doc, w:<code>:people, as { value: JSON } like every
// other kv doc:
//   { v: 1, people: [Person] }
//   Person = {
//     id, name, template, scope: "both"|"bride"|"groom",
//     perms: { <area>: "none"|"view"|"edit" },
//     status: "active"|"pending",
//     pin: { kind: "pbkdf2", salt, hash } | { kind: "legacy", hash } | null,
//     invite: { tokenHash, expiresAt, kind: "invite"|"reset", by } | null,
//     createdAt,
//   }
//
// This is screen-level access control: it decides what each person is shown and
// can change in the app. Everyone with the wedding code can still technically
// read the shared docs, so it is not a privacy boundary.
import { scramble, uid } from "./utils.js";

export const AREAS = [
  { key: "guests", label: "Guests & RSVP", short: "Guests" },
  { key: "gifts", label: "Gift money", short: "Gifts" },
  { key: "budget", label: "Budget", short: "Budget" },
  { key: "catering", label: "Catering", short: "Catering" },
  { key: "palette", label: "Colour palette", short: "Colours" },
  { key: "todos", label: "To-dos", short: "To-dos" },
  { key: "team", label: "Team", short: "Team" },
  { key: "runsheet", label: "Run sheet", short: "Run sheet" },
  { key: "dayof", label: "Day-of", short: "Day-of" },
  { key: "data", label: "Data tools", short: "Data" },
  { key: "people", label: "People & access", short: "People" },
];
export const AREA_KEYS = AREAS.map((a) => a.key);
// areas a side scope narrows to one side's invites
export const SIDED_AREAS = ["guests", "gifts"];

const all = (level) => Object.fromEntries(AREA_KEYS.map((k) => [k, level]));
export const TEMPLATES = {
  owner: { label: "Owner", perms: all("edit") },
  accountant: { label: "Side accountant", perms: { ...all("none"), guests: "edit", gifts: "edit", dayof: "view" } },
  coordinator: {
    label: "Coordinator",
    perms: { ...all("none"), guests: "view", catering: "view", palette: "view", todos: "edit", team: "edit", runsheet: "edit", dayof: "edit" },
  },
  manager: {
    label: "Manager",
    perms: { ...all("none"), guests: "edit", catering: "edit", palette: "edit", todos: "edit", team: "edit", runsheet: "edit", dayof: "edit" },
  },
  usher: { label: "Usher", perms: { ...all("none"), runsheet: "view", dayof: "edit" } },
  viewer: { label: "Family viewer", perms: { ...all("none"), guests: "view", team: "view", runsheet: "view", palette: "view" } },
};
export const TEMPLATE_KEYS = Object.keys(TEMPLATES);
export const templateLabel = (t) => (TEMPLATES[t] ? TEMPLATES[t].label : "Custom access");

export const INVITE_DAYS = 7;

// ---- permission checks -------------------------------------------------------
// Areas added after people were set up have no stored level yet: it follows the
// person's role, or for custom access the closest older area.
const LATER_AREAS = { runsheet: "team", palette: "catering" };
function laterLevel(person, area) {
  const t = TEMPLATES[person.template];
  if (t) return t.perms[area] || "none";
  return (person.perms && person.perms[LATER_AREAS[area]]) || "none";
}
export const levelOf = (person, area) => {
  if (!person) return "none";
  const v = person.perms && person.perms[area];
  if (v) return v;
  return LATER_AREAS[area] ? laterLevel(person, area) : "none";
};
export const canView = (person, area) => levelOf(person, area) !== "none";
export const canEdit = (person, area) => levelOf(person, area) === "edit";
export const isOwner = (person) => canEdit(person, "people");
// null = both sides
export const sideOf = (person) => (person && (person.scope === "bride" || person.scope === "groom") ? person.scope : null);

export function roleLabel(person) {
  const side = sideOf(person);
  return templateLabel(person.template) + (side ? ` (${side}'s side)` : "");
}

export function initials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  return ((parts[0] || "?")[0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// a person record with every area present (older/edited records may lack some)
export function withAllAreas(person) {
  return { ...person, perms: Object.fromEntries(AREA_KEYS.map((k) => [k, levelOf(person, k)])) };
}

export function newPerson({ name, template = "viewer", scope = "both" }) {
  return {
    id: "p-" + uid(),
    name: name.trim(),
    template,
    scope,
    perms: { ...TEMPLATES[template].perms },
    status: "pending",
    pin: null,
    invite: null,
    createdAt: Date.now(),
  };
}

// ---- PINs ----------------------------------------------------------------------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const enc = (s) => new TextEncoder().encode(s);

export function randomId(bytes = 16) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256(s) {
  return hex(await crypto.subtle.digest("SHA-256", enc(s)));
}

async function pbkdf2(pin, salt) {
  const key = await crypto.subtle.importKey("raw", enc(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc(salt), iterations: 120000, hash: "SHA-256" }, key, 256);
  return hex(bits);
}

export async function makePin(pin) {
  const salt = randomId(12);
  return { kind: "pbkdf2", salt, hash: await pbkdf2(pin, salt) };
}

export async function checkPin(person, entered) {
  const p = person && person.pin;
  if (!p) return false;
  if (p.kind === "legacy") return scramble(entered) === p.hash;
  return (await pbkdf2(entered, p.salt)) === p.hash;
}

export const isPin = (s) => /^\d{4}$/.test(s);
// people migrated from the old role passcodes sign in with that passcode once,
// then choose a 4-digit PIN
export const needsNewPin = (person) => !!person && !!person.pin && person.pin.kind === "legacy";

// ---- invites -------------------------------------------------------------------
// the raw token only ever lives in the link; the doc keeps its hash
export async function makeInvite(kind, by) {
  const token = randomId(18);
  return {
    token,
    invite: { tokenHash: await sha256(token), expiresAt: Date.now() + INVITE_DAYS * 86400000, kind, by: by || "" },
  };
}

export async function findInvite(people, token) {
  const h = await sha256(token);
  return (people || []).find((p) => p.invite && p.invite.tokenHash === h) || null;
}

export const inviteExpired = (person) => !person.invite || person.invite.expiresAt < Date.now();

export function joinLink(weddingCode, token) {
  return `${location.origin}${location.pathname}?w=${encodeURIComponent(weddingCode)}&join=${encodeURIComponent(token)}`;
}

// ---- migration from the four fixed roles ----------------------------------------
// accounts = the old w:<code>:accounts doc: { bride, groom, brideAcct, groomAcct } -> scrambled passcodes.
// Ids are stable ("legacy-<role>") so devices still signed in with an old role
// session stay signed in as the matching person.
export const LEGACY_ROLE_PERSON = (role) => "legacy-" + role;

// Owners are named "Bride" and "Groom" rather than guessed from the couple's
// names (the order of "A & B" says nothing about who held which passcode);
// they can rename themselves in People & access.
export function migrateAccounts(accounts) {
  const defs = [
    ["bride", "Bride", "owner", "both"],
    ["groom", "Groom", "owner", "both"],
    ["brideAcct", "Bride's accountant", "accountant", "bride"],
    ["groomAcct", "Groom's accountant", "accountant", "groom"],
  ];
  return defs
    .filter(([role]) => accounts && accounts[role])
    .map(([role, name, template, scope]) => ({
      id: LEGACY_ROLE_PERSON(role),
      name,
      template,
      scope,
      perms: { ...TEMPLATES[template].perms },
      status: "active",
      pin: { kind: "legacy", hash: accounts[role] },
      invite: null,
      createdAt: Date.now(),
    }));
}

// full access for master control entering a wedding from the admin panel
export const ADMIN_PERSON = {
  id: "__admin__",
  name: "Master control",
  template: "owner",
  scope: "both",
  perms: { ...TEMPLATES.owner.perms },
  status: "active",
};
