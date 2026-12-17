// Which event is the main day. Its date IS the wedding date (settings.date).
// Stored explicitly as settings.mainEventId; older data without it falls back
// to the event dated on the wedding date, then one that looks like the wedding
// (named "Wedding…" or the 💒 icon), then the first event.
export function mainEvent(data) {
  const events = (data && data.events) || [];
  const s = (data && data.settings) || {};
  return (
    events.find((e) => e.id === s.mainEventId) ||
    (s.date && events.find((e) => e.date === s.date)) ||
    events.find((e) => /wedding/i.test(e.name || "") || e.icon === "💒") ||
    events[0] ||
    null
  );
}

// the wedding date: settings.date, else the main event's own date
export const weddingDate = (data) => ((data && data.settings && data.settings.date) || (mainEvent(data) || {}).date || "");
