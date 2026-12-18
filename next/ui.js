// Small UI helpers: safe HTML templates, icons, and the bottom sheet (a native <dialog>).

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** Marks a string as already-safe HTML (only for strings built by `html`). */
export class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);

/**
 * A template tag that escapes every interpolated value unless it's Raw (or an array of Raw/strings, joined).
 * All data on screen goes through this, so nothing from the data file can become markup.
 */
export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => {
    // true/false inside an attribute (aria-pressed="${x}") prints as "true"/"false"; elsewhere false prints nothing.
    out += (typeof v === "boolean" && strings[i].endsWith('="') ? String(v) : render(v)) + strings[i + 1];
  });
  return new Raw(out);
}
function render(v) {
  if (v == null || v === false) return "";
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(render).join("");
  return esc(v);
}

/** A link from the data, only if it's a web address (never javascript:, data: and the like). */
export const safeUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; } };

/** An icon from the sprite in index.html. Decorative unless given a label. */
export const icon = (name, label, cls = "") =>
  raw(`<svg class="i i-${name}${cls ? " " + cls : ""}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'} focusable="false"><use href="#i-${name}"/></svg>`);

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The bottom sheet. One <dialog> shown with showModal(): the page behind becomes inert, focus moves inside and is
 * trapped, Escape closes it, and VoiceOver reads it as a dialog. Callers fill it and decide what closing means.
 */
export function sheet() {
  let d = $("#sheet");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "sheet";
    d.className = "sheet";
    d.setAttribute("aria-labelledby", "sheet-title");
    document.body.appendChild(d);
  }
  return d;
}

let closing = null;                          // the close animation in progress, so a new open can cancel it

/** Opens the sheet (animating up) unless it's already open. Cancels a close that's still animating. */
export function showSheet() {
  const d = sheet();
  if (closing) { closing.cancel(); closing = null; }
  if (d.open) return d;
  d.classList.remove("closing");
  d.showModal();
  if (!reduced()) { d.classList.add("opening"); requestAnimationFrame(() => requestAnimationFrame(() => d.classList.remove("opening"))); }
  return d;
}

/**
 * Animates the sheet down and closes it. Resolves when it's gone; never resolves if showSheet() reopens it first
 * (Back then Forward quickly, or a tap inside the sheet as it slides away).
 */
export function hideSheet() {
  const d = sheet();
  if (!d.open) return Promise.resolve();
  if (closing) return closing.promise;
  if (reduced()) { d.close(); return Promise.resolve(); }
  d.style.transform = "";                    // a drag may have left it part-way down: animate from there
  d.classList.add("closing");
  let ok;
  const promise = new Promise((r) => (ok = r));
  const stop = () => { d.removeEventListener("transitionend", onEnd); clearTimeout(t); d.classList.remove("closing"); };
  const done = () => { stop(); closing = null; d.style.transform = ""; d.close(); ok(); };
  const onEnd = (e) => { if (e.target === d) done(); };      // not a child's transition bubbling up
  const t = setTimeout(done, 420);
  d.addEventListener("transitionend", onEnd);
  closing = { promise, cancel: stop };
  return promise;
}

/** Polite announcements for VoiceOver ("Updated", "Ticked off") that don't move focus. */
export function announce(text) {
  const d = $("#sheet");
  const r = (d && d.open && $("#sheet-announce", d)) || $("#announce");   // outside an open dialog, VoiceOver ignores it
  if (!r) return;
  r.textContent = "";
  setTimeout(() => { r.textContent = text; }, 50);
}

/** Light haptic where the browser offers it (Android); iOS Safari has none, so this is a no-op there. */
export function tap() { try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* ignore */ } }
