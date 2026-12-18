// What this device remembers. The swim data (large) lives in IndexedDB; small settings in localStorage.
// Every read and write tolerates failure (private browsing, full storage): the app keeps working from memory.
// For a native app this whole file is replaced (files/Keychain/UserDefaults); nothing else depends on how it stores.

const DB = "swim-squad", STORE = "kv";
let dbp = null;

function idb() {
  if (dbp) return dbp;
  dbp = new Promise((ok, fail) => {
    if (typeof indexedDB === "undefined") { fail(new Error("no IndexedDB")); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { req.result.onclose = () => { dbp = null; }; ok(req.result); };   // iOS can close it in the background
    req.onerror = () => fail(req.error);
  }).catch((e) => { dbp = null; throw e; });
  return dbp;
}
function tx(mode, fn) {
  return idb().then((db) => new Promise((ok, fail) => {
    const t = db.transaction(STORE, mode), r = fn(t.objectStore(STORE));
    t.oncomplete = () => ok(r && r.result);
    t.onerror = () => fail(t.error);
    t.onabort = () => fail(t.error || new Error("aborted"));
  }));
}

const memory = new Map();
function lsGet(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return memory.has(key) ? memory.get(key) : fallback; }
}
function lsSet(key, value) {
  memory.set(key, value);
  try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

/** A large value (the swim data): IndexedDB, else localStorage, else memory. */
export async function getBig(key) {
  // A localStorage copy only exists when the last IndexedDB write failed, so it's the newer one: prefer it.
  const ls = lsGet("swim.big." + key);
  if (ls != null) return ls;
  try { const v = await tx("readonly", (s) => s.get(key)); if (v !== undefined) return v; } catch { dbp = null; }
  return null;
}
export async function setBig(key, value) {
  memory.set("swim.big." + key, value);
  try { await tx("readwrite", (s) => (value == null ? s.delete(key) : s.put(value, key))); lsSet("swim.big." + key, null); return true; }
  catch { dbp = null; return lsSet("swim.big." + key, value); }
}

export const get = lsGet;
export const set = lsSet;

/** Asks the browser not to clear our data under storage pressure (Safari grants it to Home Screen apps). */
export async function persist() {
  try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist(); } catch { /* not supported */ }
  return false;
}

/**
 * Version 1 kept everything in localStorage under swim.*. Copy its data to IndexedDB once, and its "when/etag" record
 * to a key of our own. Version 1's copies are left alone: it may still run on the same site (the rollback copy), and
 * it must keep a matching data + etag pair, or it would be told "unchanged" while holding older data.
 */
export async function migrate() {
  if (lsGet("swim.migrated") === 3) return;
  const old = lsGet("swim.data");
  if (old && !(await getBig("data"))) {
    await setBig("data", old);
    if (lsGet("swim.v2.meta") == null) lsSet("swim.v2.meta", lsGet("swim.meta"));
  }
  lsSet("swim.migrated", 3);
}
