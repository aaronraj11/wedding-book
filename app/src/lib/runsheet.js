// Run sheet: the minute-by-minute programme for each event.
//
// Stored in the wedding doc as
//   runsheet: [{ id, eventId, blocks: [Block] }]          one per event
//   Block = { id, name, items: [Item] }                   "Morning preparation", "Wedding ceremony"…
//   Item  = { id, time: "HH:MM" | "", dur: minutes | "", title, location, pic, notes, done }
// Items keep the order they were entered in: a run sheet often has parallel
// tracks (crew setup while the couple gets ready), so it is never auto-sorted.
import { uid } from "./utils.js";

export const newItem = (p = {}) => ({ id: "ri-" + uid(), time: "", dur: "", title: "", location: "", pic: "", notes: "", done: false, ...p });
export const newBlock = (name = "", items = []) => ({ id: "rb-" + uid(), name, items });

export const sheetFor = (data, eventId) => ((data && data.runsheet) || []).find((s) => s.eventId === eventId) || null;

// ---- time ---------------------------------------------------------------------
export const toMin = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  return m ? +m[1] * 60 + +m[2] : null;
};
export const fromMin = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
export function fmtTime(hhmm) {
  const m = toMin(hhmm);
  if (m === null) return "";
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export function fmtDur(d) {
  const n = Number(d);
  if (!d || !n) return "";
  const h = Math.floor(n / 60);
  const m = n % 60;
  return h ? `${h}h${m ? ` ${m}m` : ""}` : `${m} min`;
}

// a spreadsheet time cell: Excel day fraction, Date, "7:30 PM", "6.15PM", "15:00:00"
export function parseTime(v) {
  if (v === null || v === undefined || v === "") return "";
  if (v instanceof Date) return fromMin(v.getHours() * 60 + v.getMinutes());
  if (typeof v === "number") return v >= 0 && v < 1 ? fromMin(v * 1440) : "";
  const s = String(v).trim();
  const m = /^(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap])?\.?\s*m?\.?$/i.exec(s);
  if (!m) return "";
  let h = +m[1];
  const min = +m[2];
  if (h > 23 || min > 59) return "";
  if (m[3]) {
    const pm = m[3].toLowerCase() === "p";
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
  }
  return fromMin(h * 60 + min);
}

// "1hr 10 mins", "30 min", "3hr", 15 -> minutes
export function parseDur(v) {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return v > 0 ? Math.round(v) : "";
  const s = String(v).toLowerCase();
  const h = /(\d+(?:\.\d+)?)\s*h/.exec(s);
  const m = /(\d+)\s*m/.exec(s);
  if (!h && !m) return /^\s*\d+\s*$/.test(s) ? +s : "";
  return Math.round((h ? +h[1] * 60 : 0) + (m ? +m[1] : 0)) || "";
}

// items whose time is earlier than the timed item before them in the same block
export function outOfOrder(block) {
  const bad = new Set();
  let prev = null;
  for (const it of block.items) {
    const t = toMin(it.time);
    if (t === null) continue;
    if (prev !== null && t < prev) bad.add(it.id);
    prev = t;
  }
  return bad;
}

// what's on now and next, by clock time, across every block of the sheet
export function nowNext(sheet, nowMin) {
  let now = null;
  let next = null;
  for (const b of (sheet && sheet.blocks) || []) {
    for (const it of b.items) {
      const t = toMin(it.time);
      if (t === null) continue;
      if (t <= nowMin && (!now || t >= now.t)) now = { t, item: it, block: b };
      if (t > nowMin && (!next || t < next.t)) next = { t, item: it, block: b };
    }
  }
  return { now: now && now.item, next: next && next.item };
}

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ---- spreadsheet import --------------------------------------------------------
const COLS = {
  time: /^(time|start)/i,
  dur: /^(dur|length)/i,
  title: /^(programme|program|activity|item|event|what)/i,
  location: /^(location|venue|where|place)/i,
  pic: /^(pic|person|in charge|who|lead)/i,
  notes: /^(remark|note|detail|comment)/i,
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const clean = (v) => (v === null || v === undefined ? "" : v instanceof Date || typeof v === "number" ? v : String(v).replace(/\r/g, "").trim());
// cell text as trimmed non-empty lines; paragraphs keep one blank line between
const lines = (v) => text(v).split("\n").map((l) => l.trim()).filter((l) => l && !/^[/()\s]+$/.test(l));
const paras = (v) => text(v).split("\n").map((l) => l.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
// "MORNING PREPARATION" -> "Morning Preparation"; mixed case is left alone
const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/&-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : s);
const text = (v) => (v === null || v === undefined ? "" : String(v).replace(/\r/g, "").trim());

// "AARON & JOVITA … REHEARSAL - 13 SEPTEMBER 2027" -> "2027-09-13"
export function dateIn(s) {
  const m = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\s+(\d{4})/i.exec(s || "");
  if (!m) return "";
  const mo = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
  if (mo < 0) return "";
  return `${m[3]}-${String(mo + 1).padStart(2, "0")}-${String(+m[1]).padStart(2, "0")}`;
}

// one worksheet (rows of raw cell values, merges from SheetJS) -> blocks
export function parseRows(rows, merges = []) {
  rows = rows.map((r) => [...r]);
  // a value merged down several rows (a location spanning the morning) belongs to each row
  for (const mg of merges) {
    if (mg.e.r <= mg.s.r) continue;
    const v = rows[mg.s.r] && rows[mg.s.r][mg.s.c];
    if (v === "" || v === undefined || v === null) continue;
    for (let r = mg.s.r + 1; r <= mg.e.r; r++) {
      if (!rows[r]) rows[r] = [];
      if (rows[r][mg.s.c] === "" || rows[r][mg.s.c] === undefined) rows[r][mg.s.c] = v;
    }
  }
  const hIdx = rows.findIndex((r) => r.some((c) => COLS.time.test(text(c))) && r.some((c) => COLS.title.test(text(c))));
  if (hIdx < 0) return null;
  const col = {};
  rows[hIdx].forEach((c, i) => {
    const s = text(c);
    for (const [k, re] of Object.entries(COLS)) if (col[k] === undefined && re.test(s)) col[k] = i;
  });
  const get = (r, k) => (col[k] === undefined ? "" : clean(r[col[k]]));

  const blocks = [];
  let block = null;
  let last = null;
  let ended = false;
  let date = "";
  for (const r of rows.slice(hIdx + 1)) {
    const cells = r.map(text).filter(Boolean);
    if (!cells.length) continue;
    const rawTime = get(r, "time");
    const time = parseTime(rawTime);
    // a long multi-line programme cell (4+ lines): first line is the title, the rest are notes
    const tl = lines(get(r, "title"));
    // (a numbered list of tasks becomes one line: "Sound system setup · Deco final check")
    const numbered = tl.length > 1 && tl.every((l) => /^\d+[.)]\s*/.test(l));
    const split = !numbered && tl.length > 3;
    const title = numbered ? tl.map((l) => l.replace(/^\d+[.)]\s*/, "")).join(" · ") : split ? tl[0] : tl.join("\n");
    const extra = split ? tl.slice(1).join("\n") : "";
    // a heading row: one text merged across the row from the left ("MORNING PREPARATION")
    const first = r.findIndex((c) => text(c));
    if (!time && new Set(cells).size === 1 && (first === col.time || first < col.title)) {
      const name = cells[0];
      date = date || dateIn(name);
      block = newBlock(titleCase(name.replace(/\s*[-–]\s*\d{1,2}(?:st|nd|rd|th)?\s+[a-z]+\s+\d{4}\s*$/i, "")));
      blocks.push(block);
      last = null;
      ended = false;
      continue;
    }
    if (ended) continue; // sign-off lines under "End"
    const pic = lines(get(r, "pic")).join(" / ").replace(/\s*\/\s*$/, "");
    let notes = paras(get(r, "notes"));
    const location = lines(get(r, "location")).join(", ");
    if (!time && !title) {
      // a follow-on row (song, lighting cue) belongs to the item above
      if (last) {
        if (pic && !last.pic.includes(pic)) last.pic = last.pic ? `${last.pic} / ${pic}` : pic;
        if (notes) last.notes = last.notes ? `${last.notes}\n${notes}` : notes;
      }
      continue;
    }
    if (extra) notes = notes ? `${extra}\n\n${notes}` : extra;
    if (!block) {
      block = newBlock("Programme");
      blocks.push(block);
    }
    const it = newItem({
      time,
      dur: parseDur(get(r, "dur")),
      title: title || notes.split("\n")[0],
      location,
      pic,
      notes: title ? notes : notes.split("\n").slice(1).join("\n").trim(),
    });
    block.items.push(it);
    last = it;
    if (/^end\b/i.test(title)) ended = true;
  }
  return { blocks: blocks.filter((b) => b.items.length), date };
}

// an AM time sitting between two PM times in the same block is a typo for PM
export function fixAmPm(blocks) {
  const fixes = [];
  for (const b of blocks) {
    const timed = b.items.filter((it) => toMin(it.time) !== null);
    for (let i = 1; i < timed.length - 1; i++) {
      const t = toMin(timed[i].time);
      const p = toMin(timed[i - 1].time);
      const n = toMin(timed[i + 1].time);
      if (t < 720 && p >= 720 && n >= 720 && t + 720 >= p && t + 720 <= n) {
        const was = fmtTime(timed[i].time);
        timed[i].time = fromMin(t + 720);
        fixes.push(`${timed[i].title || "Item"}: ${was} → ${fmtTime(timed[i].time)}`);
      }
    }
  }
  return fixes;
}

// SheetJS workbook -> one entry per tab that looks like a run sheet
export function parseWorkbook(XLSX, wb) {
  const out = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
    const parsed = parseRows(rows, ws["!merges"] || []);
    if (!parsed || !parsed.blocks.length) continue;
    const fixes = fixAmPm(parsed.blocks);
    const warnings = [];
    for (const b of parsed.blocks) {
      const bad = outOfOrder(b);
      for (const it of b.items) if (bad.has(it.id)) warnings.push(`${it.title || "Item"} at ${fmtTime(it.time)} comes before the item above it`);
    }
    out.push({
      tab: name,
      label: name.replace(/\s*\(.*?\)\s*$/, "").trim() || name,
      blocks: parsed.blocks,
      date: parsed.date,
      count: parsed.blocks.reduce((s, b) => s + b.items.length, 0),
      fixes,
      warnings,
    });
  }
  return out;
}

// best existing event for a tab name: same word in the name, "Wedding" -> the main event
export function matchEvent(events, label, mainId) {
  const l = label.toLowerCase();
  const words = l.split(/[^a-z]+/).filter((w) => w.length > 2);
  const hit = events.find((e) => {
    const n = (e.name || "").toLowerCase();
    return n === l || words.some((w) => n.includes(w));
  });
  if (hit) return hit.id;
  if (/wedding|ceremony|main|day/.test(l) && mainId) return mainId;
  return "new";
}

export function iconFor(label) {
  const l = label.toLowerCase();
  if (/rehears|practi/.test(l)) return "⛪";
  if (/deco|setup|set up|flower/.test(l)) return "🌼";
  if (/dinner|lunch|reception|banquet/.test(l)) return "🍽️";
  if (/photo/.test(l)) return "📸";
  if (/tea/.test(l)) return "🫖";
  return "🎉";
}
