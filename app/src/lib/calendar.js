// "Add to calendar" for guests: a Google Calendar link and an .ics file
// (Apple Calendar, Outlook). Times are wall-clock at the venue (settings.tz,
// Malaysia by default), so a guest abroad still gets the right moment.
import { weddingDate } from "./events.js";

const pad = (n) => String(n).padStart(2, "0");

// minutes the zone is ahead of UTC on that day
function tzOffset(date, tz) {
  try {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
    return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - date.getTime()) / 60000);
  } catch (e) {
    return 480;
  }
}
function atVenue(day, hhmm, tz) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  return new Date(guess - tzOffset(new Date(guess), tz) * 60000);
}
const utcStamp = (dt) => `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`;
const dayStamp = (day) => day.replace(/-/g, "");
function nextDay(day) {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
}
const isTime = (s) => /^\d{1,2}:\d{2}$/.test(s || "");

// the guest-facing event: null when the wedding has no date yet
export function weddingEvent(data, guestName = "") {
  const s = (data && data.settings) || {};
  const day = weddingDate(data);
  if (!day) return null;
  const tz = s.tz || "Asia/Kuala_Lumpur";
  let start = null, end = null;
  if (isTime(s.startTime)) {
    start = atVenue(day, s.startTime, tz);
    end = isTime(s.endTime) ? atVenue(day, s.endTime, tz) : new Date(start.getTime() + 4 * 3600000);
    if (end <= start) end = new Date(end.getTime() + 86400000); // ends after midnight
  }
  const links = [s.venueMaps && `Google Maps: ${s.venueMaps}`, s.venueWaze && `Waze: ${s.venueWaze}`].filter(Boolean);
  return {
    title: `${s.couple || "Our"} wedding`,
    day,
    start,
    end,
    location: s.venueName || "",
    details: [guestName && `Invitation: ${guestName}`, ...links].filter(Boolean).join("\n"),
  };
}

export function googleCalUrl(ev) {
  const dates = ev.start ? `${utcStamp(ev.start)}/${utcStamp(ev.end)}` : `${dayStamp(ev.day)}/${nextDay(ev.day)}`;
  const q = new URLSearchParams({ action: "TEMPLATE", text: ev.title, dates, details: ev.details, location: ev.location });
  return `https://calendar.google.com/calendar/render?${q}`;
}

const esc = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
export function icsText(ev, uid) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Wedding Book//RSVP//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}@wedding-book`,
    `DTSTAMP:${utcStamp(new Date())}`,
    ...(ev.start ? [`DTSTART:${utcStamp(ev.start)}`, `DTEND:${utcStamp(ev.end)}`] : [`DTSTART;VALUE=DATE:${dayStamp(ev.day)}`, `DTEND;VALUE=DATE:${nextDay(ev.day)}`]),
    `SUMMARY:${esc(ev.title)}`,
    ...(ev.location ? [`LOCATION:${esc(ev.location)}`] : []),
    ...(ev.details ? [`DESCRIPTION:${esc(ev.details)}`] : []),
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(ev.title)} is tomorrow`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}
export const icsHref = (ev, uid) => "data:text/calendar;charset=utf-8," + encodeURIComponent(icsText(ev, uid));
