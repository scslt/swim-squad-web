// Calendar files (.ics) for meets, deadlines and club events. A web app can't write to the iPhone's
// calendar, so it hands over a file and iOS offers to add the events. Event ids are stable, so adding a
// meet again after its times change updates it in calendars that honour UIDs (iOS may add a copy instead).
// Ported from the iOS app's SwimKit/Planners.swift (meetCalendarEvent and friends).
import { clock, clocks, minutes, swimmerDates, swimmerSessions, sessionMark, addDays } from "./logic.js";

const pad = (n) => String(n).padStart(2, "0");
const hm = (m) => pad(Math.floor(m / 60)) + ":" + pad(m % 60);

/** A meet's day as a calendar event: from arrival (or first warm-up) to the end of his last racing block. */
export function meetEvent(E, m, d) {
  const v = E.venue(m.venue);
  const ents = (m.entries || []).filter((e) => (!e.date || e.date === d) && !["withdrawn", "rejected"].includes(e.status));
  const mySess = (m.sessions || []).filter((s) => s.date === d && (!(m.entries || []).length || m.entries.some((e) => String(e.session) === String(s.session))));
  const arrive = (m.key_times || []).find((k) => /arriv|poolside|warm/i.test(k.label));
  let start = clock(arrive && arrive.value);
  if (!start) {
    const w = mySess.map((s) => clock(s.warm_up)).filter(Boolean).sort();
    start = w[0] || null;
  }
  let end = null;
  // Every racing/finish key time counts (one per session at some meets); the event ends at the latest.
  for (const k of m.key_times || []) {
    if (!/racing|finish/i.test(k.label)) continue;
    const ts = clocks(k.value);
    const last = ts[ts.length - 1];
    if ((ts.length > 1 || /finish/i.test(k.label)) && last && (!end || minutes(last) > minutes(end))) end = last;
  }
  if (!end) { const f = mySess.map((s) => clock(s.finish)).filter(Boolean).sort(); end = f[f.length - 1] || null; }
  const notes = [];
  let title = "🏊 " + (m.short || m.name), estimate = false;
  if (start) {
    if (!end || minutes(end) <= minutes(start)) { end = hm(Math.min(minutes(start) + 240, 23 * 60 + 59)); estimate = true; notes.push("Finish time is an estimate."); }
  } else {
    start = "09:00"; end = "17:00"; title += " (times TBC)";
    notes.push("Times are an estimate until the real times are known.");
  }
  if (ents.length) notes.push("Races: " + ents.map((e) => (e.event_no ? "#" + e.event_no + " " : "") + e.event).join(", "));
  for (const k of m.key_times || []) notes.push(k.label + ": " + k.value);
  return { uid: `meet-${m.id}-${d}`, title, date: d, start, end, estimate,
    location: v ? [v.name, v.address].filter(Boolean).join(", ") : m.venue_text || null, notes: notes.join("\n") };
}

export function deadlineEvent(E, x) {
  const by = clock(x.time);
  const start = by ? hm(Math.max(minutes(by) - 60, 0)) : "09:00";
  const end = by || "09:15";
  return { uid: `deadline-${x.meetId || "club"}-${x.date}-${E.shortWhat(x.what).replace(/\W+/g, "-").slice(0, 40)}`,
    title: "Due" + (x.time ? " by " + x.time : "") + ": " + (x.meet === "Club" ? "" : x.meet + " ") + E.shortWhat(x.what),
    date: x.date, start, end, location: null, notes: x.what, alarm: -24 * 60 };
}

export function clubEventEvent(E, e) {
  const st = clock(e.start), en = clock(e.end);
  const v = E.venue(e.venue);
  return { uid: `event-${e.id}`, title: e.title + (st ? "" : " (time TBC)"), date: e.date, start: st || "09:00",
    end: en && st && minutes(en) > minutes(st) ? en : st ? hm(Math.min(minutes(st) + 60, 23 * 60 + 59)) : "10:00",
    location: v ? [v.name, v.address].filter(Boolean).join(", ") : e.venue_text || null, notes: e.detail || "" };
}

/** One training session (from swimmerSessions) as a calendar event. */
export function trainingEvent(E, s) {
  const v = E.venue(s.venue), start = clock(s.start), end = clock(s.end);
  const c = s.changeId ? E.D.training.changes.find((x) => x.id === s.changeId) : null;
  const extra = c && sessionMark(E, s.date, s, c).mark === "extra";
  return { uid: `training-${s.date}-${start.replace(":", "")}`, title: "🏊 " + ((c && c.title) || (extra ? "Extra training" : "Training")), date: s.date, start,
    end: end && minutes(end) > minutes(start) ? end : hm(Math.min(minutes(start) + 60, 23 * 60 + 59)),
    location: v ? [v.name, v.address].filter(Boolean).join(", ") : null, notes: (c && c.reason) || "" };
}

/**
 * The calendar events for one panel, by its route: "session:0:2027-01-07", "change:<id>", "event:<id>" or "meet:<id>".
 * Empty when there's nothing to add: it's over, cancelled, has no date yet, or he isn't going.
 */
export function eventsFor(E, route) {
  const [kind, id, day] = String(route).split(":");
  const ahead = (d) => E.days(d) >= 0;
  if (kind === "session") return day && ahead(day) ? swimmerSessions(E, day).filter((s) => s.regularIndex === +id).map((s) => trainingEvent(E, s)) : [];
  if (kind === "change") {
    const c = (E.D.training.changes || []).find((x) => x.id === id);
    return c && ahead(c.date) ? swimmerSessions(E, c.date).filter((s) => s.changeId === id && clock(s.start)).map((s) => trainingEvent(E, s)) : [];
  }
  if (kind === "event") {
    const e = (E.D.events || []).find((x) => x.id === id);
    if (!e || e.date_tbc || !e.date || !ahead(e.date) || E.absentOn("event", e.date, e.id, e.start)) return [];
    if (e.kind !== "deadline") return [clubEventEvent(E, e)];
    const x = E.allDeadlines().find((k) => !k.meetId && k.date === e.date && k.what === e.title);
    return x && !x.done ? [deadlineEvent(E, x)] : [];
  }
  if (kind === "meet") {
    const m = (E.D.meets || []).find((x) => x.id === id);
    if (!m || m.status === "cancelled") return [];
    return swimmerDates(m).filter((d) => ahead(d) && !E.absentOn("meet", d, m.id)).map((d) => meetEvent(E, m, d));
  }
  return [];
}

/** Everything coming up that belongs in a calendar, for the next `weeks` weeks: meets he's going to, deadlines, club events. */
export function upcomingEvents(E, weeks = 12) {
  const until = addDays(E, E.todayIso, weeks * 7), from = E.todayIso;
  const inRange = (d) => d >= from && d <= until;
  const out = [];
  for (const m of E.upcomingMeets()) for (const d of swimmerDates(m)) if (inRange(d) && !E.absentOn("meet", d, m.id)) out.push(meetEvent(E, m, d));
  for (const x of E.allDeadlines()) if (inRange(x.date) && !x.done && !x.optional && !x.skipped) out.push(deadlineEvent(E, x));
  for (const e of E.D.events || []) {
    if (e.kind === "deadline" || e.date_tbc || !inRange(e.date) || E.squadMatch(e.squads, e.date) === false || E.absentOn("event", e.date, e.id, e.start)) continue;
    out.push(clubEventEvent(E, e));
  }
  return out.sort((a, b) => (a.date + a.start < b.date + b.start ? -1 : 1));
}

// ---------- the file ----------

/** Events as text that fits in a web address, and back. What comes back is checked: an address can be typed by anyone. */
export function packEvents(events) {
  let bin = "";
  for (const b of new TextEncoder().encode(JSON.stringify(events))) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unpackEvents(text) {
  let list;
  try { list = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))); } catch { return []; }
  if (!Array.isArray(list)) return [];
  const time = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t), str = (s, n) => (typeof s === "string" ? s.slice(0, n) : "");
  return list.slice(0, 200).filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && time(e.start) && time(e.end) && typeof e.title === "string")
    .map((e) => ({ uid: str(e.uid, 120).replace(/[^\w.-]/g, ""), title: str(e.title, 200), date: e.date, start: e.start, end: e.end,
      location: str(e.location, 300) || null, notes: str(e.notes, 4000), alarm: Number.isInteger(e.alarm) ? e.alarm : undefined }));
}

const escText = (s) => String(s ?? "").replace(/\r/g, "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c);
/** Lines longer than 75 bytes are folded, as the format requires. */
function fold(line) {
  const out = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = " " + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}
const stamp = (d, t) => d.replace(/-/g, "") + "T" + t.replace(":", "") + "00";

/** A calendar file. Times are local (floating), which is what a family calendar wants. */
export function calendarFile(events, now = new Date()) {
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Swim Squad//Web app//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const e of events) {
    L.push("BEGIN:VEVENT", "UID:" + e.uid + "@swimsquad", "DTSTAMP:" + dtstamp,
      "DTSTART:" + stamp(e.date, e.start), "DTEND:" + stamp(e.date, e.end), "SUMMARY:" + escText(e.title));
    if (e.location) L.push("LOCATION:" + escText(e.location));
    if (e.notes) L.push("DESCRIPTION:" + escText(e.notes));
    if (e.alarm != null) L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + escText(e.title), `TRIGGER:-PT${Math.abs(e.alarm)}M`, "END:VALARM");
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}
