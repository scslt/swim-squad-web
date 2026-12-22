// Where the app is, kept in the address (#/meets!meet%3Apeter-bull-2026) so the Back button and the iOS edge swipe
// close panels one at a time, and a reload or a link lands in the same place.
//
//   #/<tab>[/<arg>][!<panel>]*     tab: week | meets | times;  arg: week offset or "SC/50 Back";  panels: routes like meet:<id>
//
// The app keeps its own back stack, as a native app does, and the browser's history only ever holds two entries:
// a base and the page you're on. Back (the iOS edge swipe, Android's Back, the browser button) lands on the base; the
// app puts the top entry straight back and takes one step of its own back: close the top panel, else go home
// (Week, this week), else nothing. So Back never leaves the app or walks through every screen you passed, and as the
// top entry is always the newest there is never a page to go Forward to.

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

let current = null;

/**
 * Starts routing on `route`. `back()` is called for every Back the browser reports; it should move the app and
 * call show() with where it lands.
 */
export function start(route, back) {
  current = route;
  if (history.state && history.state.swim === "top") history.replaceState({ swim: "top" }, "", format(route));   // a reload
  else {
    history.replaceState({ swim: "base" }, "", format({ tab: "week", arg: "", panels: [] }));
    history.pushState({ swim: "top" }, "", format(route));
  }
  addEventListener("popstate", (e) => {
    if (e.state && e.state.swim === "top") return;                 // already on top (a Forward that raced us)
    history.pushState({ swim: "top" }, "", format(current));       // back on top; this also drops any Forward entry
    back();
  });
}

/** Records where the app now is (tab, week, panels) in the address, without adding history. */
export function show(route) {
  current = route;
  history.replaceState({ swim: "top" }, "", format(route));
}
