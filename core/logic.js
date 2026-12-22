// The app's own models, built on the dashboard's engine (E = createEngine(...)).
// Ported from the iOS app's SwimKit/Simple.swift (Week, Meets, Times, a meet as a timeline, the PB grid).
// Everything here is plain data for the screens: no HTML.
//
// Squad rule: only what concerns the swimmer's own squad (or everyone) is shown. The engine already drops other
// squads' training changes and club events from its agenda; here, anything tagged for another squad is skipped.

// ---------- small helpers ----------

/** The first clock time in a text: "Sun 29 Nov 10:10–10:25" → "10:10". */
export function clock(text) {
  const m = String(text ?? "").match(/(?:^|[^\d])(\d{1,2})[:.](\d{2})(?!\d)/);
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h < 24 && mi < 60 ? String(h).padStart(2, "0") + ":" + m[2] : null;
}
export const minutes = (t) => (t ? +t.slice(0, 2) * 60 + +t.slice(3, 5) : 24 * 60);
/** Every clock time in a text, in order ("11:15 to c.13:11" → ["11:15", "13:11"]). */
export function clocks(text) {
  return String(text ?? "").replace(/\bto\b/g, "–").split(/[–\-,;]/).map(clock).filter(Boolean);
}

const LONG_DAYS = { Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" };
const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function dateParts(E, iso) {
  const d = E.pd(iso);
  return { day: d.getDate(), month: d.getMonth(), year: d.getFullYear(), wd: E.WDAYS[d.getDay()], monthShort: E.MONTHS[d.getMonth()], monthLong: LONG_MONTHS[d.getMonth()] };
}
export const addDays = (E, iso, n) => E.iso(E.addDays(E.pd(iso), n));
export const weekdayLong = (E, iso) => LONG_DAYS[dateParts(E, iso).wd];
export function startOfWeek(E, iso) {
  const wd = E.pd(iso).getDay();
  return addDays(E, iso, -((wd + 6) % 7));
}
/** A pool's name short enough for one line: "Holly Hill Leisure Centre" → "Holly Hill", "The Mountbatten Centre" → "Mountbatten". */
export function shortPlace(name) {
  if (!name) return null;
  const s = String(name).replace(/^the\s+/i, "").replace(/\s+(swimming pool|pool|leisure centre|sports centre|centre)$/i, "").trim();
  return s || name;
}
export const swimmerDates = (m) => m.swimmer_dates || m.dates;
export const lastDate = (m) => m.dates[m.dates.length - 1];

/** "today", "tomorrow", "in 41 days", "3 days ago". */
export function inDays(n) {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
/** The big countdown: { number: "13", unit: "days" }, or { number: null, unit: "Today" }. */
export function countdown(n) {
  if (n === 0) return { number: null, unit: "Today" };
  if (n === 1) return { number: null, unit: "Tomorrow" };
  return { number: String(Math.abs(n)), unit: Math.abs(n) === 1 ? "day" : "days" };
}
/** The meet's name without a trailing year. */
export const displayName = (m) => m.name.replace(/\s+(19|20)\d{2}$/, "") || m.name;
/** Engine pill ([cls, label, icon]) → { tone, label }. */
export const tone = (p) => ({ tone: { good: "good", warn: "warn", serious: "warn", crit: "crit", info: "info", new: "info" }[p[0]] || "neutral", label: p[1] });

// ---------- training ----------

/** The regular sessions that would normally run that weekday (ignoring changes). */
export function normalSessions(E, d) {
  const wd = dateParts(E, d).wd;
  return (E.D.training.regular || [])
    .map((r, index) => ({ ...r, index }))
    .filter((r) => r.day.slice(0, 3) === wd && (!r.from || d >= r.from) && (!r.until || d <= r.until));
}

/** The training change that takes a regular session out on a date (cancelled, or a changed day), if any. As the engine's regularOn. */
export function changeRemoving(E, r, d) {
  return E.changesOn(d).find((c) => {
    if (c.type === "changed") return Array.isArray(c.squads) ? E.squadsHit(c.squads, r, d) : true;
    if (c.type !== "cancelled") return false;
    if (!(c.sessions || []).length) return E.squadsHit(E.squadsOf(c), r, d);
    return c.sessions.some((p) => E.sameSession(p, r) && E.squadsHit(p.squads || (c.squads !== "all" ? c.squads : null), r, d));
  }) || null;
}

/** His sessions on a date: regular (after changes) plus changed/extra sessions for his squad, minus absences. As swimmerSessionsOn, with where each came from. */
export function swimmerSessions(E, d) {
  const out = [];
  for (const r of normalSessions(E, d)) {
    if (changeRemoving(E, r, d) || E.absentOn("training", d, null, r.start)) continue;
    out.push({ date: d, start: r.start, end: r.end, venue: r.venue, squads: r.squads, note: r.note, regularIndex: r.index, changeId: null });
  }
  for (const c of E.changesOn(d)) {
    if (c.type !== "changed" && c.type !== "extra") continue;
    for (const x of c.sessions || []) {
      const mm = E.squadMatch(x.squads, d);
      if ((mm === true || mm === null) && x.start && !E.absentOn("training", d, null, x.start)) {
        out.push({ date: d, start: x.start, end: x.end, venue: x.venue, squads: x.squads, note: c.title || x.note, regularIndex: null, changeId: c.id });
      }
    }
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : 1));
}

// ---------- meets ----------

/** The day his racing at this meet that's still ahead starts (the first day once it's over). */
export function raceDay(E, m) {
  const ds = swimmerDates(m);
  return ds.find((d) => E.days(d) >= 0) || ds[0];
}

/** His sessions at a meet on a day: the ones his entries name, else every session that day. */
export function mySessions(E, m, d) {
  const ds = swimmerDates(m);
  const only = ds.length === 1;
  const mine = new Set((m.entries || []).filter((e) => !e.date || e.date === d).map((e) => e.session).filter(Boolean).map(String));
  const day = (m.sessions || []).filter((s) => (s.date ? s.date === d : only));
  return mine.size ? day.filter((s) => mine.has(String(s.session))) : day;
}

/** Warm-up for the sessions he swims on a day ("08:20"), or null while it isn't known. */
export function warmUp(E, m, d) {
  const s = mySessions(E, m, d)[0];
  if (s) return clock(s.warm_up);
  const k = (m.key_times || []).find((x) => /warm/i.test(x.label));
  return clock(k && k.value);
}

/** The next race day: the first entered/selected upcoming meet, on the first day he's swimming and not away. */
export function nextRace(E) {
  for (const m of E.upcomingMeets()) {
    if (m.status !== "entered" && m.status !== "selected") continue;
    const d = swimmerDates(m).find((x) => E.days(x) >= 0 && !E.absentOn("meet", x, m.id));
    if (!d) return null;
    const races = (m.entries || []).filter((e) => !e.date || e.date === d).length;
    return { meet: m, date: d, days: E.days(d), warmUp: warmUp(E, m, d), races };
  }
  return null;
}

// ---------- Week ----------

/** Everything that concerns him on one day, in time order. */
/**
 * The next race when it's today or tomorrow: what's next on the day (by the clock, `nowMin` minutes after midnight),
 * how many things to bring, and the pool. Null otherwise. Drives the race-day card at the top of Week.
 */
export function raceSoon(E, nowMin) {
  const nx = nextRace(E);
  if (!nx || nx.days > 1) return null;
  const plan = meetPlan(E, nx.meet.id);
  const stepsOn = (date) => { const day = plan && plan.days.find((d) => d.date === date); return day ? day.steps.filter((x) => x.time) : []; };
  const base = { bring: plan ? plan.bring.length : 0, venue: plan ? plan.venue : null };
  const steps = stepsOn(nx.date);
  if (nx.days === 1) return { ...nx, ...base, next: steps[0] || null, now: null, done: false };
  const next = steps.find((x) => minutes(x.time) >= nowMin) || null;
  // In a racing session (for up to three hours after it starts, when the data has no finish time): say so.
  const cur = steps.filter((x) => minutes(x.time) <= nowMin).pop();
  const now = cur && cur.races.length && nowMin - minutes(cur.time) <= 180 ? cur : null;
  const done = steps.length > 0 && !next && !now;
  if (done) {
    // Day one of a multi-day meet is over: show tomorrow's day two instead.
    const m = nx.meet;
    const d2 = swimmerDates(m).find((x) => E.days(x) === 1 && !E.absentOn("meet", x, m.id));
    if (d2) {
      const s2 = stepsOn(d2);
      return { ...nx, ...base, date: d2, days: 1, warmUp: warmUp(E, m, d2), races: (m.entries || []).filter((e) => !e.date || e.date === d2).length, next: s2[0] || null, now: null, done: false };
    }
  }
  return { ...nx, ...base, next, now, done };
}

/**
 * What a club change means for one of his sessions, compared with his usual week: an extra session, a different time
 * or pool ("was 17:30"), or nothing at all (mark null: the club changed the day, but not for him). The one place this
 * is decided, so a day in Week and the panel it opens can't disagree.
 */
export function sessionMark(E, d, s, c) {
  const norm = normalSessions(E, d);
  if (c.type === "extra" || !norm.length) return { mark: "extra", was: null };
  if (norm.some((r) => clock(r.start) === clock(s.start) && (!r.venue || !s.venue || r.venue === s.venue))) return { mark: null, was: null };
  const sameTime = norm.find((r) => clock(r.start) === clock(s.start));
  return { mark: "changed", was: sameTime ? "usually " + shortPlace(E.vshort(E.venue(sameTime.venue))) : "was " + norm.map((r) => clock(r.start) || r.start).join(", ") };
}
const trainingTitle = (c, mark) => (c && c.title) || (mark === "extra" ? "Extra training" : "Training");

export function weekLines(E, d) {
  const out = [];
  const put = (sort, line) => out.push({ sort, n: out.length, line });   // sort: minutes since midnight

  const sessions = swimmerSessions(E, d);
  for (const s of sessions) {
    const c = s.changeId ? E.D.training.changes.find((x) => x.id === s.changeId) : null;
    const { mark, was } = c ? sessionMark(E, d, s, c) : { mark: null, was: null };
    const title = trainingTitle(c, mark);
    put(minutes(clock(s.start)), {
      id: `tr-${d}-${s.start}-${s.venue || ""}`, category: "train", title, time: clock(s.start) || s.start, end: clock(s.end) || null,
      place: shortPlace(E.vshort(E.venue(s.venue))), mark, was,
      route: c ? `change:${c.id}` : `session:${s.regularIndex}:${d}`,
    });
  }
  // His usual sessions that aren't happening: cancelled or replaced by the club, or he's away.
  for (const r of normalSessions(E, d)) {
    const id = `tr-off-${d}-${r.start}`;
    const c = changeRemoving(E, r, d);
    const place = shortPlace(E.vshort(E.venue(r.venue)));
    if (c) {
      if (c.type === "changed" && sessions.length) continue;      // the replacement is shown above
      put(minutes(r.start), { id, category: "train", title: "Training", time: r.start, place, mark: "cancelled", reason: c.reason || null, route: `change:${c.id}` });
    } else if (E.absentOn("training", d, null, r.start)) {
      put(minutes(r.start), { id, category: "train", title: "Training", time: r.start, place, mark: "notGoing", route: `session:${r.index}:${d}` });
    }
  }
  // Meets on a day he swims (or would have).
  for (const m of E.D.meets || []) {
    if (!swimmerDates(m).includes(d) || m.status === "cancelled" || m.status === "not-entered") continue;
    const wu = warmUp(E, m, d);
    put(wu ? minutes(wu) - 1 : minutes(null), {
      id: `meet-${m.id}-${d}`, category: "meet", title: m.short || m.name, time: wu,
      place: shortPlace(E.vshort(E.venue(m.venue))) || m.venue_text || null, mark: E.absentOn("meet", d, m.id) ? "notGoing" : null, route: `meet:${m.id}`,
    });
  }
  // Club and social events for his squad or everyone (club deadlines are to-dos, not events).
  for (const e of E.D.events || []) {
    if (e.date !== d || e.date_tbc || e.kind === "deadline" || E.squadMatch(e.squads, d) === false) continue;
    put(minutes(clock(e.start)), {
      id: `ev-${e.id}`, category: e.kind === "social" ? "social" : "club", title: e.title, time: clock(e.start),
      place: shortPlace(E.vshort(E.venue(e.venue))) || e.venue_text || null, mark: E.absentOn("event", d, e.id, e.start) ? "notGoing" : null, route: `event:${e.id}`,
    });
  }
  return out.sort((a, b) => (a.sort === b.sort ? a.n - b.n : a.sort - b.sort)).map((x) => ({ ...x.line, off: x.line.mark === "cancelled" || x.line.mark === "notGoing" }));
}

/** "19–25 October" or "26 Oct – 1 Nov". */
export function weekRange(E, monday) {
  const sun = addDays(E, monday, 6);
  const a = dateParts(E, monday), b = dateParts(E, sun);
  return a.month === b.month ? `${a.day}–${b.day} ${a.monthLong}` : `${a.day} ${a.monthShort} – ${b.day} ${b.monthShort}`;
}
/** The same, short: "23–29 Nov", for the week switcher under "This week". */
export function weekRangeShort(E, monday) {
  const sun = addDays(E, monday, 6);
  const a = dateParts(E, monday), b = dateParts(E, sun);
  return a.month === b.month ? `${a.day}–${b.day} ${a.monthShort}` : `${a.day} ${a.monthShort} – ${b.day} ${b.monthShort}`;
}
export function weekTitle(E, monday) {
  const n = E.pd(startOfWeek(E, E.todayIso)).getTime();
  const k = Math.round((E.pd(monday).getTime() - n) / (7 * 86400000));
  return k === 0 ? "This week" : k === 1 ? "Next week" : k === -1 ? "Last week" : weekRange(E, monday);
}

/** The Week tab: Monday to Sunday of the week containing `d`. */
export function week(E, d) {
  const monday = startOfWeek(E, d);
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const date = addDays(E, monday, i);
    const p = dateParts(E, date);
    return { date, isToday: date === E.todayIso, wd: p.wd, day: p.day, lines: weekLines(E, date) };
  });
  return { monday, range: weekRange(E, monday), title: weekTitle(E, monday), isThisWeek: monday === startOfWeek(E, E.todayIso), days };
}

/** The key a to-do is ticked by on this device. */
export const tickKey = (d) => `${d.meetId || "club"}|${d.date}|${d.what}`;

/** What needs doing, soonest first: deadlines in the next 60 days, "selected?" checks, missing results. */
export function todos(E, ticked = new Set()) {
  const out = [];
  for (const d of E.allDeadlines()) {
    const n = E.days(d.date), key = tickKey(d);
    if (d.done || d.optional || d.skipped || n < 0 || n > 60 || ticked.has(key)) continue;
    const isEntry = /entry|enter/i.test(d.what);
    const what = E.shortWhat(d.what);
    const title = isEntry ? "Enter " + d.meet : d.meet === "Club" ? what : d.meet + ": " + what;
    const p = dateParts(E, d.date);
    const due = n === 0 ? "today" : n === 1 ? "tomorrow" : n < 7 ? "by " + p.wd : `by ${p.day} ${p.monthShort}`;
    const ev = d.meetId ? null : (E.D.events || []).find((e) => e.kind === "deadline" && e.date === d.date && e.title === d.what);
    out.push({ id: "dl-" + key, sort: n, title, due, urgent: n <= 2, tickKey: key, link: d.link || null, route: d.meetId ? `meet:${d.meetId}` : ev ? `event:${ev.id}` : null });
  }
  for (const m of E.upcomingMeets()) {
    const first = swimmerDates(m)[0];
    if (m.status === "tbc" && E.days(first) <= 60) {
      out.push({ id: "sel-" + m.id, sort: E.days(first) + 0.5, title: (m.short || m.name) + ": selected?", due: "waiting to hear from the club", wait: true, urgent: false, tickKey: null, route: `meet:${m.id}` });
    }
  }
  for (const m of E.D.meets || []) {
    if (m.status === "completed" && m.results_published !== false && !E.meetAbsence(m) && !E.meetResults(m).length && m.results_note && E.days(lastDate(m)) >= -30) {
      out.push({ id: "res-" + m.id, sort: 90, title: (m.short || m.name) + ": results", due: "not out yet", wait: true, urgent: false, tickKey: null, route: `meet:${m.id}` });
    }
  }
  return out.map((x, i) => ({ x, i })).sort((a, b) => (a.x.sort === b.x.sort ? a.i - b.i : a.x.sort - b.x.sort)).map((y) => y.x);
}

/** To-dos the parent has ticked that are still current (due from a week ago on): kept so a tick can be undone. */
export function doneTodos(E, ticked = new Set()) {
  const out = [];
  for (const d of E.allDeadlines()) {
    const n = E.days(d.date), key = tickKey(d);
    if (!ticked.has(key) || d.optional || d.skipped || n < -7 || n > 60) continue;
    const isEntry = /entry|enter/i.test(d.what);
    const what = E.shortWhat(d.what);
    const ev = d.meetId ? null : (E.D.events || []).find((e) => e.kind === "deadline" && e.date === d.date && e.title === d.what);
    out.push({ id: "dl-" + key, sort: n, title: isEntry ? "Enter " + d.meet : d.meet === "Club" ? what : d.meet + ": " + what, due: null, urgent: false, tickKey: key, route: d.meetId ? `meet:${d.meetId}` : ev ? `event:${ev.id}` : null });
  }
  return out.sort((a, b) => a.sort - b.sort);
}

/** The last date with anything planned from today on (at least five weeks ahead). */
export function agendaLastDate(E) {
  let last = addDays(E, E.todayIso, 34);
  for (const i of E.buildAgenda()) {
    if (i.type === "club" && i.item && i.item.date_tbc) continue;
    const end = i.end || i.date;
    if (end > last) last = end;
  }
  return last;
}

/** Weeks from this one to the last with anything planned, each with what stands out (training is every week, so only cancellations). */
export function weekJumps(E) {
  const first = startOfWeek(E, E.todayIso);
  const lastMon = startOfWeek(E, agendaLastDate(E));
  const n = Math.min(Math.max(Math.round((E.pd(lastMon) - E.pd(first)) / (7 * 86400000)), 5), 60);
  const out = [];
  for (let i = 0; i <= n; i++) {
    const mon = addDays(E, first, i * 7);
    const names = [], offs = [];
    let hasMeet = false, trains = false;
    for (let k = 0; k < 7; k++) {
      const d = addDays(E, mon, k);
      for (const l of weekLines(E, d)) {
        const wd = dateParts(E, d).wd;
        let name;
        if (l.category === "train") {
          if (l.mark === "cancelled") { offs.push({ wd, reason: l.reason }); continue; }
          if (!l.off) trains = true;
          if (l.mark === "extra") name = "Extra training " + wd;
          else if (l.mark === "changed") name = "Training moved " + wd;
          else continue;
        } else {
          if (l.off) continue;                                        // he's not going: not a highlight
          if (l.category === "meet") hasMeet = true;
          name = l.title;
        }
        if (!names.includes(name)) names.push(name);
      }
    }
    // One phrase for the sessions that are off, not one each: "No training: Christmas break".
    if (offs.length) {
      const why = offs[0].reason && offs.every((o) => o.reason === offs[0].reason) ? offs[0].reason : null;
      names.push(offs.length > 1 && !trains ? "No training" + (why ? ": " + why : "") : "No training " + offs.map((o) => o.wd).join(", "));
    }
    out.push({ monday: mon, offset: i, title: weekTitle(E, mon), range: weekRange(E, mon), highlights: names, hasMeet, isThisWeek: i === 0 });
  }
  return out;
}

// ---------- Meets tab ----------

export function statusOf(E, m) {
  return E.meetAbsence(m) ? { tone: "crit", label: "Not going" } : tone(E.meetStatus(m));
}

function isPBSwim(E, r) {
  const best = E.pbFor(r.event, r.course || "SC", null, { all: !E.isOfficial(r) });
  if (best && best.r === r) return true;
  const p = E.prevBest(r);
  return E.isOfficial(r) && p != null && E.sec(r.time) < p;
}

/** One word (or two) for how a past meet went: "2 PBs", "Swam", "Didn't go". */
export function pastOutcome(E, h) {
  const label = h.outcome[1];
  if (label !== "Swam") return { tone: "neutral", label: label.replace(/:.*/, "").replace(/'/g, "’") };
  const pbs = (h.res || []).filter((r) => isPBSwim(E, r)).length;
  return pbs ? { tone: "good", label: pbs === 1 ? "1 PB" : `${pbs} PBs` } : { tone: "good", label: "Swam" };
}

export function meetsOverview(E) {
  const next = nextRace(E);
  const comingUp = (E.D.meets || [])
    .filter((m) => E.days(lastDate(m)) >= 0 && m.status !== "cancelled" && (!next || m.id !== next.meet.id))
    .sort((a, b) => (swimmerDates(a)[0] < swimmerDates(b)[0] ? -1 : 1))
    .map((m) => ({ id: m.id, date: raceDay(E, m), name: m.short || m.name, status: statusOf(E, m), off: !!E.meetAbsence(m), route: `meet:${m.id}` }));
  const past = E.historyRows().filter((h) => !h.club && E.days(h.date) < 0).map((h) => {
    const status = pastOutcome(E, h);
    return { id: "past-" + (h.meet ? h.meet.id : h.key || h.name), date: h.date, name: h.meet ? h.meet.short || h.meet.name : h.name, status,
      off: !/Swam|PB/.test(status.label), route: h.meet ? `meet:${h.meet.id}` : "season" };
  });
  const season = E.seasonOf(E.todayIso);
  const swam = past.filter((p) => !p.off && E.seasonOf(p.date) === season).length;
  const medals = E.medalRes().filter((r) => E.seasonOf(r.date) === season).length;
  const spent = E.spendItems().filter((x) => E.seasonOf(x.date) === season && x.paid).reduce((s, x) => s + x.amount, 0);
  const bits = [`${swam} ${swam === 1 ? "meet" : "meets"}`];
  if (medals) bits.push(`${medals} ${medals === 1 ? "medal" : "medals"}`);
  if (spent) bits.push(E.money(spent));
  return { next, nextStatus: next ? statusOf(E, next.meet) : null, comingUp, past, pastSummary: bits.join(" · "), season };
}

// ---------- A meet as a timeline ----------

/** What's left of a key time once the clock time is taken out: "08:00 (swimsuit on)" → "Swimsuit on"; null if nothing. */
export function afterTime(value) {
  let t = String(value ?? "").replace(/^\s*(by\s+)?\d{1,2}[:.]\d{2}\s*/i, "");
  t = t.replace(/^[\s,;·\-–]+|[\s,;·\-–]+$/g, "");
  // A bracket around the whole rest ("(swimsuit on)") goes; a bracket inside the text stays.
  if (/^\(.*\)$/.test(t) && t.indexOf(")") === t.length - 1) t = t.slice(1, -1);
  if (!t) return null;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "Mixed 8-12 4x50 Medley Relay" → "Medley relay". */
export const relayName = (ev) => (/medley/i.test(ev) ? "Medley relay" : /free/i.test(ev) ? "Free relay" : "Relay");

const BAD = { dq: "DQ", dnf: "DNF", dns: "DNS", withdrawn: "Withdrawn", rejected: "Rejected" };

function planRace(E, e, m, results) {
  const r = results.find((x) => x.event === e.event);
  return { id: "e" + e.event + (e.event_no || ""), event: e.event, relay: false, result: r ? r.time : null,
    isPB: !!r && isPBSwim(E, r), medal: r ? r.medal || null : null, problem: BAD[e.status] || null };
}

/** The meet as a parent needs it on the day: arrive, warm up, which races, finish. One timeline per day he swims. */
export function meetPlan(E, id, ticked = new Set()) {
  const m = (E.D.meets || []).find((x) => x.id === id);
  if (!m) return null;
  const results = E.meetResults(m);
  const dates = swimmerDates(m);
  const only = dates.length === 1;
  const used = new Set(), usedRelays = new Set();
  let anyTime = false;

  const racesFor = (s, d) => {
    const out = [];
    (m.entries || []).forEach((e, i) => {
      if (used.has(i)) return;
      const dayOK = e.date ? e.date === d : only || !!s;
      const sessOK = !s || !e.session || String(e.session) === String(s.session);
      if (dayOK && sessOK) { out.push(planRace(E, e, m, results)); used.add(i); }
    });
    return out;
  };

  const days = dates.map((d) => {
    const sessions = mySessions(E, m, d);
    const steps = [];
    const sessionFinish = {};
    const notes = [];
    if (d === dates[0]) {
      (m.key_times || []).forEach((k, i) => {
        const t = clock(k.value);
        if (/warm/i.test(k.label)) {
          if (!sessions.length) {
            if (t) anyTime = true;
            steps.push({ id: "k" + i, time: t, title: /^warm/i.test(k.label) ? "Warm-up" : k.label, detail: afterTime(k.value), key: true, races: [] });
          } else if (!t && !/session\s*\d/i.test(k.label)) {
            notes.push(k.value);                                       // e.g. "Lane 8 for the first 10 minutes": goes with the warm-up
          }
          return;                                                      // otherwise it repeats a session's warm-up
        }
        if (sessions.length && /racing|start|finish/i.test(k.label)) {
          const ts = clocks(k.value);
          const s = sessions.find((x) => clock(x.start) && clock(x.start) === ts[0]);
          if (s) { if (ts.length > 1) sessionFinish[s.session] = ts[ts.length - 1]; return; }
          if (/session\s*\d/i.test(k.label)) return;                   // another session's timing, not his
        }
        if (t) anyTime = true;
        steps.push({ id: "k" + i, time: t, title: k.label, detail: afterTime(k.value), key: false, races: [] });
      });
    }
    sessions.forEach((s, j) => {
      const many = sessions.length > 1;
      const wu = clock(s.warm_up), st = clock(s.start);
      if (wu || st) anyTime = true;
      const detail = [wu ? null : "Time to be confirmed", j === 0 && notes.length ? notes.join(" · ") : null].filter(Boolean).join(" · ") || null;
      steps.push({ id: `s${s.session}-wu-${d}`, time: wu, title: many ? `Warm-up · session ${s.session}` : "Warm-up", detail, key: true, races: [] });
      steps.push({ id: `s${s.session}-go-${d}`, time: st, title: "Racing", detail: null, key: false, races: racesFor(s, d) });
      const fin = clock(s.finish) || sessionFinish[s.session];
      if (fin) steps.push({ id: `s${s.session}-end-${d}`, time: fin, title: s.finish ? "Finish" : "Finish (about)", detail: null, key: false, races: [] });
    });
    // Races with no session to hang on, and relays (which have no session in the data).
    const loose = racesFor(null, d);
    for (const [i, q] of (m.relays || []).entries()) {
      if (usedRelays.has(i) || q.status === "withdrawn" || (q.date ? q.date !== d : !only)) continue;
      loose.push({ id: "r" + i, event: relayName(q.event), relay: true, result: q.split || q.time || null, isPB: false, medal: q.medal || null, problem: BAD[q.status] || null });
      usedRelays.add(i);
    }
    if (loose.length) {
      const racing = steps.filter((s) => s.title === "Racing");
      if (racing.length) racing[racing.length - 1].races.push(...loose);
      else steps.push({ id: "races-" + d, time: null, title: "Races", detail: null, key: false, races: loose });
    }
    const timed = steps.filter((s) => s.time).map((s, i) => ({ s, i })).sort((a, b) => (a.s.time === b.s.time ? a.i - b.i : minutes(a.s.time) - minutes(b.s.time))).map((x) => x.s);
    return { date: d, label: E.fmt(d), steps: timed.concat(steps.filter((s) => !s.time)) };
  });

  const bring = (m.bring || []).length ? m.bring : (E.D.club && E.D.club.default_bring) || [];
  // After the meet: how he did comes first, and the status uses the same words as the Past meets list.
  const past = E.days(lastDate(m)) < 0;
  const absent = !!E.meetAbsence(m);
  const timedEv = new Set(pbRows(E, m.course || "SC", true).map((r) => r.event));
  const swam = past && !absent && m.status !== "cancelled" && (["entered", "selected", "completed"].includes(m.status) || results.length > 0);
  const swims = swam ? results.map((r) => ({ event: r.event, time: r.time, isPB: isPBSwim(E, r), place: r.place || null, medal: r.medal || null,
    route: timedEv.has(r.event) ? `stroke:${r.course || m.course || "SC"}:${r.event}` : null })) : [];
  const pbCount = swims.filter((r) => r.isPB).length;
  const status = swam ? { tone: "good", label: pbCount ? (pbCount === 1 ? "1 PB" : `${pbCount} PBs`) : "Swam" }
    : past && absent ? { tone: "neutral", label: "Didn’t go" } : statusOf(E, m);
  return { meet: m, id: m.id, name: displayName(m), dates: E.fmtRange(dates), when: inDays(E.days(raceDay(E, m))),
    status, days, timesTBC: !anyTime, bring, past, absent, swam, swims, resultsNote: m.results_note || null,
    todos: todos(E, ticked).filter((t) => t.route === `meet:${m.id}`), venue: E.venue(m.venue) };
}

/** The meet's small print: races with entry times or results, facts, and folds. */
export function meetDetails(E, id) {
  const m = (E.D.meets || []).find((x) => x.id === id);
  if (!m) return null;
  const res = E.meetResults(m);
  const timed = new Set(pbRows(E, m.course || "SC", true).map((r) => r.event));     // only link to an event with a time
  const races = (m.entries || []).map((e) => {
    const r = res.find((x) => x.event === e.event);
    return { event: e.event, eventNo: e.event_no || null, entryTime: e.entry_time || null, estimate: !!e.entry_estimate,
      result: r ? r.time : null, place: r ? r.place || null : null, medal: r ? r.medal || null : null, isPB: !!r && isPBSwim(E, r),
      heatLane: [e.heat && "Heat " + e.heat, e.lane && "lane " + e.lane].filter(Boolean).join(", ") || null,
      problem: BAD[e.status] || null, dqReason: e.dq_reason || null, route: timed.has(e.event) ? `stroke:${m.course || "SC"}:${e.event}` : null };
  });
  const v = E.venue(m.venue);
  const facts = [];
  if (v) facts.push(["Pool", E.vshort(v), `venue:${m.venue}`]); else if (m.venue_text) facts.push(["Pool", m.venue_text]);
  facts.push(["Dates", E.fmtRange(m.dates)]);
  if (m.age_at) facts.push(["Age on " + E.fmt(m.age_at, false), E.ageLabel(E.ageOn(m.age_at))]);
  if (m.fees) facts.push(["Entry fee", (m.fees.summary || (typeof m.fees.amount === "number" ? E.money(m.fees.amount) : "–")) + (m.fees.paid ? " · paid" : "")]);
  if (m.spectators) facts.push(["Spectators", m.spectators]);
  if (m.parking) facts.push(["Parking", m.parking]);
  facts.push(["Pool length", m.course === "LC" ? "50m" : "25m"]);
  const folds = [];
  const rules = (m.rules || []).length ? m.rules : (v && v.notes) || [];
  if (rules.length) folds.push({ title: "Rules & poolside", items: rules });
  if ((m.notes || []).length) folds.push({ title: "Notes", items: m.notes });
  const info = [m.summary, m.status_note, m.promoter && "Promoter: " + m.promoter, m.level && "Level: " + m.level, m.licence && "Licence: " + m.licence, m.age_groups && "Age groups: " + m.age_groups].filter(Boolean);
  if (info.length) folds.push({ title: "More about the meet", items: info });
  const deadlines = (m.deadlines || []).map((d) => ({ date: d.date, label: E.fmt(d.date), what: E.shortWhat(d.what), time: d.time || null, done: !!d.done, optional: !!d.optional, link: d.link || null }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const relays = (m.relays || []).filter((q) => q.status !== "withdrawn").map((q) => ({ event: relayName(q.event), leg: q.leg || null, time: q.split || q.time || null, medal: q.medal || null }));
  let eligibility = null;
  try { const h = E.eligibilityRows(m); if (h && /<tr/.test(h)) eligibility = h.replace(/\sstyle="[^"]*"/g, ""); /* inline styles break the strict CSP */ } catch { /* the reference changed: leave it out */ }
  return { meet: m, races, relays, facts, folds, deadlines, eligibility, entryLink: m.entry_link || null, entriesNote: m.entries_note || null,
    standard: m.standards_ref || null, share: E.shareText(m) };
}

// ---------- Times ----------

const STROKES = ["Free", "Back", "Breast", "Fly", "IM"];
/** "50 Back" → { distance: 50, stroke: "Back" }; relays and anything else → null. */
export function gridSlot(event) {
  const m = String(event).match(/^(\d+) (Free|Back|Breast|Fly|IM)$/);
  return m ? { distance: +m[1], stroke: m[2] } : null;
}
export const strokeOf = (ev) => (/relay/i.test(ev) ? "relay" : /IM$/.test(ev) ? "im" : /Back/.test(ev) ? "back" : /Breast/.test(ev) ? "breast" : /Fly/.test(ev) ? "fly" : "free");

/** "16.91s to go", or "1:50.94 to go" once it's a minute or more. */
export function gapText(sec) {
  if (sec < 60) return sec.toFixed(2) + "s to go";
  const m = Math.floor(sec / 60), r = sec - m * 60;
  return `${m}:${r.toFixed(2).padStart(5, "0")} to go`;
}

/** The gap to the primary standard: { level, time, gap ("16.91s to go") or achieved label }. */
export function target(E, event, course, pbSeconds) {
  const tg = E.stdTarget(event, course);
  if (!tg) return null;
  const name = tg.s.short_name || tg.s.name || "Target";
  for (let i = 0; i < tg.levels.length; i++) {
    if (tg.times[i] && pbSeconds != null && pbSeconds <= E.sec(tg.times[i])) return { name, time: tg.times[i], achieved: tg.levels[i].label, gap: null };
  }
  const gap = pbSeconds == null ? null : gapText(pbSeconds - E.sec(tg.times[0]));
  return { name, time: tg.times[0], achieved: null, gap };
}

/** One row per event with a PB on this course. */
export function pbRows(E, course, unofficial) {
  const events = [...E.EVENT_ORDER];
  for (const r of E.RES) if (!events.includes(r.event)) events.push(r.event);
  const out = [];
  for (const ev of events) {
    const best = E.pbFor(ev, course, null, unofficial ? { all: true } : undefined);
    if (!best) continue;
    const ld = E.lastDrop(ev, course, unofficial);
    out.push({ event: ev, course, time: best.r.time, seconds: best.s, official: E.isOfficial(best.r), medal: best.r.medal || null,
      drop: ld && ld.drop != null ? ld.drop : null, set: best.r.date, target: target(E, ev, course, best.s) });
  }
  return out;
}

/** The PB to open by default: the one that came down most; before any drop, the newest. */
export function featuredPB(rows) {
  const dropped = rows.filter((r) => r.drop != null);
  if (dropped.length) return dropped.reduce((a, b) => (b.drop > a.drop ? b : a));
  return rows.reduce((a, b) => (!a || b.set > a.set ? b : a), null);
}

/** The event of the most recent swim in this pool length (what a parent most likely wants after a meet), else featuredPB. */
export function latestPB(E, course, rows) {
  const have = new Map(rows.map((r) => [r.event, r]));
  let best = null;                                   // the latest date; on the same day, the swim listed last
  for (const r of E.D.results || []) {
    if ((r.course || "SC") !== course || !r.date || E.days(r.date) > 0 || !have.has(r.event)) continue;
    if (!best || r.date >= best.date) best = r;
  }
  return best ? have.get(best.event) : featuredPB(rows);
}

/** Every PB at a glance: distances down the side, strokes across the top. */
export function pbGrid(E, course, unofficial) {
  const rows = pbRows(E, course, unofficial);
  const slots = {}, others = [];
  const distances = new Set([50, 100]);
  for (const p of rows) {
    const s = gridSlot(p.event);
    if (s) { slots[`${s.distance} ${s.stroke}`] = p; distances.add(s.distance); } else others.push(p);
  }
  const ds = [...distances].sort((a, b) => a - b);
  return { strokes: STROKES, distances: ds, rows: ds.map((d) => STROKES.map((s) => ({ event: `${d} ${s}`, distance: d, stroke: s, pb: slots[`${d} ${s}`] || null }))),
    others, count: rows.length, all: rows };
}

/** The chosen event: every swim (oldest first), which were PBs at the time, and the gap to the target. */
export function eventCard(E, event, course, unofficial) {
  const swims = E.RES.filter((r) => r.event === event && (r.course || "SC") === course && (unofficial || E.isOfficial(r)) && E.sec(r.time) != null)
    .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : E.RES.indexOf(a) - E.RES.indexOf(b)));
  let best = null;
  const points = swims.map((r) => {
    const s = E.sec(r.time);
    const isPB = E.isOfficial(r) && (best == null || s < best);
    if (isPB) best = s;
    return { date: r.date, label: E.fmt(r.date, false), seconds: s, time: r.time, official: E.isOfficial(r), isPB, meet: r.meet, medal: r.medal || null, place: r.place || null };
  });
  const pb = E.pbFor(event, course, null, unofficial ? { all: true } : undefined);
  const ld = E.lastDrop(event, course, unofficial);
  return { event, course, points, pb: pb ? pb.r.time : null, drop: ld && ld.drop != null ? ld.drop : null, target: target(E, event, course, pb ? pb.s : null) };
}

/** The primary standard (e.g. county) as a table for his age group: one row per event. */
export function qualifying(E) {
  const key = E.primaryStandard();
  const s = key && E.D.standards[key];
  if (!s) return null;
  const g = E.stdGroup(s);
  const out = { name: s.name || key, group: g.max || g.min, note: s.note || null, courses: [] };
  for (const course of ["SC", "LC"]) {
    if (!s[course]) continue;
    const levels = E.stdLevels(s, course);
    const events = [];
    for (const l of levels) for (const ev of Object.keys((s[course][l.key] || {})[out.group] || {})) if (!events.includes(ev)) events.push(ev);
    events.sort((a, b) => E.EVENT_ORDER.indexOf(a) - E.EVENT_ORDER.indexOf(b));
    const rows = events.map((ev) => {
      const pb = E.entryPb(ev, course);
      const times = levels.map((l) => ((s[course][l.key] || {})[out.group] || {})[ev] || null);
      let made = null;
      if (pb) for (let i = 0; i < levels.length; i++) if (times[i] && pb.s <= E.sec(times[i])) { made = levels[i].label; break; }
      const gap = pb && !made && times[0] ? gapText(pb.s - E.sec(times[0])) : null;
      return { event: ev, times, pb: pb ? pb.r.time : null, unofficial: !!(pb && pb.unofficial), made, gap };
    });
    out.courses.push({ course, levels: levels.map((l) => l.label), rows });
  }
  return out;
}

export function medals(E) {
  return E.medalRes().map((r) => ({ date: r.date, label: E.fmt(r.date), event: r.relay ? relayName(r.event) : r.event, time: r.time || null, medal: r.medal, meet: r.meet, place: r.place || null }));
}

export function raceLog(E) {
  return E.raceLog().map((x) => {
    if (x.r) return { date: x.date, label: E.fmt(x.date, false), event: x.event, time: x.r.time, note: x.r.meet, medal: x.r.medal || null, isPB: isPBSwim(E, x.r), official: E.isOfficial(x.r) };
    if (x.rel) return { date: x.date, label: E.fmt(x.date, false), event: relayName(x.event), time: x.rel.split || x.rel.time || null, note: x.m.short || x.m.name, medal: x.rel.medal || null, isPB: false, official: true };
    return { date: x.date, label: E.fmt(x.date, false), event: x.event, time: BAD[x.e.status] || "No time", note: x.m.short || x.m.name, medal: null, isPB: false, official: true };
  });
}

// ---------- side panels ----------

export function changeDetail(E, id) {
  const c = (E.D.training.changes || []).find((x) => x.id === id);
  if (!c) return null;
  const dc = E.describeChange(c);
  const his = c.type === "changed" || c.type === "extra" ? (c.sessions || []).filter((s) => E.squadMatch(s.squads, c.date) !== false) : [];
  const marks = his.map((s) => sessionMark(E, c.date, s, c));
  const top = marks.find((m) => m.mark === "changed") || marks.find((m) => m.mark === "extra") || marks[0] || null;
  // Say what it means for him, in Week's words. The engine's tag names the kind of change the club made.
  const tag = dc.noEffect ? { tone: "neutral", label: "No effect" }
    : top ? (top.mark === "extra" ? { tone: "info", label: "Extra" } : top.mark === "changed" ? { tone: "warn", label: "Changed, " + top.was } : { tone: "good", label: "Usual time" })
      : c.type === "changed" ? { tone: "crit", label: "Cancelled" } : dc.tag ? tone(dc.tag) : null;
  const sessions = (c.sessions || []).filter((s) => E.squadMatch(s.squads, c.date) !== false)
    .map((s) => ({ time: [s.start, s.end].filter(Boolean).join("–"), start: clock(s.start), place: E.vshort(E.venue(s.venue)) || null, venueId: E.venue(s.venue) ? s.venue : null, venue: E.venue(s.venue) || null, note: s.note || null, maybe: E.squadMatch(s.squads, c.date) === "maybe" }));
  const was = (c.history || []).map((h) => `${E.fmt(h.date, false)}: ${h.field || "changed"} was ${h.old}`);
  return { id, title: top ? trainingTitle(c, top.mark) : dc.title, tag, date: c.date, upcoming: E.days(c.end_date || c.date) >= 0, when: c.end_date ? E.fmt(c.date) + " – " + E.fmt(c.end_date) : E.fmt(c.date), why: c.reason || null, note: c.note || null,
    sessions: c.type === "cancelled" ? [] : sessions, was };
}

/**
 * Who to tell he can't swim, for one session (`s`, "YYYY-MM-DDTHH:MM") or one meet (`m`, its id), or in general.
 * Contacts whose note mentions being unwell come first; when those only cover meets, training goes to the coach.
 */
export function unwellFor(E, kind, arg) {
  const contacts = E.D.contacts || [];
  const unwell = contacts.filter((c) => /unwell/i.test(c.role || ""));
  const meetOnly = unwell.length > 0 && unwell.every((c) => /at (a|the) meet|meets? only/i.test(c.role || ""));
  const coaches = contacts.filter((c) => /coach/i.test(c.role || "") && !unwell.includes(c));
  let label = null, meetId = null, withdraw = [];
  if (kind === "s" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(arg || "")) {
    const d = arg.slice(0, 10), t = arg.slice(11);
    const s = swimmerSessions(E, d).find((x) => clock(x.start) === t);
    const place = s ? shortPlace(E.vshort(E.venue(s.venue))) : "";
    label = `training ${E.fmt(d)} ${t}${place ? ", " + place : ""}`;
  } else if (kind === "m") {
    const m = (E.D.meets || []).find((x) => x.id === arg);
    if (m) {
      meetId = m.id;
      label = `${m.short || displayName(m)}, ${E.fmtRange(swimmerDates(m))}`;
      withdraw = E.allDeadlines().filter((d) => d.meetId === m.id && /withdraw/i.test(d.what) && E.days(d.date) >= 0)
        .map((d) => ({ what: d.what, when: E.fmt(d.date), link: d.link || null }));
    }
  }
  const forMeet = kind === "m";
  const groups = [];
  if (meetOnly && coaches.length && !forMeet) groups.push({ title: kind === "s" ? null : "Training", people: coaches });
  if (!(meetOnly && kind === "s" && coaches.length)) groups.push({ title: meetOnly && coaches.length && !forMeet ? "Meets" : null, people: unwell.length ? unwell : coaches });
  return { label, meetId, withdraw, groups: groups.filter((g) => g.people.length) };
}

/** Why he can't make it, for the message to the club. Order is how the picker shows them. */
export const ABSENCE_REASONS = [
  { id: "unwell", label: "Unwell", says: "is unwell" },
  { id: "injured", label: "Injured", says: "is injured" },
  { id: "busy", label: "Something else on", says: "has something else on" },
  { id: "away", label: "Away", says: "is away" },
  { id: "other", label: "Other", says: null },
];

/**
 * The message to send when he can't make a session or meet: `what` is unwellFor()'s label (or null for "the
 * session"), `reason` an ABSENCE_REASONS id or nothing (then the message just says he can't make it).
 */
export function absenceMessage(who, what, reason) {
  const r = ABSENCE_REASONS.find((x) => x.id === reason);
  const thing = what || "the session";
  const because = r && r.says ? `${who} ${r.says}, so can’t make ${thing}.` : `${who} can’t make ${thing}.`;
  return { subject: `${who} can’t make ${thing}`, body: `Hello,\n\n${because}\n\nThanks` };
}

/** One of his regular sessions; `day` is the date that was tapped, if any. */
export function sessionDetail(E, index, day = "") {
  const r = (E.D.training.regular || [])[index];
  if (!r) return null;
  const v = E.venue(r.venue);
  const next = [];
  for (let k = 0; k < 28 && next.length < 4; k++) {
    const d = addDays(E, E.todayIso, k);
    if (normalSessions(E, d).some((x) => x.index === index)) {
      const c = changeRemoving(E, { ...r, index }, d);
      // Moved isn't off: when the club put on another session for him that day, say when.
      const moved = c ? swimmerSessions(E, d).filter((s) => s.changeId === c.id) : [];
      const same = moved.some((s) => sessionMark(E, d, s, c).mark === null);
      const off = moved.length ? false : !!c || !!E.absentOn("training", d, null, r.start);
      next.push({ date: d, start: moved.length ? clock(moved[0].start) : clock(r.start), label: E.fmt(d), off,
        moved: moved.length && !same ? "Now " + moved.map((s) => clock(s.start) || s.start).join(", ") : null, reason: off && c ? c.reason || "Cancelled" : null });
    }
  }
  const on = /^\d{4}-\d{2}-\d{2}$/.test(day) && normalSessions(E, day).some((x) => x.index === index) ? day : null;
  return { title: "Training", on, onLabel: on ? E.fmt(on) : null, notGoing: !!on && !!E.absentOn("training", on, null, r.start), day: LONG_DAYS[r.day.slice(0, 3)], time: r.start + "–" + r.end, venue: v ? { id: r.venue, name: E.vshort(v), maps: v } : null, note: r.note || null, next };
}

export function clubEvent(E, id) {
  const e = (E.D.events || []).find((x) => x.id === id);
  if (!e) return null;
  const v = E.venue(e.venue);
  const when = e.date_tbc ? e.date_note || "Date to be confirmed" : E.fmt(e.date) + (e.start ? " · " + e.start + (e.end && e.end !== e.start ? "–" + e.end : "") : "");
  return { id, title: e.title, kind: e.kind, when, place: v ? E.vshort(v) : e.venue_text || null, venueId: v ? e.venue : null, detail: e.detail || null,
    link: e.link || null, notGoing: !!E.absentOn("event", e.date, e.id, e.start), deadline: e.kind === "deadline",
    tickKey: e.kind === "deadline" ? (() => { const d = E.allDeadlines().find((x) => !x.meetId && x.date === e.date && x.what === e.title); return d && !d.done && E.days(d.date) >= -7 ? tickKey(d) : null; })() : null };
}

export function venueDetail(E, id) {
  const v = E.venue(id);
  if (!v) return null;
  return { id, name: v.name, short: E.vshort(v), address: v.address || null, notes: v.notes || [], pool: v.pool || null, v };
}

export function swimmer(E) {
  const s = E.SW;
  return { name: [s.first_name, s.last_name].filter(Boolean).join(" "), first: s.first_name, initial: (s.first_name || "?").charAt(0),
    squad: s.squad || null, age: E.ageLabel(E.ageOn(E.todayIso)), club: s.club || null, se: s.se_number || null, loginUrl: s.se_login_url || null };
}

export function updates(E) {
  return (E.D.changelog || []).map((c, i) => ({ c, i })).sort((a, b) => (a.c.date === b.c.date ? b.i - a.i : a.c.date < b.c.date ? 1 : -1))
    .map(({ c }) => ({ date: c.date, label: E.fmt(c.date), title: c.title, items: (c.items || []).map((x) => ({ kind: x.kind, text: x.text })) }));
}

export function seasonSummary(E) {
  const season = E.seasonOf(E.todayIso);
  const ts = E.trainingStats(season);
  const spend = E.spendItems().filter((x) => E.seasonOf(x.date) === season);
  return { season, training: ts, spent: spend.filter((x) => x.paid).reduce((s, x) => s + x.amount, 0), spend: spend.map((x) => ({ ...x, label: E.fmt(x.date, false) })),
    medals: medals(E).filter((m) => E.seasonOf(m.date) === season) };
}

// ---------- search ----------

const STROKE_WORDS = { Free: "freestyle", Back: "backstroke", Breast: "breaststroke", Fly: "butterfly", IM: "medley" };

export function search(E, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  // Dates as words, so "january", "jan" and "10 jan" find what's on then.
  const dateWords = (ds) => (ds || []).filter(Boolean).map((d) => { const p = dateParts(E, d); return `${p.day} ${p.monthShort} ${p.monthLong}`; }).join(" ");
  const hit = (fields) => { const hay = fields.filter(Boolean).join(" ").toLowerCase(); return words.every((w) => hay.includes(w)); };
  const out = [];
  const meets = (E.D.meets || []).filter((m) => hit([m.name, m.short, m.promoter, E.venue(m.venue) && E.venue(m.venue).name, m.venue_text, (m.entries || []).map((e) => e.event).join(" "), dateWords(m.dates)]))
    .sort((a, b) => { const ua = E.days(lastDate(a)) >= 0, ub = E.days(lastDate(b)) >= 0; return ua !== ub ? (ua ? -1 : 1) : ua ? (a.dates[0] < b.dates[0] ? -1 : 1) : a.dates[0] > b.dates[0] ? -1 : 1; })
    .map((m) => ({ title: m.short || m.name, sub: E.fmtRange(swimmerDates(m)), status: statusOf(E, m), route: `meet:${m.id}` }));
  if (meets.length) out.push({ title: "Meets", rows: meets });
  const strokes = [];
  for (const c of ["SC", "LC"]) for (const ev of E.EVENT_ORDER) {
    const s = gridSlot(ev);
    if (!hit([ev, s && STROKE_WORDS[s.stroke], c === "LC" ? "long course 50m" : "short course 25m"])) continue;
    const pb = E.pbFor(ev, c, null, { all: true });
    if (!pb) continue;
    strokes.push({ title: ev + (c === "LC" ? " (50m)" : ""), sub: "PB " + pb.r.time, route: `stroke:${c}:${ev}` });
  }
  if (strokes.length) out.push({ title: "Times", rows: strokes });
  const days = [];
  for (let k = 0; k < 14 && days.length < 3; k++) {
    const d = addDays(E, E.todayIso, k), p = dateParts(E, d), long = LONG_DAYS[p.wd].toLowerCase();
    const label = k === 0 ? "today" : k === 1 ? "tomorrow" : "";
    if (words.every((w) => (w.length >= 3 && long.startsWith(w)) || label === w || `${p.day} ${p.monthShort.toLowerCase()}`.startsWith(w))) {
      const lines = weekLines(E, d);
      days.push({ title: E.fmt(d), sub: lines.length ? lines.map((l) => l.title + (l.time ? " " + l.time : "")).join(" · ") : "Free", route: `day:${d}` });
    }
  }
  if (days.length) out.push({ title: "Days", rows: days });
  const venues = Object.entries(E.D.venues || {}).filter(([, v]) => hit([v.name, v.abbr, v.address])).map(([id, v]) => ({ title: E.vshort(v), sub: v.address || null, route: `venue:${id}` }));
  if (venues.length) out.push({ title: "Pools", rows: venues });
  const people = (E.D.contacts || []).filter((c) => hit([c.name, c.role, c.email])).map((c) => ({ title: c.name, sub: c.role || null, route: "contacts" }));
  if (people.length) out.push({ title: "Contacts", rows: people });
  const evs = (E.D.events || []).filter((e) => E.squadMatch(e.squads, e.date) !== false && hit([e.title, e.detail, e.date_tbc ? "" : dateWords([e.date])]))
    .map((e) => ({ title: e.title, sub: e.date_tbc ? e.date_note || "Date TBC" : E.fmt(e.date), route: `event:${e.id}` }));
  if (evs.length) out.push({ title: "Club", rows: evs });
  const ups = [];
  for (const u of updates(E)) for (const it of u.items) if (hit([it.text])) ups.push({ title: it.text, sub: u.label, route: "updates" });
  if (ups.length) out.push({ title: "Updates", rows: ups.slice(0, 8) });
  return out;
}

/** One day (for a search result): its lines. */
export function dayDetail(E, d) {
  return { date: d, title: weekdayLong(E, d) + " " + dateParts(E, d).day + " " + dateParts(E, d).monthLong, lines: weekLines(E, d) };
}
