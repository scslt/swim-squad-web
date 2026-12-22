// Swim Squad web app: three tabs (Week, Meets, Times) and one panel that slides up over them.
//
// Where you are lives in the address (router.js), so the Back button and the iOS edge swipe close a panel, step back
// inside it, or do nothing else: tabs and weeks replace the address rather than adding to it, and opening something
// that's already open goes back to it instead of stacking a copy. The logic (core/) never touches the page.
import * as L from "./core/logic.js";
import * as Cal from "./core/ics.js";
import { createEngine } from "./core/engine-host.js";
import { tolerant } from "./core/contract.js";
import * as Data from "./data.js";
import * as Router from "./router.js";
import { html, icon, $, sheet, showSheet, hideSheet, announce, tap } from "./ui.js";
import { freshness } from "./views/common.js";
import { weekView } from "./views/week.js";
import { meetsView } from "./views/meets.js";
import { timesView } from "./views/times.js";
import { panel, searchResults, TITLES } from "./views/panels.js";
import { setupView } from "./views/setup.js";

const params = new URLSearchParams(location.search);
const realDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
const FIXED_TODAY = realDay(params.get("today") || "") ? params.get("today") : null;
const TAB_NAMES = { week: "Week", meets: "Meets", times: "Times" };
const TABS = ["week", "meets", "times"];
const prefs = Data.prefs();

const S = {
  raw: null, E: null, meta: {}, source: null, error: null, built: null, demoAvailable: false,
  tab: null, week: 0, panels: [], part: "day", q: "",
  course: prefs.course, unofficial: prefs.unofficial, event: null, pastOpen: false,
  scroll: {}, pscroll: {}, pheight: {}, titles: {}, opener: null, busy: false, setupError: null, lastCheck: 0, lastError: null, afterClose: null,
  fresh: { text: "", stale: false }, reloadPending: false, startedAt: Date.now(),
  isIOS: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
  standalone: matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
  defaultRepo: "",
};
{ const m = location.hostname.match(/^([\w-]+)\.github\.io$/); S.defaultRepo = m ? m[1] + "/swim-squad-data" : ""; }

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const bigText = () => parseFloat(getComputedStyle(document.documentElement).fontSize) >= 22;
const current = () => ({ tab: S.tab, arg: S.tab === "week" && S.week ? String(S.week) : "", panels: S.panels });

// ---------- rendering ----------

function refreshFresh() {
  S.fresh = freshness(S.raw, S.meta, S.source, { offline: !navigator.onLine, failed: S.lastError });
  S.expiry = Data.expiryWarning(S.source && S.source.expires, Date.now());
}

function render() {
  refreshFresh();
  const now = new Date();
  S.nowMin = now.getHours() * 60 + now.getMinutes();
  const view = $("#view"), tabbar = $("#tabbar");
  const focusKey = keyOf(document.activeElement);
  if (!S.E) {
    const typed = fieldsOf(view);
    view.innerHTML = String(setupView(S));
    restoreFields(view, typed);
    refocus(focusKey, view);
    tabbar.hidden = true;
    document.title = "Swim Squad";
    $(".topbar span").textContent = "Swim Squad";
    onScroll();
    return;
  }
  tabbar.hidden = false;
  let out;
  try {
    out = S.tab === "meets" ? meetsView(S, S.E) : S.tab === "times" ? timesView(S, S.E, bigText()) : weekView(S, S.E, Data.ticks());
  } catch (e) {
    console.error(e);
    out = html`<div class="card"><p class="t">Something in the data couldn’t be shown</p><p class="sub">${e.message}</p></div>`;
  }
  const y = scrollY;
  view.innerHTML = `<main id="main">${out}</main>`;
  if (scrollY !== y) scrollTo(0, y);                              // WebKit can lose the place while the old view is swapped out
  for (const a of tabbar.querySelectorAll("a")) {
    if (a.dataset.tab === S.tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  if (!S.panels.length) document.title = TAB_NAMES[S.tab] + " · Swim Squad";
  $(".topbar span").textContent = TAB_NAMES[S.tab];
  onScroll();
  refocus(focusKey, view);
}

/** A key that finds "the same control" after a re-render, so focus isn't lost when the screen is redrawn. */
function keyOf(el) {
  if (!el || el === document.body) return null;
  if (el.matches && el.matches("input, textarea")) return el.name ? `[name="${CSS.escape(el.name)}"]` : el.id ? "#" + CSS.escape(el.id) : null;
  const t = el.closest && el.closest("[data-act], [data-go], [data-tab]");
  if (!t) return null;
  return t.dataset.act ? `[data-act="${CSS.escape(t.dataset.act)}"]${t.dataset.arg != null ? `[data-arg="${CSS.escape(t.dataset.arg)}"]` : ""}`
    : t.dataset.go ? `[data-go="${CSS.escape(t.dataset.go)}"]` : null;
}
/** What's typed in a form, so a redraw (a background refresh, going online) doesn't wipe a token being pasted. */
function fieldsOf(root) {
  const out = {};
  for (const el of root.querySelectorAll("input[name]:not([type=file]), textarea[name]")) if (el.value !== el.defaultValue) out[el.name] = el.value;
  return out;
}
function restoreFields(root, typed) {
  for (const [name, v] of Object.entries(typed)) { const el = root.querySelector(`[name="${CSS.escape(name)}"]`); if (el) el.value = v; }
}
function refocus(key, root) {
  if (!key) return;
  const el = root.querySelector(key);
  if (el && document.activeElement !== el) el.focus({ preventScroll: true });
}

// ---------- the panel ----------

function titleOf(route) {
  if (S.titles[route]) return S.titles[route];
  const kind = route.split(":")[0];
  if (TITLES[kind]) return TITLES[kind];
  try { return (S.titles[route] = panel(S, S.E, route, Data.ticks()).title); } catch { return "Back"; }
}

function renderSheet(prevPanels = S.panels) {
  const d = sheet();
  const top = S.panels[S.panels.length - 1];
  const sameTop = prevPanels[prevPanels.length - 1] === top && d.open;
  const body = $(".body", d);
  const keepScroll = sameTop && body ? body.scrollTop : 0;
  const focusKey = sameTop ? keyOf(document.activeElement) : null;
  const typed = sameTop ? fieldsOf(d) : {};
  let p;
  try { p = panel(S, S.E, top, Data.ticks()); }
  catch (e) { console.error(e); p = { title: "", body: html`<h2 class="ptitle" id="sheet-title" tabindex="-1">Couldn’t show this</h2><p class="note">${e.message}</p>` }; }
  S.titles[top] = p.title;
  const prev = S.panels.length > 1 ? S.panels[S.panels.length - 2] : null;
  d.classList.toggle("tall", !!p.tall);
  const t = $("#toast"), toastHere = d.contains(t);
  if (toastHere) document.body.appendChild(t);                    // rescue it from the redraw
  d.innerHTML = String(html`<div class="bar"><span class="grab" aria-hidden="true"></span>
      ${prev ? html`<button class="bt" data-act="back" aria-label="Back to ${titleOf(prev)}">${icon("back")}<span class="crumb" aria-hidden="true">${titleOf(prev)}</span></button>` : ""}
      <button class="bt x" data-act="close" aria-label="Close">${icon("close")}</button></div>
    <div class="body" tabindex="0">${p.body}</div>${p.dock ? html`<div class="dock">${p.dock}</div>` : ""}
    <div id="sheet-announce" class="sr" role="status" aria-live="polite"></div>`);
  if (toastHere) d.appendChild(t);
  document.title = (p.title || "Swim Squad") + " · Swim Squad";
  if (sameTop) {
    restoreFields(d, typed);
    $(".body", d).scrollTop = keepScroll;
    refocus(focusKey, d);
  }
  else if (S.panels.length < prevPanels.length && S.pscroll[top]) $(".body", d).scrollTop = S.pscroll[top];   // back where you were
  return sameTop;
}

function syncSheet(prevPanels) {
  const d = sheet();
  if (!S.panels.length) {
    syncUnder(prevPanels);
    if (d.open) {
      hideSheet().then(() => {
        document.body.classList.remove("locked");
        const back = S.opener && document.contains(S.opener) ? S.opener : $("#page-title");
        if (back) back.focus({ preventScroll: true });
        S.opener = null;
      });
    }
    if (S.E) document.title = TAB_NAMES[S.tab] + " · Swim Squad";
    if (S.afterClose) { const f = S.afterClose; S.afterClose = null; f(); }
    return;
  }
  const wasOpen = d.open && !d.classList.contains("closing");
  const same = renderSheet(prevPanels);
  if (!wasOpen) { showSheet(); document.body.classList.add("locked"); }
  else if (!same && !reduced()) {                                  // a card slides up over the last, or the last comes forward
    const cls = S.panels.length > prevPanels.length ? "push" : "pop";
    d.classList.remove("push", "pop"); void d.offsetWidth; d.classList.add(cls);
    d.addEventListener("animationend", () => d.classList.remove(cls), { once: true });
  }
  syncUnder(prevPanels);
  if (!same) {
    const q = $("#q", d);
    if (q && !S.isIOS) q.focus();
    else { const t = $("#sheet-title", d); if (t) t.focus({ preventScroll: true }); }
  }
}

/**
 * The card underneath: when one panel opens from another (an entry from a meet), the one you came from stays in
 * view, set back and dimmed above the new card, as iOS stacks its sheets. A tap on it goes back to it.
 */
function syncUnder(prevPanels) {
  let u = $("#under");
  const prev = S.panels.length > 1 ? S.panels[S.panels.length - 2] : null;
  sheet().classList.toggle("stacked", !!prev);
  if (!prev) {
    if (u && !u.classList.contains("leaving")) {
      if (reduced() || S.panels.length) u.remove();
      else { u.classList.add("leaving"); setTimeout(() => u.remove(), 300); }
    }
    return;
  }
  if (u && u.classList.contains("leaving")) { u.remove(); u = null; }
  const fresh = !u;
  if (!u) {
    u = document.createElement("div");
    u.id = "under"; u.className = "under"; u.inert = true; u.setAttribute("aria-hidden", "true");
    document.body.appendChild(u);
  }
  if (u.dataset.route !== prev) {
    let p;
    try { p = panel(S, S.E, prev, Data.ticks()); } catch { p = { body: "" }; }
    u.innerHTML = String(html`<div class="bar"><span class="grab"></span></div><div class="body">${p.body}</div>`);
    u.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
    u.dataset.route = prev;
    $(".body", u).scrollTop = S.pscroll[prev] || 0;
  }
  // As tall as the card was, and always peeking above the one on top.
  const top = sheet().offsetHeight || 0;
  u.style.height = Math.max(S.pheight[prev] || 0, top + 16) + "px";
  if (fresh && prevPanels.length < S.panels.length && !reduced()) {
    u.classList.add("fresh"); void u.offsetWidth; u.classList.remove("fresh");
  }
}

// ---------- navigation ----------

/** Applies a route (from Back/Forward, a link, or our own navigation). */
function apply(route) {
  const prevPanels = S.panels;
  const week = route.tab === "week" ? parseInt(route.arg, 10) || 0 : S.week;
  const viewChanged = route.tab !== S.tab || week !== S.week;
  if (route.tab !== S.tab && S.tab) S.scroll[S.tab] = scrollY;
  const tabChanged = route.tab !== S.tab;
  S.tab = route.tab;
  S.week = week;
  S.panels = S.E ? route.panels : route.panels.filter((p) => p === "data");
  if (S.tab !== prefs.tab) { Data.setPrefs({ tab: S.tab }); prefs.tab = S.tab; }
  if (viewChanged) {
    render();
    if (tabChanged) scrollTo(0, S.scroll[S.tab] || 0);
  }
  if (S.focusAfter && !S.panels.length) { const el = $(S.focusAfter); S.focusAfter = null; if (el) el.focus({ preventScroll: true }); }
  if (S.panels.join("|") !== prevPanels.join("|") || (S.panels.length && !sheet().open)) syncSheet(prevPanels);
}

function goTab(tab, slide) {
  if (S.panels.length) return;
  if (tab === S.tab) {                                            // tapping the tab you're on: back to the top (and to this week)
    if (tab === "week" && S.week) setWeek(0);
    scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
    return;
  }
  go({ tab, arg: tab === "week" && S.week ? String(S.week) : "", panels: [] });
  const m = $("#main");
  if (slide && m && !reduced()) m.classList.add(slide);
  const h = $("#page-title");
  if (h) h.focus({ preventScroll: true });
}

/** Moves the app to `route` (tab, week, panels). No history: Back is the app's own (see router.js). */
function go(route) {
  Router.show(route);
  apply(route);
}

const isHome = (r) => r.tab === "week" && !r.arg && !(r.panels || []).length;

/** One step back: the top panel, else home (Week, this week), else nothing. Back never leaves the app. */
function appBack() {
  const cur = current();
  if (cur.panels.length) return closeTo(cur.panels.length - 1);
  if (!isHome(cur)) {
    go({ tab: "week", arg: "", panels: [] });
    const h = $(S.tab === "week" && cur.tab === "week" ? ".weeknav .range" : "#page-title");
    if (h) h.focus({ preventScroll: true });
  }
}

/** Keep the first `n` panels, close the rest. */
function closeTo(n) {
  if (n >= S.panels.length) return;
  go({ ...current(), panels: S.panels.slice(0, Math.max(0, n)) });
}

function setWeek(n) {
  go({ tab: "week", arg: n ? String(n) : "", panels: S.panels });
  announce(L.week(S.E, L.addDays(S.E, S.E.todayIso, n * 7)).title === "This week" ? "This week" : "Week of " + L.weekRange(S.E, L.startOfWeek(S.E, L.addDays(S.E, S.E.todayIso, n * 7))));
}

function open(route) {
  if (!S.E && route !== "data") return;
  const i = S.panels.indexOf(route);
  if (i >= 0) {                                                    // already open further back: return to it, no copy
    closeTo(i + 1);
    return;
  }
  if (!S.panels.length) S.opener = document.activeElement;
  if (route.startsWith("meet:")) S.part = "day";
  if (route.startsWith("unwell")) S.reason = null;
  if (S.panels.length) {                                         // remember how the card looked, to show it underneath
    const was = S.panels[S.panels.length - 1];
    S.pscroll[was] = ($(".body", sheet()) || {}).scrollTop || 0;
    S.pheight[was] = sheet().offsetHeight;
  }
  const full = S.panels.length >= 4;                               // at most four deep: drop the oldest
  go({ ...current(), panels: full ? [...S.panels.slice(1), route] : [...S.panels, route] });
}
const back = () => closeTo(S.panels.length - 1);
const closeAll = () => closeTo(0);

// ---------- gestures ----------

/**
 * Swipe sideways between the tabs, in tab-bar order: right to left for the next (Week → Meets → Times), left to right
 * for the one before. Weeks change with the arrows or the week list, so a sideways swipe always means the same thing.
 * The screen edges are left to the phone (iOS's own Back swipe starts there), and so are the rows that scroll sideways.
 */
function bindTabSwipe() {
  const el = $("#view");
  let g = null;
  el.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    g = null;
    if (e.touches.length !== 1 || !S.E || S.panels.length) return;
    if (t.clientX < 28 || t.clientX > innerWidth - 28) return;
    if (e.target.closest("[data-scroll-x], .table-wrap, .chips, .grid-wrap, input, textarea")) return;
    g = { x0: t.clientX, y0: t.clientY, t0: performance.now() };
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (!g) return;
    const t = e.changedTouches[0], dx = t.clientX - g.x0, dy = t.clientY - g.y0, ms = performance.now() - g.t0;
    g = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy) || ms > 700) return;
    const i = TABS.indexOf(S.tab) + (dx < 0 ? 1 : -1);
    if (i < 0 || i >= TABS.length) return;
    tap();
    goTab(TABS[i], dx < 0 ? "from-right" : "from-left");
  }, { passive: true });
  el.addEventListener("touchcancel", () => { g = null; }, { passive: true });
}

/** Drag the panel down to close it: follows the finger, closes past a quarter of its height or on a quick flick. */
function bindSheetDrag(d) {
  let g = null;
  d.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    const onBar = !!e.target.closest(".bar");
    const body = $(".body", d);
    if (!onBar && (!body || body.scrollTop > 0 || e.target.closest("input, textarea, .table-wrap, .chips"))) return;
    g = { y0: e.touches[0].clientY, x0: e.touches[0].clientX, dy: 0, on: false, samples: [] };
  }, { passive: true });
  d.addEventListener("touchmove", (e) => {
    if (!g) return;
    const y = e.touches[0].clientY, dy = y - g.y0, dx = e.touches[0].clientX - g.x0;
    if (!g.on) {
      if (dy > 10 && dy > Math.abs(dx)) { g.on = true; d.classList.add("dragging"); }
      else if (dy < -4 || Math.abs(dx) > 10) { g = null; return; }
      else return;
    }
    e.preventDefault();
    g.dy = dy;
    g.samples.push([performance.now(), dy]);
    if (g.samples.length > 5) g.samples.shift();
    d.style.transform = `translateY(${Math.max(0, dy)}px)`;
  }, { passive: false });
  const end = () => {
    if (!g) return;
    const { on, dy, samples } = g;
    g = null;
    if (!on) return;
    d.classList.remove("dragging");
    const [t0, y0] = samples[0] || [0, 0], [t1, y1] = samples[samples.length - 1] || [1, 0];
    const v = (y1 - y0) / Math.max(1, t1 - t0);                    // px per ms
    if (dy > d.offsetHeight * 0.25 || (v > 0.5 && dy > 30)) closeAll();
    else d.style.transform = "";
  };
  d.addEventListener("touchend", end);
  d.addEventListener("touchcancel", end);
}

// ---------- the top bar (small title once the large one scrolls away) ----------

let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const h = $("#page-title");
    const on = !!h && h.getBoundingClientRect().bottom < 0;
    $(".topbar").classList.toggle("on", on);
  });
}

// ---------- messages ----------

let toastTimer = null;
function toast(text, { bad = false, action = null } = {}) {
  const t = $("#toast");
  // An open panel is a modal dialog in the top layer: anything outside it is hidden and can't be tapped.
  const host = sheet().open ? sheet() : document.body;
  if (t.parentNode !== host) host.appendChild(t);
  t.className = "toast" + (bad ? " bad" : "") + (action ? "" : " only");
  t.innerHTML = String(html`<span>${text}</span>${action ? html`<button data-act="toast">${action.label}</button>` : ""}`);
  t._run = action && action.run;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add("in"));
  announce(text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 6000 : 3500);
}
function hideToast() {
  const t = $("#toast");
  t.classList.remove("in");
  setTimeout(() => { if (!t.classList.contains("in")) t.hidden = true; }, 250);
}

// ---------- data ----------

function setData(raw, { quiet = true } = {}) {
  try {
    S.E = createEngine(tolerant(raw), FIXED_TODAY);
    S.raw = raw;
    S.error = null;
    S.day = S.E.todayIso;
    S.titles = {};
    return true;
  } catch (e) {
    console.error(e);
    if (!quiet) throw new Error("The data couldn’t be read: " + e.message);
    S.error = "The data on this phone couldn’t be read: " + e.message;
    S.E = null;
    return false;
  }
}

function redraw() {
  render();
  if (S.panels.length) renderSheet();
}

async function refresh({ quiet = true } = {}) {
  if (!S.source || S.source.kind !== "github") { if (!quiet) toast("Pick the file again to update it"); return; }
  S.lastCheck = Date.now();
  if (!quiet) { S.busy = true; redraw(); }
  try {
    const r = await Data.refresh();
    if (r.skipped) return;
    S.lastError = null;
    S.meta = Data.meta();
    if (r.changed) {
      if (!setData(r.raw)) {                                       // the new file can't be shown: keep the last good one
        const prevRaw = await Data.restorePrevious(r.etag);
        if (prevRaw) setData(prevRaw);
        S.meta = Data.meta();
        toast("The new data couldn’t be read, so the previous copy is still showing", { bad: true });
      } else toast("Updated");
    } else if (!quiet) toast("Already up to date");
  } catch (e) {
    S.lastError = navigator.onLine ? "couldn’t check" : null;
    if (!quiet) toast(e.message, { bad: true });
  } finally {
    S.busy = false;
    redraw();
  }
}

// ---------- calendar ----------

async function saveCalendar(events, filename) {
  if (!events.length) { toast("Nothing coming up to add"); return; }
  const text = Cal.calendarFile(events);
  const file = typeof File === "function" ? new File([text], filename, { type: "text/calendar" }) : null;
  const canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
  if (S.isIOS) {
    // iOS offers to add a calendar file's events only in Safari itself. A Home Screen app that opens one is stuck on a
    // blank page with no way back, so it hands the events to calendar.html in Safari (x-safari-https: opens Safari).
    const page = new URL("./calendar.html", location.href);
    page.search = ""; page.hash = Cal.packEvents(events);
    const a = document.createElement("a");
    a.href = S.standalone ? page.href.replace(/^https:/, "x-safari-https:") : page.href;
    document.body.appendChild(a); a.click(); a.remove();
    // That address isn't documented by Apple, so there's always another way.
    if (S.standalone && canShare) toast("Opening Safari. Nothing happening?", { action: { label: "Share file", run: () => navigator.share({ files: [file] }).catch(() => {}) } });
    return;
  }
  if (canShare) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/calendar" }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  toast("Calendar file saved: open it to add the events");
}

// ---------- actions ----------

async function act(name, arg, el) {
  const E = S.E;
  switch (name) {
    case "week":
      if (arg === "home") S.focusAfter = ".weeknav .range";            // the Today button goes away: keep focus nearby
      setWeek(arg === "home" ? 0 : S.week + +arg);
      break;
    case "jump": S.afterClose = () => setWeek(+arg); closeAll(); break;
    case "past": S.pastOpen = !S.pastOpen; render(); break;
    case "past-days": S.pastDays = !S.pastDays; render(); break;
    case "meet-bring": open("meet:" + arg); S.part = "bring"; renderSheet(); break;
    case "course": S.course = arg; S.event = null; Data.setPrefs({ course: arg }); render(); announce(arg === "LC" ? "50 metre pool times" : "25 metre pool times"); break;
    case "event": {
      S.event = arg; render();
      const card = $(".ev");
      if (card) {
        // Leave the page where the thumb is. Only if the card is out of sight below, scroll just enough to show its top.
        const r = card.getBoundingClientRect(), tabbar = $(".tabbar"), floor = (tabbar ? tabbar.getBoundingClientRect().top : innerHeight) - 16;
        if (r.top > floor - 120) scrollBy({ top: Math.min(r.top - (floor - 220), r.top - 80), behavior: reduced() ? "auto" : "smooth" });
      }
      announce(arg + " selected");
      break;
    }
    case "part": S.part = arg; renderSheet(); break;
    case "reason": S.reason = S.reason === arg ? null : arg; renderSheet(); announce(S.reason ? "Message says: " + (L.ABSENCE_REASONS.find((r) => r.id === arg) || {}).label : "Reason cleared"); break;
    case "close": closeAll(); break;
    case "back": back(); break;
    case "try": { S.q = arg; const q = $("#q"); if (q) q.value = arg; updateSearch(); break; }
    case "unofficial": S.unofficial = !S.unofficial; Data.setPrefs({ unofficial: S.unofficial }); render(); break;
    case "tick": {
      const ticked = Data.toggleTick(arg).has(arg);
      tap();
      redraw();
      if (ticked) toast("Done", { action: { label: "Undo", run: () => { Data.toggleTick(arg); redraw(); } } });
      break;
    }
    case "toast": { const t = $("#toast"); if (t._run) t._run(); hideToast(); break; }
    case "share": {
      const m = E.D.meets.find((x) => x.id === arg);
      const text = E.shareText(m);
      try {
        if (navigator.share) await navigator.share({ title: m.short || m.name, text });
        else { await navigator.clipboard.writeText(text); toast("Copied the meet details"); }
      } catch (e) { if (e && e.name !== "AbortError") toast("Couldn’t share", { bad: true }); }
      break;
    }
    case "cal-one": {
      const evs = Cal.eventsFor(E, arg);
      await saveCalendar(evs, ((evs[0] && evs[0].title.replace(/[^\w]+/g, "-").replace(/^-+|-+$/g, "")) || "swim-squad") + ".ics");
      break;
    }
    case "cal-all": await saveCalendar(Cal.upcomingEvents(E, 12), "swim-squad.ics"); break;
    case "refresh": await refresh({ quiet: false }); break;
    case "demo":
      try { const raw = await Data.loadDemo(); setData(raw, { quiet: false }); S.source = Data.source(); S.meta = Data.meta(); afterConnect("Showing the sample data"); }
      catch (e) { toast(e.message, { bad: true }); }
      break;
    case "forget":
      if (confirm("Forget the swim data on this phone? You can connect it again at any time.")) {
        await Data.forget();
        S.E = null; S.raw = null; S.source = null; S.meta = {};
        S.afterClose = () => render();
        if (S.panels.length) closeAll(); else render();
      }
      break;
    case "diagnostics": {
      const src = S.source || {};
      const info = { version: S.built, source: src.kind || null, repo: src.repo || null, path: src.path || null,
        lastUpdated: S.raw && S.raw.meta ? S.raw.meta.last_updated : null, checked: S.meta.checked ? new Date(S.meta.checked).toISOString() : null,
        warnings: S.meta.warnings || [], online: navigator.onLine, standalone: S.standalone, userAgent: navigator.userAgent };
      try { await navigator.clipboard.writeText(JSON.stringify(info, null, 1)); toast("Copied"); }
      catch { toast("Couldn’t copy", { bad: true }); }
      break;
    }
  }
}

function afterConnect(message) {
  S.setupError = null;
  S.busy = false;
  if (S.panels.length) { S.afterClose = () => { render(); toast(message); }; closeAll(); }
  else { const route = { tab: S.tab || "week", arg: "", panels: [] }; S.tab = null; go(route); toast(message); }
}

function updateSearch() {
  const res = $("#results");
  if (res) res.innerHTML = String(searchResults(S, S.E));
}

// ---------- events ----------

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab], [data-go], [data-act]");
  if (!t || t.disabled || t.tagName === "INPUT") return;
  if (t.dataset.tab) { e.preventDefault(); goTab(t.dataset.tab); return; }
  if (t.dataset.go) { e.preventDefault(); open(t.dataset.go); return; }
  act(t.dataset.act, t.dataset.arg, t);
});

document.addEventListener("input", (e) => {
  if (e.target.id === "q") { S.q = e.target.value; updateSearch(); }
});

document.addEventListener("change", async (e) => {
  if (e.target.dataset.act !== "file" || !e.target.files[0]) return;
  try {
    const raw = await Data.importFile(e.target.files[0]);
    setData(raw, { quiet: false });
    S.source = Data.source(); S.meta = Data.meta();
    afterConnect("Data loaded");
  } catch (err) {
    const box = $("#file-err");
    if (box) { box.textContent = err.message; box.scrollIntoView({ block: "center" }); }
  }
});

document.addEventListener("submit", async (e) => {
  if (e.target.dataset.form !== "github") return;
  e.preventDefault();
  const f = new FormData(e.target);
  const setup = Data.parseSetup(f.get("token"));
  const gh = { repo: (setup && setup.repo) || f.get("repo") || S.defaultRepo, path: (setup && setup.path) || f.get("path"), token: (setup && setup.token) || Data.cleanToken(f.get("token")),
    expires: f.get("expires") ? Date.parse(f.get("expires") + "T00:00:00") : null };
  // Update the button and the message in place: redrawing would wipe what was typed.
  const go = $("#gh-go", e.target), box = $("#gh-err", e.target);
  const busy = (on) => { go.disabled = on; go.lastElementChild.textContent = on ? "Connecting…" : "Connect"; };
  busy(true); box.textContent = "";
  try {
    const raw = await Data.connectGitHub(gh);
    setData(raw, { quiet: false });
    S.source = Data.source(); S.meta = Data.meta();
    afterConnect("Connected");
  } catch (err) {
    busy(false);
    box.textContent = err.message;
    box.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
  }
});

addEventListener("scroll", onScroll, { passive: true });
addEventListener("online", () => { refreshFresh(); refresh(); });
addEventListener("offline", () => { refreshFresh(); render(); });

// On race day the card says what's next by the clock: keep it current while the app is open on Week.
setInterval(() => {
  if (document.visibilityState !== "visible" || !S.E || S.tab !== "week" || S.week || S.panels.length) return;
  if (L.raceSoon(S.E, S.nowMin)) render();
}, 60000);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { if (S.reloadPending) location.reload(); return; }
  if (S.reg) S.reg.update().catch(() => {});
  if (!S.raw) return;
  if (!FIXED_TODAY && S.E && createEngine(tolerant(S.raw)).todayIso !== S.day) { setData(S.raw); redraw(); }   // a new day
  else if (S.E) redraw();                                            // the race-day card follows the clock
  if (Date.now() - S.lastCheck > 60000) refresh();
});

{
  const d = sheet();
  d.addEventListener("cancel", (e) => { e.preventDefault(); closeAll(); });            // Escape
  d.addEventListener("click", (e) => {                                                // tap on the dimmed backdrop
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (!(e.clientY < r.top || e.clientX < r.left || e.clientX > r.right)) return;
    const u = $("#under"), ur = u && u.getBoundingClientRect();
    if (ur && e.clientY >= ur.top && e.clientX >= ur.left && e.clientX <= ur.right) back();   // the card underneath
    else closeAll();
  });
  bindSheetDrag(d);
  bindTabSwipe();
  const bar = document.createElement("div");
  bar.className = "topbar";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = "<span></span>";
  document.body.appendChild(bar);
}

// ---------- start ----------

async function start() {
  try {
    // Don't let a slow network at the pool hold up the app: give it two seconds, then carry on from what's stored.
    const v = await Promise.race([fetch("./version.json", { cache: "no-store" }).then((r) => r.json()), new Promise((_, no) => setTimeout(no, 2000))]);
    S.built = v.built + " · " + v.version; S.demoAvailable = !!v.demo;
  } catch { /* offline or slow: fine */ }

  // A setup link (…#connect=CODE) connects straight away, then the code is wiped from the address.
  if (location.hash.includes("connect=")) {
    const setup = Data.parseSetup(location.hash);
    history.replaceState(null, "", location.pathname + location.search);
    const had = Data.source();
    const ok = setup && setup.repo && (!had || confirm(`Replace this phone's data with ${setup.repo}?`));
    if (ok) { try { await Data.connectGitHub(setup); } catch (e) { S.setupError = e.message; } }
  }
  const c = await Data.cached();
  S.meta = c.meta || {}; S.source = c.source;
  if (c.raw && !setData(c.raw)) {
    const prev = await Data.restorePrevious();
    if (prev && setData(prev)) { S.meta = Data.meta(); S.source = Data.source(); }
  }
  if (!S.E && S.demoAvailable && params.has("demo")) {
    try { setData(await Data.loadDemo()); S.source = Data.source(); S.meta = Data.meta(); } catch { /* shown on the setup screen */ }
  }
  const route = location.hash.startsWith("#/") ? Router.parse() : { tab: ["week", "meets", "times"].includes(params.get("tab")) ? params.get("tab") : prefs.tab, arg: "", panels: [] };
  if (params.get("open")) route.panels = [params.get("open")];
  Router.start(route, appBack);
  apply(route);
  if (S.raw) refresh();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    try { S.reg = await navigator.serviceWorker.register("./sw.js"); } catch { /* not essential */ }
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!had) { had = true; return; }                                         // the first install: nothing to reload
      if (Date.now() - S.startedAt < 4000 && !S.panels.length) location.reload();   // just opened: show the new version now
      else S.reloadPending = true;                                              // otherwise when the app is next put away
    });
  }
}
start();
