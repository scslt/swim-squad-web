// Where the swim data comes from, and what this device remembers about it.
// Nothing leaves the device except the request to GitHub (when connected), straight from the phone with its own token.
//
// Sources:
//   file    the parent picks swim-data.json (e.g. iCloud Drive › Swim); kept on the device until they pick again.
//   github  a private repository holding swim-data.json, read with a read-only token; refreshes by itself.
//   demo    the made-up sample data (only in builds made with --demo).
import * as Store from "./store.js";
import { checkData } from "./core/contract.js";
import { fetchData, fetchFileDate, cleanRepo, cleanToken } from "./core/github.js";

export { parseSetup, makeSetup, cleanToken, tokenShape, expiryWarning } from "./core/github.js";

// Shared with version 1 (it reads them too): source, ticks, prefs. Our own: meta (version 1's etag goes with its own data).
let gen = 0;                 // bumped by anything that replaces the data, so a refresh already on its way can tell
const K = { meta: "swim.v2.meta", source: "swim.source", ticks: "swim.ticks", prefs: "swim.prefs" };

/** The data on this device: { raw, meta, source } (raw is null if nothing is connected yet). */
export async function cached() {
  await Store.migrate();
  return { raw: await Store.getBig("data"), meta: Store.get(K.meta, {}), source: Store.get(K.source) };
}
export const source = () => Store.get(K.source);
export const meta = () => Store.get(K.meta, {});

async function save(raw, meta) {
  const before = await Store.getBig("data");
  if (before) await Store.setBig("data-prev", { raw: before, meta: Store.get(K.meta, {}), source: Store.get(K.source) });
  const ok = await Store.setBig("data", raw);
  Store.set(K.meta, meta);
  Store.persist();
  return ok;
}

/**
 * Puts back the copy from before the last update (used if the new one can't be shown). Returns its raw data, or null.
 * `bad` is the etag of the copy that couldn't be shown, so the next check doesn't download it (and complain) again.
 */
export async function restorePrevious(bad = null) {
  const p = await Store.getBig("data-prev");
  if (!p || !p.raw) return null;
  gen++;
  await Store.setBig("data", p.raw);
  Store.set(K.meta, { ...(p.meta || {}), restored: Date.now(), badEtag: bad });
  if (p.source) Store.set(K.source, p.source);
  await Store.setBig("data-prev", null);
  return p.raw;
}

export async function forget() {
  gen++;
  await Store.setBig("data-prev", null);
  await Store.setBig("data", null);
  Store.set(K.meta, null);
  Store.set(K.source, null);
  Store.set("swim.data", null);          // version 1's copies too: Forget means nothing is left on this device
  Store.set("swim.meta", null);
}

// ---------- file ----------

export async function importFile(file) {
  gen++;
  let raw;
  try { raw = JSON.parse(await file.text()); }
  catch { throw new Error("That file couldn't be read. If it's in iCloud Drive, open it once in Files so it downloads, then try again."); }
  const { warnings } = checkData(raw);
  Store.set(K.source, { kind: "file", name: file.name });
  await save(raw, { checked: Date.now(), fileDate: file.lastModified || null, warnings });
  return raw;
}

// ---------- demo ----------

export async function loadDemo() {
  gen++;
  const res = await fetch("./sample.json", { cache: "no-store" });
  if (!res.ok) throw new Error("No sample data in this build.");
  const raw = await res.json();
  const { warnings } = checkData(raw);
  Store.set(K.source, { kind: "demo" });
  await save(raw, { checked: Date.now(), fileDate: null, warnings });
  return raw;
}

// ---------- GitHub ----------

export async function connectGitHub(gh) {
  gen++;
  const clean = { repo: cleanRepo(gh.repo), path: String(gh.path || "swim-data.json").trim() || "swim-data.json", token: cleanToken(gh.token) };
  if (!clean.token) throw new Error("Paste the token (it starts github_pat_).");
  const r = await fetchData(clean, null);
  const { warnings } = checkData(r.raw);
  // GitHub's own expiry date when the browser can read it; otherwise the date the parent typed in.
  Store.set(K.source, { kind: "github", ...clean, expires: r.expires || (Number.isFinite(gh.expires) ? gh.expires : null) });
  await save(r.raw, { checked: Date.now(), etag: r.etag, fileDate: await fetchFileDate(clean), warnings });
  return r.raw;
}

/**
 * Fetch the latest data if the source can refresh by itself.
 * Returns { raw, changed: true } | { unchanged: true } | { skipped: true }; throws a friendly error.
 */
export async function refresh() {
  const src = Store.get(K.source);
  if (!src || src.kind !== "github") return { skipped: true };
  const m = Store.get(K.meta, {}), g = gen;
  const r = await fetchData(src, m.etag);
  // Connect, Forget or a file import happened while this was on its way: its answer is about the old source.
  if (g !== gen) return { skipped: true };
  if (r.expires && r.expires !== src.expires) Store.set(K.source, { ...src, expires: r.expires });
  if (r.unchanged || (r.etag && r.etag === m.badEtag)) { Store.set(K.meta, { ...m, checked: Date.now() }); return { unchanged: true }; }
  const { warnings } = checkData(r.raw);
  const fileDate = (await fetchFileDate(src)) || m.fileDate || null;
  if (g !== gen) return { skipped: true };
  await save(r.raw, { checked: Date.now(), etag: r.etag, fileDate, warnings });
  return { raw: r.raw, changed: true, etag: r.etag };
}

// ---------- ticks and preferences (this device only) ----------

export const ticks = () => new Set(Store.get(K.ticks, []));
export function toggleTick(key) {
  const s = ticks();
  if (s.has(key)) s.delete(key); else s.add(key);
  Store.set(K.ticks, [...s]);
  return s;
}
export const prefs = () => ({ tab: "week", course: "SC", unofficial: false, ...Store.get(K.prefs, {}) });
export const setPrefs = (p) => Store.set(K.prefs, { ...prefs(), ...p });
