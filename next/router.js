// Where the app is, kept in the address (#/meets!meet%3Apeter-bull-2026) so the Back button and the iOS edge swipe
// close panels one at a time, and a reload or a link lands in the same place.
//
//   #/<tab>[/<arg>][!<panel>]*     tab: week | meets | times;  arg: week offset or "SC/50 Back";  panels: routes like meet:<id>
//
// Opening a panel adds an entry. Tab and week changes replace the current one, except the first move away from home
// (Week, this week): that adds one, so Back comes home before it leaves the app, as in a native app.

const TABS = ["week", "meets", "times"];

const decode = (x) => { try { return decodeURIComponent(x); } catch { return null; } };

/** A damaged address (a link cut short: "%2") opens Week rather than failing. */
export function parse(hash = location.hash) {
  const h = hash.replace(/^#\/?/, "");
  if (h.split(/[!/]/).some((x) => decode(x) === null)) return { tab: "week", arg: "", panels: [] };
  const [main, ...panels] = h.split("!");
  const [tab, ...args] = (main || "").split("/").map(decodeURIComponent);
  return { tab: TABS.includes(tab) ? tab : "week", arg: args.join("/") || "", panels: panels.filter(Boolean).map(decodeURIComponent) };
}

export function format({ tab, arg = "", panels = [] }) {
  const a = arg ? "/" + String(arg).split("/").map(encodeURIComponent).join("/") : "";
  return "#/" + tab + a + panels.map((p) => "!" + encodeURIComponent(p)).join("");
}

let listener = null, popping = false, popTimer = 0;
/** Calls `fn(route)` whenever the route changes through Back/Forward. */
export function listen(fn) {
  listener = fn;
  addEventListener("popstate", () => { popping = false; clearTimeout(popTimer); fn(parse()); });
}

const depth = () => (history.state && history.state.depth) || 0;

/** Replace the current entry (tab switch, week change): no new history. */
export function replace(route) {
  const state = { ...(history.state || {}), depth: depth() };
  if (route.tab === "week" && !route.arg && !(route.panels || []).length) delete state.fromHome;   // home itself is never "away"
  history.replaceState(state, "", format(route));
}

/** Go Back to home over the entry that left it. A second call before it lands is ignored (a quick double tap). */
export function home() {
  if (popping) return;
  popping = true;
  clearTimeout(popTimer);
  popTimer = setTimeout(() => { popping = false; }, 1000);
  history.back();
}
/** A Back we started hasn't landed yet. */
export const busy = () => popping;

/** True when the current entry was added by leaving home (Week, this week): Back returns there. */
export const fromHome = () => !!(history.state && history.state.fromHome);

/** Open a panel on top of the current route (adds a history entry, so Back closes it). */
export function push(route, extra = {}) {
  history.pushState({ depth: depth() + 1, ...extra }, "", format(route));
}

/**
 * Close `n` panels. Uses Back when those panels were opened in this session (so the history stays tidy);
 * otherwise (arrived by a link) replaces the entry.
 */
export function pop(current, n = current.panels.length) {
  n = Math.min(n, current.panels.length);
  if (!n) return;
  if (popping) return;                     // a second tap on Close before the first Back has landed would leave the app
  if (depth() >= n) {
    popping = true;
    popTimer = setTimeout(() => { popping = false; }, 1000);
    history.go(-n);
    return;
  }
  const next = { ...current, panels: current.panels.slice(0, current.panels.length - n) };
  history.replaceState({ depth: 0 }, "", format(next));
  if (listener) listener(next);
}
