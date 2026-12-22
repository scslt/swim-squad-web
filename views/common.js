// Pieces shared by the tabs and the panels. Every value from the data goes through `html`, which escapes it.
import { html, raw, icon } from "../ui.js";
import * as L from "../core/logic.js";
import { lastUpdated } from "../core/contract.js";

const TONE_ICON = { good: "done", info: "clock", warn: "warn", crit: "stop", neutral: "dash" };

/** A status: shape + colour + word (never colour alone). `st` is { tone, label }. */
export const status = (st, { pill = false } = {}) =>
  st ? html`<span class="st ${st.tone}${pill ? " pill" : ""}">${icon(TONE_ICON[st.tone] || "dash")}${st.label}</span>` : "";

export const chev = () => icon("next", null, "chev");

export const medal = (m) => (m ? html`<span class="medal ${m}" role="img" aria-label="${m} medal"></span>` : "");
export const pbStar = () => icon("star", "PB", "pbstar");

/** The header row of a tab: large title, then search and the swimmer button. */
export function top(title, sw, extra = "") {
  return html`<header class="top"><h1 id="page-title" tabindex="-1">${title}</h1>${extra}
    <button class="fab" data-go="search" aria-label="Search">${icon("search")}</button>
    <button class="fab me" data-go="swimmer" aria-label="${sw.first || "Swimmer"}, settings and contacts"><span aria-hidden="true">${sw.initial}</span></button></header>`;
}

const LINE_MARK = { changed: { tone: "warn", label: "Changed" }, extra: { tone: "info", label: "Extra" }, cancelled: { tone: "crit", label: "Cancelled" }, notGoing: { tone: "crit", label: "Not going" } };

/** One thing on a day: time first, then what and where. A 48pt row; tapping opens its panel. */
export function line(l) {
  const mark = l.mark === "changed" && l.was ? { tone: "warn", label: "Changed, " + l.was } : LINE_MARK[l.mark];
  const time = l.time ? html`<span class="tm">${l.time}${l.end && !l.off ? html`<span class="end"><span class="sr">until </span>${l.end}</span>` : ""}</span>` : l.category === "meet" ? html`<span class="tm tbc">TBC</span>` : html`<span class="tm"></span>`;
  const sub = [l.place ? html`<span>${l.place}</span>` : "", mark ? status(mark) : ""].filter(Boolean);
  return html`<button class="line ${l.category}${l.off ? " off" : ""}" data-go="${l.route}">${time}<span class="ico">${icon(l.category)}</span>
    <span class="body"><span class="t">${l.title}</span>${sub.length ? html`<span class="sub">${sub.length === 2 ? [sub[0], raw(" · "), sub[1]] : sub}</span>` : ""}</span></button>`;
}

/** A to-do with its own tick. */
export function todo(t, ticked = false) {
  const tick = t.tickKey
    ? html`<button class="tick" data-act="tick" data-arg="${t.tickKey}" aria-pressed="${ticked}" aria-label="Done: ${t.title}">${icon(ticked ? "done" : "circle")}</button>`
    : html`<span class="tick wait" aria-hidden="true">${icon(t.wait ? "clock" : "circle")}</span>`;
  const due = t.due ? html`<span class="due${t.urgent ? " urgent" : ""}">${t.urgent ? icon("warn") : ""} ${t.due}</span>` : "";
  const body = html`<span class="grow"><span class="t">${t.title}</span>${due ? html`<span class="sub">${due}</span>` : ""}</span>`;
  return html`<div class="todo">${tick}${t.route ? html`<button class="what" data-go="${t.route}">${body}${chev()}</button>` : html`<span class="what">${body}</span>`}</div>`;
}

/** The next race, as the one big card. */
export function hero(E, nx, st, big = false) {
  const c = L.countdown(nx.days);
  const name = nx.meet.short || nx.meet.name;
  const count = c.number ? html`<span class="count"><b>${c.number}</b><span>${c.unit}</span></span>` : html`<span class="count">${icon("meet")}<span>${c.unit}</span></span>`;
  const facts = html`<span class="facts"><span>${E.fmt(nx.date)}</span><span>Warm-up ${nx.warmUp ? html`<b>${nx.warmUp}</b>` : html`<b class="tbc">TBC</b>`}</span>${nx.races ? html`<span><b>${nx.races}</b> ${nx.races === 1 ? "race" : "races"}</span>` : ""}</span>`;
  const eyebrow = c.number ? "Next race" : "Race day";
  if (big) {
    return html`<button class="card hero big" data-go="meet:${nx.meet.id}"><span class="head"><span class="eyebrow grow">${eyebrow}</span>${status(st, { pill: true })}</span>
      ${count}<span class="name">${name}</span>${facts}</button>`;
  }
  return html`<button class="card hero" data-go="meet:${nx.meet.id}">${count}<span class="what"><span class="eyebrow">${eyebrow}</span><span class="name">${name}</span>${facts}</span>${chev()}</button>`;
}

const POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/i;
/**
 * Maps guesses when it's only given a name, and can pick a nearby business instead. So: the dashboard's search if it
 * has a postcode, else the pool's address if that has one, else the search as it is.
 */
export function directionsTo(v) {
  if (v.maps_query && POSTCODE.test(v.maps_query)) return v.maps_query;
  if (v.address && POSTCODE.test(v.address)) return v.address;
  return v.maps_query || [v.name, v.address].filter(Boolean).join(", ");
}
export const directionsHref = (v) => "https://maps.apple.com/?daddr=" + encodeURIComponent(directionsTo(v));

/**
 * The race-day card (today or tomorrow): what's next by the clock, and the two things a parent needs then,
 * directions and the kit list, one tap away.
 */
export function raceCard(E, rs) {
  const id = rs.meet.id, name = rs.meet.short || rs.meet.name;
  const eyebrow = rs.days === 1 ? "Tomorrow" : rs.done ? "Today · racing done" : rs.now ? "Racing now" : "Race day · today";
  const nx = rs.next;
  const races = (x) => x.races.map((r) => r.event).join(", ");
  const next = rs.now
    ? html`<span class="next"><span><b>${races(rs.now)}</b></span></span>${nx ? html`<span class="then">Next <b class="num">${nx.time}</b> ${nx.title}</span>` : ""}`
    : nx ? html`<span class="next"><b class="num">${nx.time}</b><span>${nx.title}${nx.races.length ? html` · <b>${races(nx)}</b>` : ""}</span></span>`
    : rs.days === 1 ? html`<span class="next"><span>Times not out yet</span></span>` : "";
  return html`<section class="card hero soon" aria-labelledby="soon-h">
    <button class="open" data-go="meet:${id}"><span class="count">${icon("meet")}</span><span class="what"><span class="eyebrow">${eyebrow}</span><span class="name" id="soon-h">${name}</span>${next}</span>${chev()}</button>
    ${rs.done ? "" : html`<div class="btns">${rs.venue ? html`<a class="btn" href="${directionsHref(rs.venue)}" target="_blank" rel="noopener">${icon("nav")}Directions</a>` : ""}
      ${rs.bring ? html`<button class="btn quiet" data-act="meet-bring" data-arg="${id}">${icon("bag")}Bring · ${rs.bring}</button>` : ""}</div>`}</section>`;
}

/** A list row that opens something. */
export const navRow = (route, title, sub, lead) =>
  html`<button class="row" data-go="${route}">${lead ? icon(lead, null, "lead") : ""}<span class="grow"><span class="t">${title}</span>${sub ? html`<span class="sub">${sub}</span>` : ""}</span>${chev()}</button>`;

// ---------- how fresh the data is (two clocks: when it was written, when this phone last checked) ----------

const DAY = 86400000;
function when(ms, now = Date.now()) {
  const d = new Date(ms), n = new Date(now);
  const mins = Math.round((now - ms) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  if (d.toDateString() === n.toDateString()) return "at " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (new Date(now - DAY).toDateString() === d.toDateString()) return "yesterday";
  if (now - ms < 6 * DAY) return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * { text, stale } for the footer: "Updated Tuesday · checked 2 min ago". Stale (amber) when the data is over a week old.
 * `written` comes from the file (meta.last_updated) or its date on GitHub; `checked` is this phone's last look.
 */
export function freshness(raw0, meta, source, { offline = false, failed = null } = {}) {
  if (!source) return { text: "", stale: false };
  if (source.kind === "demo") return { text: "Sample data", stale: false };
  const now = Date.now();
  const fileDay = lastUpdated(raw0);
  const written = (meta && meta.fileDate) || (fileDay ? Date.parse(fileDay + "T12:00:00") : null);
  const bits = [];
  if (written) bits.push("Updated " + when(written, now));
  if (failed) bits.push(failed);
  else if (offline) bits.push("offline");
  else if (source.kind === "github" && meta && meta.checked) bits.push("checked " + when(meta.checked, now));
  else if (source.kind === "file") bits.push("from a file");
  return { text: bits.join(" · "), stale: !!written && now - written > 7 * DAY };
}

export function foot(f) {
  if (!f.text) return "";
  return html`<p class="foot">${f.stale ? html`<span class="warn">${icon("warn")} May be out of date.</span> ` : ""}${f.text}</p>`;
}
