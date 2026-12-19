// Swim Squad web app: three tabs (Week, Meets, Times), one slide-up panel over them.
// docs/redesign-brief.md, "Structure, round 3". Logic: logic.js on the dashboard's engine.
import * as L from "./logic.js";
import * as Data from "./data.js";
import * as Cal from "./ics.js";
import { createEngine } from "./engine-host.js";

const params = new URLSearchParams(location.search);
const FIXED_TODAY = /^\d{4}-\d{2}-\d{2}$/.test(params.get("today") || "") ? params.get("today") : null;
const prefs = Data.prefs();
const S = {
  raw: null, E: null, error: null, built: null, demoAvailable: false,
  tab: ["week", "meets", "times"].includes(params.get("tab")) ? params.get("tab") : prefs.tab,
  week: +(params.get("week") || 0), pastOpen: false, course: prefs.course, unofficial: prefs.unofficial,
  event: params.get("event") || null, part: params.get("part") || "day", q: params.get("q") || "",
  sheets: [], lastCheck: 0, day: null, busy: false, setupError: null, setupOpen: null,
};

// ---------- helpers ----------

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const $ = (sel, el = document) => el.querySelector(sel);
const ICON = {
  week: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  meets: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  times: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2h4"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  train: '<path d="M2 17c2 0 3-1.6 5-1.6s3 1.6 5 1.6 3-1.6 5-1.6 3 1.6 5 1.6"/><circle cx="16" cy="7" r="2.3"/><path d="M5 13l5-4 4 3"/>',
  meet: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  social: '<circle cx="9" cy="8" r="4"/><circle cx="16" cy="10" r="3.5"/><path d="M9 12v9M16 13.5V21"/>',
  club: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M12.5 15.2c1-.5 2.2-.7 3.5-.7 3.3 0 6 2.2 6 5.5"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  nav: '<path d="M3 11l18-8-8 18-2-8-8-2z"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
  circle: '<circle cx="12" cy="12" r="9.5"/>',
  check: '<circle cx="12" cy="12" r="9.5"/><path d="M8 12.5l3 3 5-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  prev: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  people: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  heart: '<path d="M12 20s-7-4.6-7-9.6A4 4 0 0112 8a4 4 0 017 2.4c0 5-7 9.6-7 9.6z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  doc: '<path d="M7 3h7l5 5v13H7zM14 3v5h5"/>',
  refresh: '<path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6"/>',
  cloud: '<path d="M7 18h10a4 4 0 00.5-8 6 6 0 00-11.6 1.5A3.3 3.3 0 007 18z"/>',
  file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 14h6M10 17h4"/>',
  medal: '<circle cx="12" cy="15" r="6"/><path d="M8 3l4 6 4-6"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  bag: '<path d="M6 7h12l-1 13H7L6 7zM9 7a3 3 0 016 0"/>',
  goggles: '<circle cx="7" cy="12" r="4"/><circle cx="17" cy="12" r="4"/><path d="M11 12h2M3 12H2M22 12h-1"/>',
  bottle: '<path d="M10 2h4v3l2 3v13H8V8l2-3z"/><path d="M8 13h8"/>',
  food: '<path d="M7 3v8a2 2 0 004 0V3M9 11v10M16 3c-2 1-3 4-3 7h3v11"/>',
  shirt: '<path d="M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 01-8 0z"/>',
  money: '<circle cx="12" cy="12" r="9"/><path d="M15 8.5a3 3 0 00-5 2.2V16h5M8.5 13h4"/>',
  shoe: '<path d="M3 16h18v2H3zM3 16V9l5 2 3-3 4 4 6 2v2"/>',
  star: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
};
const icon = (name, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name] || ICON.circle}</svg>`;
const dot = (st) => `<span class="dot t-${esc(st.tone)}">${esc(st.label)}</span>`;
const medal = (m) => (m ? `<span class="medal m-${esc(m)}" role="img" aria-label="${esc(m)} medal"></span>` : "");
const seg = (name, value, options, wide = false) =>
  `<div class="seg${wide ? " wide" : ""}" role="group" aria-label="${esc(name)}">` +
  options.map(([v, label]) => `<button data-act="${esc(name)}" data-arg="${esc(v)}" aria-pressed="${v === value}">${esc(label)}</button>`).join("") + "</div>";
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function dataLine() {
  const { meta, source } = Data.cached();
  if (source && source.kind === "demo") return "Sample data";
  const at = meta && (meta.fileDate || meta.checked);
  if (!at) return "";
  const d = new Date(at), now = new Date();
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86400000).toDateString() === d.toDateString();
  return "Data from " + (sameDay ? time : yesterday ? "yesterday" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }));
}

// ---------- banner ----------

let bannerTimer = null;
function banner(text, { bad = false, action = null } = {}) {
  const b = $("#banner");
  b.className = "banner" + (bad ? " bad" : "");
  b.innerHTML = esc(text) + (action ? ` <button class="eyebrow" data-act="banner">${esc(action.label)}</button>` : "");
  b._action = action && action.run;
  requestAnimationFrame(() => b.classList.add("in"));
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove("in"), action ? 6000 : 3500);
}

// ---------- Week ----------

function lineHTML(l) {
  const right = l.mark === "cancelled" ? '<span class="gone">Cancelled</span>' : l.mark === "notGoing" ? '<span class="gone">Not going</span>'
    : (l.place ? `<span class="place">${esc(l.place)}</span>` : "") + (l.time ? `<span class="time">${esc(l.time)}</span>` : l.category === "meet" ? '<span class="tbc">TBC</span>' : "");
  const spoken = [l.title, l.mark === "changed" ? "changed" : l.mark === "cancelled" ? "cancelled" : l.mark === "notGoing" ? "not going" : null, l.time, l.place].filter(Boolean).join(", ");
  return `<button class="line${l.off ? " off" : ""}" data-go="${esc(l.route)}" aria-label="${esc(spoken)}">` +
    `<span class="ico c-${esc(l.category)}">${icon(l.category)}</span><span class="title">${esc(l.title)}</span>` +
    (l.mark === "changed" ? '<span class="changed" aria-hidden="true"></span>' : "") + `<span class="grow"></span>${right}</button>`;
}

function todoHTML(t) {
  const on = false;
  return `<div class="todo">` +
    (t.tickKey ? `<button class="tick" data-act="tick" data-arg="${esc(t.tickKey)}" aria-pressed="${on}" aria-label="Tick off: ${esc(t.title)}">${icon("circle")}</button>`
      : `<span class="tick" aria-hidden="true">${icon("circle")}</span>`) +
    `<button class="what" ${t.route ? `data-go="${esc(t.route)}"` : "disabled"}>${esc(t.title)}</button>` +
    (t.due ? `<span class="due${t.urgent ? " urgent" : ""}">${esc(t.due)}</span>` : "") + "</div>";
}

function nextRaceHTML(nx) {
  const c = L.countdown(nx.days);
  const bits = [S.E.fmt(nx.date), nx.races ? `${nx.races} ${nx.races === 1 ? "race" : "races"}` : null, nx.warmUp ? "warm-up " + nx.warmUp : null].filter(Boolean);
  return `<button class="card tap countdown" data-go="meet:${esc(nx.meet.id)}">` +
    (c.number ? `<span class="n">${esc(c.number)}</span>` : `<span class="c-meet">${icon("meet")}</span>`) +
    `<span class="grow"><span class="eyebrow warm">${c.number ? esc(c.unit) + " to next race" : "Race day"}</span><br><span class="what">${esc(nx.meet.short || nx.meet.name)}</span><br><span class="sub">${esc(bits.join(" · "))}</span></span></button>`;
}

function weekView() {
  const E = S.E;
  const w = L.week(E, L.addDays(E, E.todayIso, S.week * 7));
  let h = head(w.title);
  h += `<div class="switcher">
    <button class="circle" data-act="week" data-arg="-1" aria-label="Previous week">${icon("prev")}</button>
    <button class="range" data-go="weeks" aria-label="${esc(w.range)}. Jump to a week">${esc(w.range)}</button>
    <button class="circle" data-act="week" data-arg="1" aria-label="Next week">${icon("next")}</button></div>`;
  h += sampleBanner();
  if (w.isThisWeek) {
    const nx = L.nextRace(E);
    if (nx) h += nextRaceHTML(nx);
    for (const t of L.todos(E, Data.ticks()).slice(0, 3)) h += todoHTML(t);
  }
  h += `<div class="card days" id="weekcard">` + w.days.map((d) =>
    `<div class="day${d.isToday ? " today" : ""}"><div class="when" aria-label="${esc(L.weekdayLong(E, d.date) + " " + d.day + (d.isToday ? ", today" : ""))}"><span class="wd" aria-hidden="true">${esc(d.wd.toUpperCase())}</span><span class="dn num" aria-hidden="true">${d.day}</span></div>` +
    `<div class="items">${d.lines.length ? d.lines.map(lineHTML).join("") : '<div class="free">Free</div>'}</div></div>`).join("") + "</div>";
  if (!w.isThisWeek) h += `<button class="btn secondary" data-act="week" data-arg="home">Back to this week</button>`;
  h += `<div class="foot">${esc(dataLine())}</div>`;
  return h;
}

function head(title, extra = "") {
  const sw = L.swimmer(S.E);
  return `<div class="head"><h1>${esc(title)}</h1>${extra}
    <button class="circle" data-go="search" aria-label="Search">${icon("search")}</button>
    <button class="circle me" data-go="swimmer" aria-label="${esc(sw.name)}: pools, contacts, settings">${esc(sw.initial)}</button></div>`;
}

function sampleBanner() {
  const src = Data.source();
  return src && src.kind === "demo" ? `<button class="card tap row" data-go="data"><span class="grow"><b>Sample data</b><br><span class="sub">Connect your own data</span></span><span class="chev"></span></button>` : "";
}

// ---------- Meets ----------

function meetLineHTML(m) {
  const p = L.dateParts(S.E, m.date);
  return `<button class="row" data-go="${esc(m.route)}"><span class="mdate" aria-label="${p.day} ${esc(p.monthLong)}"><span class="d" aria-hidden="true">${p.day}</span><br><span class="m" aria-hidden="true">${esc(p.monthShort)}</span></span>` +
    `<span class="mname${m.off ? " off" : ""}">${esc(m.name)}</span>${dot(m.status)}</button>`;
}

function meetsView() {
  const E = S.E;
  const o = L.meetsOverview(E);
  let h = head("Meets") + sampleBanner();
  if (o.next) {
    const nx = o.next, c = L.countdown(nx.days);
    h += `<button class="card tap big" data-go="meet:${esc(nx.meet.id)}">
      <div class="row" style="min-height:0;padding:0"><span class="eyebrow warm grow">Next</span>${dot(o.nextStatus)}</div>
      <div>${c.number ? `<span class="n">${esc(c.number)}</span><span class="unit">${esc(c.unit)}</span>` : `<span class="n">${esc(c.unit)}</span>`}</div>
      <div class="name">${esc(nx.meet.short || nx.meet.name)}</div>
      <div class="facts3"><span>${esc(E.fmt(nx.date))}</span><span>Warm-up ${nx.warmUp ? `<b>${esc(nx.warmUp)}</b>` : '<b class="tbc">TBC</b>'}</span>${nx.races ? `<span><b>${nx.races}</b> ${nx.races === 1 ? "race" : "races"}</span>` : ""}</div></button>`;
  } else {
    h += `<div class="card"><div class="eyebrow">Next</div><div style="font-size:22px;font-weight:800;margin-top:4px">No race entered</div></div>`;
  }
  if (o.comingUp.length) h += `<div class="eyebrow quiet">Coming up</div><div class="card rows">${o.comingUp.map(meetLineHTML).join("")}</div>`;
  if (o.past.length) {
    h += `<div class="card"><button class="fold-btn" data-act="past" aria-expanded="${S.pastOpen}"><span class="grow">Past</span><span class="sub">${esc(o.pastSummary)}</span></button></div>`;
    if (S.pastOpen) h += `<div class="card rows">${o.past.map(meetLineHTML).join("")}</div><button class="btn secondary" data-go="season">Season totals</button>`;
  }
  h += `<div class="foot">${esc(dataLine())}</div>`;
  return h;
}

// ---------- Times ----------

function sparkline(points) {
  const pts = points.filter((p) => p.official || S.unofficial);
  if (pts.length < 2) return "";
  const W = 200, H = 64, pad = 8;
  const ys = pts.map((p) => p.seconds), lo = Math.min(...ys), hi = Math.max(...ys);
  const x = (i) => pad + (i * (W - 2 * pad)) / (pts.length - 1);
  const y = (s) => (hi === lo ? H / 2 : pad + ((s - lo) * (H - 2 * pad)) / (hi - lo));   // faster = higher
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.seconds).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <polygon points="${x(0)},${H} ${line} ${x(pts.length - 1)},${H}" fill="var(--accent)" opacity="0.10"/>
    <polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.seconds)}" r="${p.isPB ? 5 : 4}" fill="${p.isPB ? "var(--accent)" : "var(--card)"}" stroke="${p.official ? "var(--accent)" : "var(--muted)"}" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`).join("")}
  </svg>`;
}

function eventCardHTML(row) {
  const E = S.E;
  const c = L.eventCard(E, row.event, row.course, S.unofficial);
  const stroke = L.strokeOf(row.event);
  let h = `<div class="card"><div class="ev-top"><span class="grow s-${stroke}">${esc(row.event)}${row.course === "LC" ? " · 50m" : ""}</span>${medal(row.medal)}` +
    (row.drop != null ? `<span class="gain" aria-label="Down ${row.drop.toFixed(2)} seconds">−${row.drop.toFixed(2)}s</span>` : '<span class="sub"><b>First time</b></span>') + "</div>";
  h += `<div class="ev-main"><span class="n">${esc(row.time)}</span>${sparkline(c.points)}</div>`;
  h += `<div class="swims">` + c.points.slice().reverse().map((p) =>
    `<div class="swim"><span class="d">${esc(p.label)}</span><span class="grow">${esc(p.meet)}</span>${medal(p.medal)}<span class="t${p.time === row.time ? "" : " old"}">${esc(p.time)}</span></div>`).join("") + "</div>";
  if (c.target) h += `<div class="target"><span>${esc(shortStd(c.target.name))} ${esc(c.target.time)}</span><b>${esc(c.target.achieved || c.target.gap || "")}</b></div>`;
  return h + "</div>";
}
const shortStd = (name) => (/county/i.test(name) ? "County time" : "Target time");

function timesView() {
  const E = S.E;
  const g = L.pbGrid(E, S.course, S.unofficial);
  const medals = E.medalRes().length;
  let h = head("Times", `<button class="circle" data-go="timesmenu" aria-label="More times">${icon("more")}</button>`);
  h += `<div class="stats"><span><b>${g.count}</b> ${g.count === 1 ? "PB" : "PBs"} · <b>${medals}</b> ${medals === 1 ? "medal" : "medals"}</span>${seg("course", S.course, [["SC", "25m"], ["LC", "50m"]])}</div>`;
  if (!g.count) {
    return h + `<div class="card"><div class="ev-main"><span class="n" style="font-size:30px">No times yet</span></div><div class="sub">Times appear here after his first race in a ${S.course === "LC" ? "50m" : "25m"} pool.</div></div>`;
  }
  const chosen = g.all.find((r) => r.event === S.event) || L.featuredPB(g.all);
  h += `<div class="card grid" role="group" aria-label="Personal bests"><span></span>` +
    g.strokes.map((s) => `<span class="sh s-${s.toLowerCase()}">${esc(s)}</span>`).join("") +
    g.rows.map((row, i) => `<span class="dist">${g.distances[i]}</span>` + row.map((c) => c.pb
      ? `<button class="cell s-${c.stroke.toLowerCase()}${c.pb.time.length > 5 ? " long" : ""}" data-act="event" data-arg="${esc(c.event)}" aria-pressed="${chosen && chosen.event === c.event}" aria-label="${esc(c.event)}, ${esc(c.pb.time)}"><span>${esc(c.pb.time)}</span>${medal(c.pb.medal)}</button>`
      : '<span class="cell empty" aria-hidden="true"></span>').join("")).join("") + "</div>";
  if (g.others.length) h += `<div class="card rows">${g.others.map((r) => `<button class="row" data-act="event" data-arg="${esc(r.event)}"><span class="grow">${esc(r.event)}</span><span class="num"><b>${esc(r.time)}</b></span></button>`).join("")}</div>`;
  if (chosen) h += eventCardHTML(chosen);
  return h;
}

// ---------- panels ----------

const SMALL = /^(change|session|event|venue|day|weeks|timesmenu):?/;
function panelTitle(route) {
  const E = S.E;
  const [kind, a, b] = route.split(":");
  if (kind === "meet") { const m = E.D.meets.find((x) => x.id === a); return m ? m.short || m.name : "Meet"; }
  if (kind === "stroke") return b + (a === "LC" ? " (50m)" : "");
  if (kind === "venue") { const v = E.venue(a); return v ? E.vshort(v) : "Pool"; }
  return { change: "Training", session: "Training", event: "Club", day: "Day", search: "Search", swimmer: L.swimmer(E).first, contacts: "Contacts",
    pools: "Pools", updates: "What changed", documents: "Documents", season: "Season", racelog: "All races", medals: "Medals",
    qualifying: "Qualifying", data: "Data", weeks: "Weeks", timesmenu: "Times", unwell: "If unwell" }[kind] || "";
}

function openPanel(route) {
  if (!S.E && route !== "data") return;
  if (route.startsWith("stroke:") && !S.sheets.length && S.tab === "times") {
    const [, c, ev] = route.split(":");
    S.course = c; S.event = ev; Data.setPrefs({ course: c }); render(); return;
  }
  if (!S.sheets.length) S.sheets = [route];
  else {
    const i = S.sheets.indexOf(route);
    if (i >= 0) S.sheets = S.sheets.slice(0, i + 1);          // already open: go back to it, no second copy
    else S.sheets = [...S.sheets, route].slice(-4);           // never more than 4 deep
  }
  if (route.startsWith("meet:") && S.sheets.length === 1) S.part = params.get("part") || "day";
  renderSheet(true);
}
function closePanel() {
  const sheet = $(".sheet"), scrim = $(".scrim");
  if (!sheet) { S.sheets = []; return; }
  sheet.classList.remove("in"); scrim.classList.remove("in");
  document.body.style.overflow = "";
  setTimeout(() => { S.sheets = []; $("#sheets").innerHTML = ""; render(); }, 260);
}
function backPanel() { S.sheets = S.sheets.slice(0, -1); renderSheet(false); }

function renderSheet(animate) {
  const root = $("#sheets");
  if (!S.sheets.length) { root.innerHTML = ""; return; }
  const route = S.sheets[S.sheets.length - 1];
  let body = "", dock = "";
  try { ({ body, dock } = panel(route)); } catch (e) { body = `<p class="err">Couldn't show this: ${esc(e.message)}</p>`; console.error(e); }
  const prev = S.sheets.length > 1 ? S.sheets[S.sheets.length - 2] : null;
  const fresh = !$(".sheet", root);
  const tall = !SMALL.test(route);
  root.innerHTML = `<div class="scrim${fresh && animate ? "" : " in"}" data-act="close"></div>
    <div class="sheet${tall ? " tall" : ""}${fresh && animate ? "" : " in"}" role="dialog" aria-modal="true" aria-label="${esc(panelTitle(route))}">
      <div class="grab" aria-hidden="true"></div>
      <div class="bar">${prev ? `<button class="back-chip" data-act="back">${icon("back")} ${esc(panelTitle(prev))}</button>` : '<span style="width:34px"></span>'}
        <span class="grow"></span><button class="close" data-act="close" aria-label="Close">${icon("close")}</button></div>
      <div class="body${dock ? " with-actions" : ""}">${body}</div>${dock ? `<div class="dock">${dock}</div>` : ""}</div>`;
  document.body.style.overflow = "hidden";
  if (fresh && animate) requestAnimationFrame(() => requestAnimationFrame(() => { $(".sheet").classList.add("in"); $(".scrim").classList.add("in"); }));
  const input = $("#q", root);
  if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  else $(".close", root).focus({ preventScroll: true });
  dragToClose($(".sheet", root));
}

/** Swipe the panel down to close it (from the grabber or the bar, or from the top of its content). */
function dragToClose(sheet) {
  let y0 = null, dy = 0;
  const bodyEl = $(".body", sheet);
  sheet.addEventListener("touchstart", (e) => {
    const onHandle = e.target.closest(".grab, .bar");
    if (!onHandle && bodyEl.scrollTop > 0) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = "none";
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener("touchend", () => {
    if (y0 == null) return;
    sheet.style.transition = ""; sheet.style.transform = "";
    if (dy > 110) closePanel();
    y0 = null;
  });
}

function panel(route) {
  const [kind, a, ...rest] = route.split(":");
  const b = rest.join(":");
  switch (kind) {
    case "meet": return meetPanel(a);
    case "change": return changePanel(a);
    case "session": return sessionPanel(+a);
    case "event": return clubEventPanel(a);
    case "venue": return venuePanel(a);
    case "stroke": return { body: eventCardHTML(L.pbRows(S.E, a, true).find((r) => r.event === b) || { event: b, course: a, time: "–", drop: null }) };
    case "day": return dayPanel(a);
    case "search": return searchPanel();
    case "swimmer": return swimmerPanel();
    case "contacts": return contactsPanel();
    case "unwell": return contactsPanel(true);
    case "pools": return poolsPanel();
    case "updates": return updatesPanel();
    case "documents": return documentsPanel();
    case "season": return seasonPanel();
    case "racelog": return raceLogPanel();
    case "medals": return medalsPanel();
    case "qualifying": return qualifyingPanel();
    case "data": return dataPanel();
    case "weeks": return weeksPanel();
    case "timesmenu": return timesMenuPanel();
    default: return { body: "" };
  }
}

const KIT = [[/goggle/i, "goggles"], [/towel/i, "bag"], [/drink|water|squash|bottle/i, "bottle"], [/snack|food|lunch/i, "food"],
  [/shirt|jumper|clothes|hoodie/i, "shirt"], [/bag/i, "bag"], [/shoe|footwear|flip|slider/i, "shoe"], [/list|pb|event/i, "list"],
  [/money|cash|£|card/i, "money"], [/hat|cap/i, "people"], [/costume|swimsuit|trunks/i, "train"]];
const kitIcon = (item) => (KIT.find(([re]) => re.test(item)) || [null, "check"])[1];

function directionsHref(v) {
  return "https://maps.apple.com/?daddr=" + encodeURIComponent(v.maps_query || [v.name, v.address].filter(Boolean).join(", "));
}

function meetPanel(id) {
  const E = S.E;
  const p = L.meetPlan(E, id, Data.ticks());
  if (!p) return { body: '<p class="err">This meet isn\'t in the data any more.</p>' };
  let h = `<div class="row" style="align-items:flex-start;padding:0"><div class="grow"><h2 class="p-title">${esc(p.name)}</h2>
    <div class="p-sub">${esc(p.dates)} · <b>${esc(p.when)}</b></div></div>${dot(p.status)}</div>`;
  for (const t of p.todos) h += todoHTML(t);
  h += seg("part", S.part, [["day", "The day"], ["bring", "Bring"], ["details", "Details"]], true);
  if (S.part === "bring") {
    h += p.bring.length ? `<div class="card rows">${p.bring.map((x) => `<div class="kit">${icon(kitIcon(x))}<span>${esc(x)}</span></div>`).join("")}</div>` : '<div class="card sub">No kit list for this meet.</div>';
  } else if (S.part === "details") {
    h += meetDetailsHTML(id);
  } else {
    if (p.timesTBC) h += `<div class="tbc-line">${icon("clock")} Times to be confirmed</div>`;
    for (const d of p.days) {
      if (p.days.length > 1) h += `<div class="eyebrow quiet">${esc(d.label)}</div>`;
      h += d.steps.length ? `<div class="card steps">${d.steps.map(stepHTML).join("")}</div>` : `<div class="card sub">Nothing planned for this day yet.</div>`;
    }
    if (p.venue) h += `<button class="card tap row" data-go="venue:${esc(p.meet.venue)}"><span class="c-train">${icon("pin")}</span><span class="grow">${esc(E.vshort(p.venue))}</span><span class="chev"></span></button>`;
  }
  const dock = `<div class="actions">${p.venue ? `<a class="btn" href="${esc(directionsHref(p.venue))}" target="_blank" rel="noopener">${icon("nav")}Directions</a>` : ""}
    <button class="btn${p.venue ? " secondary round" : ""}" data-act="cal-meet" data-arg="${esc(id)}" aria-label="Add to Calendar">${icon("cal")}${p.venue ? "" : "Calendar"}</button>
    <button class="btn secondary round" data-act="share" data-arg="${esc(id)}" aria-label="Share meet details">${icon("share")}</button></div>`;
  return { body: h, dock };
}

function stepHTML(s) {
  const chips = s.races.length ? `<div class="chips">${s.races.map((r) =>
    `<span class="chip s-${L.strokeOf(r.event)}"><span>${esc(r.event)}</span>${r.problem ? `<span class="bad">${esc(r.problem)}</span>` : r.result ? `<span class="r">${esc(r.result)}</span>` : ""}${r.isPB ? `<span class="pb" aria-label="PB">${icon("star")}</span>` : ""}${medal(r.medal)}</span>`).join("")}</div>` : "";
  return `<div class="step${s.key ? " key" : ""}"><span class="tm">${esc(s.time || "")}</span><span class="rail" aria-hidden="true"></span>
    <div class="what"><div class="t">${esc(s.title)}</div>${s.detail ? `<div class="sub">${esc(s.detail)}</div>` : ""}${chips}</div></div>`;
}

function meetDetailsHTML(id) {
  const E = S.E;
  const d = L.meetDetails(E, id);
  let h = "";
  if (d.races.length) {
    h += `<div class="card rows">${d.races.map((r) => `<button class="race s-${L.strokeOf(r.event)}" data-go="${esc(r.route)}"><span class="sbar"></span><span class="grow">${esc(r.event)}${r.heatLane ? `<br><span class="sub">${esc(r.heatLane)}</span>` : ""}</span>` +
      (r.problem ? `<span class="dot t-crit">${esc(r.problem)}</span>` : r.result ? `${r.isPB ? `<span class="pb c-train" aria-label="PB">${icon("star")}</span>` : ""}${medal(r.medal)}<span class="t">${esc(r.result)}</span>`
        : `<span class="t${r.estimate ? " est" : ""}">${esc(r.entryTime || "")}</span>`) + "</button>").join("")}</div>`;
    if (d.races.every((r) => !r.result)) h += `<div class="note">Entry times${d.races.some((r) => r.estimate) ? " · grey = coach estimate" : ""}</div>`;
  } else if (d.entriesNote) h += `<div class="card sub">${esc(d.entriesNote)}</div>`;
  if (d.relays.length) h += `<div class="card rows">${d.relays.map((q) => `<div class="race s-relay"><span class="sbar"></span><span class="grow">${esc(q.event)}${q.leg ? `<br><span class="sub">${esc(q.leg)}</span>` : ""}</span>${medal(q.medal)}<span class="t">${esc(q.time || "")}</span></div>`).join("")}</div>`;
  h += `<div class="card rows">${d.facts.map(([k, v, route]) => route
    ? `<button class="row fact" data-go="${esc(route)}"><span class="grow"><span class="k">${esc(k)}</span><br>${esc(v)}</span><span class="chev"></span></button>`
    : `<div class="fact"><span class="k">${esc(k)}</span><br>${esc(v)}</div>`).join("")}</div>`;
  if (d.deadlines.length) h += `<div class="card rows">${d.deadlines.map((x) => `<div class="row"><span class="grow">${esc(x.what)}<br><span class="sub">${esc(x.label)}${x.time ? " · by " + esc(x.time) : ""}</span></span>${x.done ? '<span class="dot t-good">Done</span>' : x.optional ? '<span class="dot t-neutral">If needed</span>' : ""}</div>`).join("")}</div>`;
  if (d.entryLink) h += `<a class="btn secondary" href="${esc(d.entryLink)}" target="_blank" rel="noopener">Entry form</a>`;
  const folds = d.folds.map((f) => `<details><summary>${esc(f.title)}</summary><ul>${f.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`);
  if (d.eligibility) folds.push(`<details><summary>Events ${esc(L.swimmer(E).first)} could enter</summary><div class="table-wrap"><table>${d.eligibility}</table></div></details>`);
  if (d.standard) folds.push(`<button class="row" data-go="qualifying"><span class="grow">Qualifying times</span><span class="chev"></span></button>`);
  if (folds.length) h += `<div class="card rows">${folds.join("")}</div>`;
  return h;
}

function changePanel(id) {
  const c = L.changeDetail(S.E, id);
  if (!c) return { body: "" };
  let h = `<div class="row" style="padding:0;align-items:flex-start"><div class="grow"><h2 class="p-title">${esc(c.title)}</h2><div class="p-sub">${esc(c.when)}</div></div>${c.tag ? dot(c.tag) : ""}</div>`;
  if (c.sessions.length) h += `<div class="card rows">${c.sessions.map((s) => `<div class="row"><span class="num" style="font-weight:700">${esc(s.time)}</span><span class="grow sub">${esc([s.place, s.note].filter(Boolean).join(" · "))}</span>${s.maybe ? '<span class="dot t-warn">Maybe</span>' : ""}</div>`).join("")}</div>`;
  const info = [c.why && ["Why", c.why], c.note && ["Note", c.note]].filter(Boolean);
  if (info.length) h += `<div class="card rows">${info.map(([k, v]) => `<div class="fact"><span class="k">${esc(k)}</span><br>${esc(v)}</div>`).join("")}</div>`;
  if (c.was.length) h += `<details class="card"><summary>Earlier</summary><ul>${c.was.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`;
  return { body: h };
}

function sessionPanel(index) {
  const s = L.sessionDetail(S.E, index);
  if (!s) return { body: "" };
  let h = `<h2 class="p-title">${esc(s.title)}</h2><div class="p-sub">Every ${esc(s.day)} · <b class="num">${esc(s.time)}</b></div>`;
  if (s.note) h += `<div class="note">${esc(s.note)}</div>`;
  if (s.next.length) h += `<div class="card rows">${s.next.map((n) => `<div class="row"><span class="grow${n.off ? " sub" : ""}">${esc(n.label)}</span>${n.off ? `<span class="dot t-crit">${esc(n.reason || "Not going")}</span>` : ""}</div>`).join("")}</div>`;
  const dock = s.venue ? `<div class="actions"><a class="btn" href="${esc(directionsHref(s.venue.maps))}" target="_blank" rel="noopener">${icon("nav")}Directions</a>
    <button class="btn secondary" data-go="venue:${esc(s.venue.id)}">${esc(s.venue.name)}</button></div>` : "";
  return { body: h, dock };
}

function clubEventPanel(id) {
  const e = L.clubEvent(S.E, id);
  if (!e) return { body: "" };
  let h = `<h2 class="p-title">${esc(e.title)}</h2><div class="p-sub">${esc(e.when)}</div>`;
  if (e.notGoing) h += `<div class="flag crit">Not going</div>`;
  if (e.detail) h += `<div class="card">${esc(e.detail)}</div>`;
  if (e.place) h += e.venueId ? `<button class="card tap row" data-go="venue:${esc(e.venueId)}"><span class="c-train">${icon("pin")}</span><span class="grow">${esc(e.place)}</span><span class="chev"></span></button>` : `<div class="card row"><span class="c-train">${icon("pin")}</span><span class="grow">${esc(e.place)}</span></div>`;
  const dock = e.link ? `<a class="btn" href="${esc(e.link)}" target="_blank" rel="noopener">${e.deadline ? "Open the form" : "Open link"}</a>` : "";
  return { body: h, dock };
}

function venuePanel(id) {
  const v = L.venueDetail(S.E, id);
  if (!v) return { body: "" };
  let h = `<h2 class="p-title">${esc(v.short)}</h2>${v.address ? `<div class="p-sub">${esc(v.address)}</div>` : ""}`;
  if (v.notes.length) h += `<div class="card"><ul style="margin:0;padding-left:20px">${v.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>`;
  return { body: h, dock: `<div class="actions"><a class="btn" href="${esc(directionsHref(v.v))}" target="_blank" rel="noopener">${icon("nav")}Directions</a></div>` };
}

function dayPanel(d) {
  const x = L.dayDetail(S.E, d);
  return { body: `<h2 class="p-title">${esc(x.title)}</h2><div class="card">${x.lines.length ? x.lines.map(lineHTML).join("") : '<div class="free">Free</div>'}</div>` };
}

function searchPanel() {
  const E = S.E;
  const res = L.search(E, S.q);
  let h = `<input id="q" type="search" placeholder="Meets, strokes, days, pools…" value="${esc(S.q)}" aria-label="Search" autocomplete="off" enterkeyhint="search">`;
  if (!S.q.trim()) {
    const nx = L.nextRace(E);
    const tries = [nx && (nx.meet.short || nx.meet.name), "50 Back", "Thursday", "Pool"].filter(Boolean);
    h += `<div class="chips">${tries.map((t) => `<button class="chip" data-act="try" data-arg="${esc(t)}"><span>${esc(t)}</span></button>`).join("")}</div>`;
  } else if (!res.length) {
    h += `<div class="note">Nothing found for “${esc(S.q)}”.</div>`;
  } else {
    for (const s of res) h += `<div class="eyebrow quiet">${esc(s.title)}</div><div class="card rows">${s.rows.map((r) =>
      `<button class="row" data-go="${esc(r.route)}"><span class="grow">${esc(r.title)}${r.sub ? `<br><span class="sub">${esc(r.sub)}</span>` : ""}</span>${r.status ? dot(r.status) : '<span class="chev"></span>'}</button>`).join("")}</div>`;
  }
  return { body: `<div id="results">${h}</div>` };
}

function swimmerPanel() {
  const E = S.E;
  const sw = L.swimmer(E);
  const unwell = (E.D.contacts || []).some((c) => /unwell/i.test(c.role || ""));
  const latest = L.updates(E)[0];
  let h = `<div class="who"><span class="me">${esc(sw.initial)}</span><div><div class="n">${esc(sw.name)}</div><div class="sub">${esc([sw.squad, "age " + sw.age].filter(Boolean).join(" · "))}</div></div></div>`;
  if (sw.se) h += `<div class="actions"><a class="btn secondary" href="https://www.swimmingresults.org/individualbest/personal_best.php?mode=A&tiref=${encodeURIComponent(sw.se)}" target="_blank" rel="noopener">${icon("list")}Rankings</a>${sw.loginUrl ? `<a class="btn secondary" href="${esc(sw.loginUrl)}" target="_blank" rel="noopener">SE ${esc(sw.se)}</a>` : ""}</div>`;
  h += `<div class="tiles">
    <button class="tile" data-go="pools">${icon("pin")}<div class="t">Pools</div><div class="sub">${Object.keys(E.D.venues || {}).length} with directions</div></button>
    <button class="tile" data-go="contacts">${icon("people")}<div class="t">Contacts</div><div class="sub">${(E.D.contacts || []).length} people</div></button>
    ${unwell ? `<button class="tile" data-go="unwell">${icon("heart")}<div class="t">If unwell</div><div class="sub">Who to tell</div></button>` : ""}
    <button class="tile" data-go="updates">${icon("clock")}<div class="t">What changed</div><div class="sub">${latest ? esc(latest.label) : "Nothing yet"}</div></button></div>`;
  const src = Data.source();
  h += `<div class="eyebrow quiet">Settings</div><div class="card rows">
    <button class="row" data-go="data"><span class="grow">Data<br><span class="sub">${esc([srcLabel(src), src && src.kind !== "demo" ? dataLine() : ""].filter(Boolean).join(" · "))}</span></span><span class="chev"></span></button>
    <button class="row" data-act="cal-all"><span class="grow">Add the next 12 weeks to Calendar<br><span class="sub">Meets, deadlines and club events, with reminders for deadlines</span></span></button>
    <button class="row" data-go="documents"><span class="grow">Club documents</span><span class="sub">${(E.D.documents || []).length}</span><span class="chev"></span></button></div>`;
  if (isIOS && !standalone) h += `<div class="card"><b>Keep it on your Home Screen</b><div class="sub">In Safari, tap Share, then Add to Home Screen. It then opens like an app, works offline, and never needs reinstalling.</div></div>`;
  h += `<div class="foot">Version ${esc(S.built || "")}</div>`;
  return { body: h };
}
const srcLabel = (src) => (!src ? "Not connected" : src.kind === "github" ? "GitHub: " + src.repo : src.kind === "file" ? "File: " + (src.name || "swim-data.json") : "Sample data");

function contactsPanel(onlyUnwell = false) {
  const list = (S.E.D.contacts || []).filter((c) => !onlyUnwell || /unwell/i.test(c.role || ""));
  return { body: `<div class="card rows">${list.map((c) => `<div class="row"><span class="grow"><b>${esc(c.name)}</b>${c.role ? `<br><span class="sub">${esc(c.role)}</span>` : ""}</span>
    ${c.phone ? `<a class="circle" href="tel:${esc(c.phone)}" aria-label="Call ${esc(c.name)}">${icon("people")}</a>` : ""}
    ${c.email ? `<a class="circle" href="mailto:${esc(c.email)}" aria-label="Email ${esc(c.name)}">${icon("share")}</a>` : ""}</div>`).join("")}</div>` };
}
function poolsPanel() {
  const E = S.E;
  return { body: `<div class="card rows">${Object.entries(E.D.venues || {}).map(([id, v]) => `<button class="row" data-go="venue:${esc(id)}"><span class="grow">${esc(E.vshort(v))}</span><span class="chev"></span></button>`).join("")}</div>` };
}
function updatesPanel() {
  return { body: L.updates(S.E).slice(0, 12).map((u) => `<div class="eyebrow quiet">${esc(u.label)}</div><div class="card"><b>${esc(u.title)}</b>
    <ul style="margin:8px 0 0;padding-left:20px;font-size:15px">${u.items.map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul></div>`).join("") };
}
function documentsPanel() {
  const E = S.E;
  return { body: `<div class="card rows">${(E.D.documents || []).slice().sort((a, b) => ((a.doc_date || "") < (b.doc_date || "") ? 1 : -1)).map((d) =>
    `<div class="row"><span class="grow">${esc(d.title)}<br><span class="sub">${d.doc_date ? esc(E.fmt(d.doc_date)) : ""}</span></span></div>`).join("")}</div>` };
}
function seasonPanel() {
  const E = S.E, s = L.seasonSummary(E);
  let h = `<h2 class="p-title">Season ${esc(s.season)}</h2>`;
  if (s.training) h += `<div class="card"><div class="sub">Training</div><div class="ev-main"><span class="n" style="font-size:36px">${s.training.planned - s.training.missed}<span class="sub" style="font-size:18px"> of ${s.training.planned}</span></span></div><div class="sub">sessions since ${esc(E.fmt(s.training.from, false))}${s.training.cancelled ? ` · ${s.training.cancelled} cancelled by the club` : ""}</div></div>`;
  if (s.medals.length) h += `<div class="eyebrow quiet">Medals</div><div class="card rows">${s.medals.map((m) => `<div class="row">${medal(m.medal)}<span class="grow">${esc(m.event)}<br><span class="sub">${esc(m.meet)}</span></span><span class="num">${esc(m.time || "")}</span></div>`).join("")}</div>`;
  if (s.spend.length) h += `<div class="eyebrow quiet">Spent · ${esc(E.money(s.spent))}</div><div class="card rows">${s.spend.map((x) => `<div class="row"><span class="grow">${esc(x.what)}<br><span class="sub">${esc(x.label)}${x.paid ? "" : " · not paid yet"}</span></span><span class="num">${esc(E.money(x.amount))}</span></div>`).join("")}</div>`;
  return { body: h };
}
function raceLogPanel() {
  const list = L.raceLog(S.E).filter((r) => r.official || S.unofficial);
  return { body: `<h2 class="p-title">All races</h2><div class="card rows">${list.map((r) => `<div class="row"><span class="sub" style="width:54px">${esc(r.label)}</span><span class="grow">${esc(r.event)}<br><span class="sub">${esc(r.note)}</span></span>${r.isPB ? `<span class="c-train" aria-label="PB">${icon("star")}</span>` : ""}${medal(r.medal)}<span class="num">${esc(r.time || "")}</span></div>`).join("")}</div>` };
}
function medalsPanel() {
  const list = L.medals(S.E);
  return { body: `<h2 class="p-title">Medals</h2>${list.length ? `<div class="card rows">${list.map((m) => `<div class="row">${medal(m.medal)}<span class="grow">${esc(m.event)}<br><span class="sub">${esc(m.meet)} · ${esc(m.label)}</span></span><span class="num">${esc(m.time || "")}</span></div>`).join("")}</div>` : '<div class="note">No medals yet.</div>'}` };
}
function qualifyingPanel() {
  const q = L.qualifying(S.E);
  if (!q) return { body: '<div class="note">No qualifying times in the data.</div>' };
  let h = `<h2 class="p-title">Qualifying</h2><div class="p-sub">${esc(q.name)} · age group ${esc(q.group)}</div>`;
  for (const c of q.courses) {
    h += `<div class="eyebrow quiet">${c.course === "LC" ? "50m pool" : "25m pool"}</div><div class="card table-wrap"><table><thead><tr><th>Event</th>${c.levels.map((l) => `<th>${esc(l)}</th>`).join("")}<th>PB</th><th></th></tr></thead><tbody>` +
      c.rows.map((r) => `<tr><td>${esc(r.event)}</td>${r.times.map((t) => `<td class="num">${esc(t || "–")}</td>`).join("")}<td class="num">${esc(r.pb || "–")}</td><td>${r.made ? `<span class="dot t-good">${esc(r.made)}</span>` : esc(r.gap || "")}</td></tr>`).join("") + "</tbody></table></div>";
  }
  if (q.note) h += `<div class="note">${esc(q.note)}</div>`;
  return { body: h };
}
function weeksPanel() {
  const list = L.weekJumps(S.E);
  return { body: `<h2 class="p-title">Jump to a week</h2><div class="card rows">${list.map((w) => `<button class="row" data-act="jump" data-arg="${w.offset}"><span class="grow">${esc(w.isThisWeek ? "This week" : w.range)}${w.highlights.length ? `<br><span class="sub${w.hasMeet ? " c-meet" : ""}">${esc(w.highlights.join(" · "))}</span>` : ""}</span>${w.hasMeet ? `<span class="c-meet">${icon("meet")}</span>` : ""}</button>`).join("")}</div>` };
}
function timesMenuPanel() {
  return { body: `<div class="card rows">
    <button class="toggle" role="switch" aria-checked="${S.unofficial}" data-act="unofficial"><span>Include unofficial swims</span><span class="sw"></span></button>
    <button class="row" data-go="racelog"><span class="c-train">${icon("list")}</span><span class="grow">All races</span><span class="chev"></span></button>
    <button class="row" data-go="qualifying"><span class="c-train">${icon("target")}</span><span class="grow">Qualifying times</span><span class="chev"></span></button>
    <button class="row" data-go="medals"><span class="c-train">${icon("medal")}</span><span class="grow">Medals</span><span class="chev"></span></button></div>` };
}

function dataPanel() {
  const src = Data.source();
  let h = `<h2 class="p-title">Data</h2><div class="p-sub">${esc([srcLabel(src), src && src.kind !== "demo" ? dataLine() : ""].filter(Boolean).join(" · "))}</div>`;
  if (src && src.kind === "github") h += `<button class="btn" data-act="refresh">${icon("refresh")}Check for new data</button>`;
  h += `<div class="card"><b>The data file</b><div class="sub">Pick swim-data.json (e.g. iCloud Drive › Swim). It stays on this phone; pick it again after an update.</div>
    <label class="btn secondary" style="margin-top:10px">${icon("file")}Choose file<input type="file" accept=".json,application/json" data-act="file" hidden></label></div>`;
  h += `<div class="card"><b>From a private GitHub repository</b><div class="sub">Updates by itself. Paste the setup code, or a read-only token.</div>
    <form data-form="github" style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
      <label class="f">Setup code or token<input type="text" name="token" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
      <label class="f">Repository<input type="text" name="repo" value="${esc((src && src.repo) || defaultRepo())}" placeholder="owner/swim-squad-data" autocapitalize="off" autocorrect="off"></label>
      <label class="f">File<input type="text" name="path" value="${esc((src && src.path) || "swim-data.json")}" autocapitalize="off" autocorrect="off"></label>
      ${S.setupError ? `<div class="err" role="alert">${esc(S.setupError)}</div>` : ""}
      <button class="btn" type="submit"${S.busy ? " disabled" : ""}>${icon("cloud")}${S.busy ? "Connecting…" : "Connect"}</button></form></div>`;
  if (S.demoAvailable) h += `<button class="btn secondary" data-act="demo">Use the sample data</button>`;
  if (src) h += `<button class="btn secondary" data-act="forget">Forget the data on this phone</button>`;
  h += `<div class="note">The data never goes anywhere except this phone. With GitHub, the phone reads the file directly using its own token.</div>`;
  return { body: h };
}
function defaultRepo() {
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/);
  return m ? m[1] + "/swim-squad-data" : "";
}

// ---------- first run ----------

function setupView() {
  return `<div class="setup"><h1>Swim Squad</h1><p class="sub">Connect the swim data to start. It stays on this phone.</p>
    ${S.error ? `<div class="err">${esc(S.error)}</div>` : ""}
    ${dataPanel().body.replace(/<h2 class="p-title">Data<\/h2><div class="p-sub">[^<]*<\/div>/, "")}
    ${isIOS && !standalone ? `<div class="card"><b>Tip</b><div class="sub">Add it to your Home Screen first (Share › Add to Home Screen) and connect from there: the Home Screen app keeps its own data.</div></div>` : ""}</div>`;
}

// ---------- render ----------

function render() {
  const view = $("#view");
  if (!S.E) {
    view.innerHTML = setupView();
    $("#tabbar").hidden = true;
    return;
  }
  $("#tabbar").hidden = false;
  let html = "";
  try { html = S.tab === "meets" ? meetsView() : S.tab === "times" ? timesView() : weekView(); }
  catch (e) { console.error(e); html = `<div class="card err">Something in the data couldn't be shown: ${esc(e.message)}</div>`; }
  view.innerHTML = `<main class="screen">${html}</main>`;
  for (const b of document.querySelectorAll("#tabbar button")) b.setAttribute("aria-current", b.dataset.tab === S.tab ? "page" : "false");
  weekSwipe();
}

function weekSwipe() {
  const card = $("#weekcard");
  if (!card) return;
  let x0 = null, y0 = null;
  card.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  card.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { S.week += dx < 0 ? 1 : -1; render(); }
  });
}

function setData(raw) {
  S.raw = raw;
  try { S.E = createEngine(raw, FIXED_TODAY); S.error = null; S.day = S.E.todayIso; }
  catch (e) { console.error(e); S.E = null; S.error = "The data couldn't be read: " + e.message; }
  render();
  if (S.sheets.length) renderSheet(false);
}

async function refresh({ quiet = true } = {}) {
  S.lastCheck = Date.now();
  try {
    const r = await Data.refresh();
    if (r.changed) { setData(r.raw); banner("Updated · " + dataLine()); }
    else if (!quiet) banner(r.skipped ? "Pick the file again to update" : "Already up to date");
  } catch (e) {
    if (!quiet || !S.E) banner(e.message, { bad: true });
  }
}

// ---------- actions ----------

async function act(name, arg, el) {
  const E = S.E;
  switch (name) {
    case "week": S.week = arg === "home" ? 0 : S.week + +arg; render(); break;
    case "jump": S.week = +arg; closePanel(); break;
    case "past": S.pastOpen = !S.pastOpen; render(); break;
    case "course": S.course = arg; S.event = null; Data.setPrefs({ course: arg }); render(); break;
    case "event": S.event = arg; render(); break;
    case "part": S.part = arg; renderSheet(false); break;
    case "close": closePanel(); break;
    case "back": backPanel(); break;
    case "try": S.q = arg; renderSheet(false); break;
    case "unofficial": S.unofficial = !S.unofficial; Data.setPrefs({ unofficial: S.unofficial }); render(); renderSheet(false); break;
    case "tick": {
      Data.toggleTick(arg);
      render(); if (S.sheets.length) renderSheet(false);
      banner("Ticked off", { action: { label: "Undo", run: () => { Data.toggleTick(arg); render(); if (S.sheets.length) renderSheet(false); } } });
      break;
    }
    case "banner": { const b = $("#banner"); if (b._action) b._action(); b.classList.remove("in"); break; }
    case "share": {
      const m = E.D.meets.find((x) => x.id === arg);
      const text = E.shareText(m);
      try {
        if (navigator.share) await navigator.share({ title: m.name, text });
        else { await navigator.clipboard.writeText(text); banner("Copied the meet details"); }
      } catch (e) { if (e && e.name !== "AbortError") banner("Couldn't share", { bad: true }); }
      break;
    }
    case "cal-meet": {
      const m = E.D.meets.find((x) => x.id === arg);
      const evs = L.swimmerDates(m).filter((d) => E.days(d) >= 0 || L.swimmerDates(m).length === 1).map((d) => Cal.meetEvent(E, m, d));
      saveCalendar(evs, (m.short || m.name).replace(/\W+/g, "-") + ".ics");
      break;
    }
    case "cal-all": saveCalendar(Cal.upcomingEvents(E, 12), "swim-squad.ics"); break;
    case "refresh": await refresh({ quiet: false }); renderSheet(false); break;
    case "demo": try { setData(await Data.loadDemo()); closePanel(); } catch (e) { banner(e.message, { bad: true }); } break;
    case "forget": if (confirm("Forget the swim data on this phone?")) { Data.forget(); S.E = null; S.sheets = []; $("#sheets").innerHTML = ""; document.body.style.overflow = ""; render(); } break;
  }
}

function saveCalendar(events, filename) {
  if (!events.length) { banner("Nothing coming up to add"); return; }
  const text = Cal.calendarFile(events);
  const a = document.createElement("a");
  if (isIOS) {
    // iOS opens a calendar file as an "Add to Calendar" preview.
    a.href = "data:text/calendar;charset=utf-8," + encodeURIComponent(text);
    a.target = "_blank";
  } else {
    a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
    a.download = filename;
  }
  document.body.appendChild(a); a.click(); a.remove();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab], [data-go], [data-act]");
  if (!t || t.disabled) return;
  if (t.dataset.tab) {
    if (S.tab === t.dataset.tab) { window.scrollTo({ top: 0, behavior: "smooth" }); if (S.tab === "week") { S.week = 0; render(); } return; }
    S.tab = t.dataset.tab; Data.setPrefs({ tab: S.tab }); render(); window.scrollTo(0, 0); return;
  }
  if (t.dataset.go) { e.preventDefault(); openPanel(t.dataset.go); return; }
  if (t.dataset.act && t.tagName !== "INPUT") { act(t.dataset.act, t.dataset.arg, t); }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "q") {
    S.q = e.target.value;
    const res = $("#results");
    if (res) {
      const tmp = document.createElement("div");
      tmp.innerHTML = searchPanel().body;
      // keep the input (and the keyboard) where it is; replace only what's under it
      const input = res.querySelector("#q");
      [...res.childNodes].forEach((n) => { if (n !== input) n.remove(); });
      [...tmp.firstChild.childNodes].forEach((n) => { if (n.id !== "q") res.appendChild(n); });
    }
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.dataset.act === "file" && e.target.files[0]) {
    try { setData(await Data.importFile(e.target.files[0])); S.setupError = null; closePanel(); banner("Data loaded · " + dataLine()); }
    catch (err) { S.setupError = err.message; render(); if (S.sheets.length) renderSheet(false); }
  }
});

document.addEventListener("submit", async (e) => {
  if (e.target.dataset.form !== "github") return;
  e.preventDefault();
  const f = new FormData(e.target);
  const setup = Data.parseSetup(f.get("token"));
  const gh = { repo: (setup && setup.repo) || f.get("repo"), path: (setup && setup.path) || f.get("path"), token: (setup && setup.token) || Data.cleanToken(f.get("token")) };
  const redraw = () => { if (S.sheets.length) renderSheet(false); else render(); };
  S.busy = true; S.setupError = null; redraw();
  try {
    const raw = await Data.connectGitHub(gh);
    S.busy = false; setData(raw); closePanel(); banner("Connected · " + dataLine());
  } catch (err) {
    S.busy = false; S.setupError = err.message; redraw();
    const box = document.querySelector('[data-form="github"] .err');
    if (box) box.scrollIntoView({ block: "center", behavior: "smooth" });
  }
});

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.sheets.length) closePanel(); });

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !S.raw) return;
  if (!FIXED_TODAY && S.E && createEngine(S.raw).todayIso !== S.day) setData(S.raw);     // it's a new day
  if (Date.now() - S.lastCheck > 60000) refresh();
});

// ---------- start ----------

async function start() {
  try { const v = await (await fetch("./version.json", { cache: "no-store" })).json(); S.built = v.built + " · " + v.version; S.demoAvailable = !!v.demo; } catch { /* offline: fine */ }
  // A setup link (…#connect=CODE) connects straight away.
  const setup = location.hash.includes("connect=") ? Data.parseSetup(location.hash) : null;
  if (setup && setup.repo) {
    history.replaceState(null, "", location.pathname + location.search);
    try { await Data.connectGitHub(setup); } catch (e) { S.setupError = e.message; }
  }
  const { raw } = Data.cached();
  if (raw) setData(raw);
  else if (S.demoAvailable && params.has("demo")) { try { setData(await Data.loadDemo()); } catch { render(); } }
  else render();
  if (params.get("open") && S.E) openPanel(params.get("open"));
  if (S.raw) refresh();
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!reloaded && !S.sheets.length) { reloaded = true; location.reload(); } });
  }
}
start();
