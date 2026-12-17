// Session store — replaces the legacy WeddingApp useState hoard and the
// module-global WEDDING. Same localStorage keys, so devices logged in via the
// legacy app stay logged in here.
import { storage } from "../lib/storage.js";
import { SESSION_KEY, WEDDING_KEY } from "../lib/constants.js";
import { LEGACY_ROLE_PERSON } from "../lib/access.js";

const LEGACY_ROLES = ["bride", "groom", "brideAcct", "groomAcct"];

export const app = $state({
  wedding: undefined, // undefined = checking, null = none picked yet
  session: undefined, // undefined = checking, null = logged out, else { personId, wedding } or { admin: true, wedding }
  joinToken: null, // set when opened from an invite / PIN-reset link (?join=)
  guestMode: null, // null | "checkin" | "rsvp"
  guestLock: false, // true when opened via a ?p= link — kiosk mode, no way out
  adminMode: false,
});

export async function initApp() {
  // which wedding? URL ?w=code wins, else the last one opened on this device
  let w = null;
  try {
    const params = new URL(window.location.href).searchParams;
    const qw = (params.get("w") || "").trim().toLowerCase();
    if (qw) {
      w = qw;
      await storage.set(WEDDING_KEY, qw);
    } else {
      const r = await storage.get(WEDDING_KEY);
      w = r && r.value ? r.value : null;
    }
    // ?p=rsvp or ?p=checkin locks the page to that guest function (kiosk mode)
    const p = (params.get("p") || "").toLowerCase();
    if (w && (p === "rsvp" || p === "checkin")) {
      app.guestMode = p;
      app.guestLock = true;
    }
    const join = params.get("join");
    if (w && join) app.joinToken = join;
  } catch (e) {
    w = null;
  }
  let s = null;
  try {
    const r = await storage.get(SESSION_KEY);
    s = r && r.value ? JSON.parse(r.value) : null;
  } catch (e) {}
  // sessions from before people & access named a role: map it to the person migrated from that role
  if (s && !s.personId && !s.admin && LEGACY_ROLES.includes(s.role)) s = { personId: LEGACY_ROLE_PERSON(s.role), wedding: s.wedding, at: s.at };
  // a saved session only counts for the wedding it belongs to
  if (!(s && (s.personId || s.admin) && s.wedding && s.wedding === w)) s = null;
  app.wedding = w;
  app.session = s;
}

export async function openWedding(code) {
  try {
    await storage.set(WEDDING_KEY, code);
  } catch (e) {}
  app.session = null;
  app.wedding = code;
}

export async function switchWedding() {
  try {
    await storage.delete(WEDDING_KEY);
    await storage.delete(SESSION_KEY);
  } catch (e) {}
  app.session = null;
  app.wedding = null;
}

// master control: jump straight into a wedding with full (couple-level) access
export async function enterWedding(code) {
  const s = { admin: true, wedding: code, at: Date.now() };
  try {
    await storage.set(WEDDING_KEY, code);
    await storage.set(SESSION_KEY, JSON.stringify(s));
  } catch (e) {}
  app.adminMode = false;
  app.wedding = code;
  app.session = s;
}

export async function login(personId) {
  const s = { personId, wedding: app.wedding, at: Date.now() };
  app.session = s;
  try {
    await storage.set(SESSION_KEY, JSON.stringify(s));
  } catch (e) {}
}

export async function logout() {
  app.session = null;
  try {
    await storage.delete(SESSION_KEY);
  } catch (e) {}
}

// invite link handled (or dismissed): drop ?join= so a reload doesn't reuse it
export function clearJoin() {
  app.joinToken = null;
  try {
    const u = new URL(window.location.href);
    u.searchParams.delete("join");
    window.history.replaceState(null, "", u.toString());
  } catch (e) {}
}
