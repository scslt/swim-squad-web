// Where the swim data comes from, and what this device remembers. Nothing here leaves the device except
// the request to GitHub (when connected), which goes straight from the phone to GitHub with the phone's own token.
//
// Sources:
//   file    the parent picks swim-data.json (e.g. iCloud Drive › Swim) once; it's kept on the device until they pick again.
//   github  a private repository holding swim-data.json, read with a read-only token. Refreshes by itself.
//   demo    the sample data (only in builds made with --demo).

const K = { data: "swim.data", meta: "swim.meta", source: "swim.source", ticks: "swim.ticks", prefs: "swim.prefs" };

function read(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function write(key, value) {
  try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

/** Throws a friendly error if this isn't swim data. */
export function validate(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.meets) || !raw.swimmer || !raw.training) {
    throw new Error("That file isn't swim data (it should be swim-data.json from the dashboard).");
  }
  return raw;
}

export function cached() {
  return { raw: read(K.data), meta: read(K.meta, {}), source: read(K.source) };
}

function save(raw, meta) {
  if (!write(K.data, raw)) throw new Error("This device is out of space for the swim data.");
  write(K.meta, meta);
}

export function forget() { write(K.data, null); write(K.meta, null); write(K.source, null); }

// ---------- file ----------

export async function importFile(file) {
  let raw;
  try { raw = JSON.parse(await file.text()); } catch { throw new Error("That file couldn't be read as swim data."); }
  validate(raw);
  write(K.source, { kind: "file", name: file.name });
  save(raw, { checked: Date.now(), fileDate: file.lastModified || null });
  return raw;
}

// ---------- demo ----------

export async function loadDemo() {
  const res = await fetch("./sample.json", { cache: "no-store" });
  if (!res.ok) throw new Error("No sample data in this build.");
  const raw = validate(await res.json());
  write(K.source, { kind: "demo" });
  save(raw, { checked: Date.now(), fileDate: null });
  return raw;
}

// ---------- GitHub ----------

/** GitHub tokens are letters, digits and underscores only: drop anything else a paste brings along (spaces, line breaks, invisible characters). */
export const cleanToken = (t) => String(t || "").normalize("NFKC")
  .replace(/[\p{Pc}\p{Pd}]/gu, "_")            // look-alike underscores (and dashes) from a paste become real underscores
  .replace(/[^A-Za-z0-9_]/g, "");

/** "github_pat_11AB…wXyZ, 93 characters": enough to compare with GitHub's page without showing the whole token. */
export const tokenShape = (t) => `${t.slice(0, 15)}…${t.slice(-4)}, ${t.length} characters`;

/** A setup code (or link) carries the repository, file and token: base64url(JSON). */
export function parseSetup(text) {
  const t = String(text || "").trim();
  const bare = cleanToken(t);
  if (/^(github_pat_|ghp_)\w+$/.test(bare) && bare.length >= 30) return { token: bare };
  const m = t.match(/connect=([A-Za-z0-9_\-+/=]+)/) || t.match(/^([A-Za-z0-9_\-+/=]{40,})$/);
  if (m) {
    try {
      const json = JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (json.token && json.repo) return { repo: json.repo, path: json.path || "swim-data.json", token: json.token };
    } catch { /* not a setup code */ }
  }
  return null;
}
export function makeSetup({ repo, path, token }) {
  return btoa(JSON.stringify({ repo, path, token })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function githubGet(gh, etag) {
  const url = `https://api.github.com/repos/${gh.repo}/contents/${gh.path.split("/").map(encodeURIComponent).join("/")}`;
  // Only headers GitHub accepts from a browser (Authorization, Accept, If-None-Match).
  const headers = { Authorization: "Bearer " + gh.token, Accept: "application/vnd.github.raw+json" };
  if (etag) headers["If-None-Match"] = etag;
  let res;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try { res = await fetch(url, { headers, cache: "no-store", signal: ctl.signal }); }
  catch (e) { throw new Error(e && e.name === "AbortError" ? "GitHub didn't answer within 20 seconds. Try again." : "Couldn't reach GitHub (no connection, or the browser blocked the request)."); }
  finally { clearTimeout(timer); }
  if (res.status === 304) return { unchanged: true };
  if (res.status === 401) {
    const why = await res.json().then((j) => j.message).catch(() => "");
    const expect = gh.token.startsWith("github_pat_") ? " A fine-grained token is usually 93 characters." : gh.token.startsWith("ghp_") ? " A classic token is 40 characters." : " It should start github_pat_.";
    throw new Error(`GitHub didn't accept the token${why ? ` ("${why}")` : ""}. The app sent ${tokenShape(gh.token)}.${expect} If that doesn't match the token GitHub showed you, paste it again; if it does, the token may have expired or been deleted.`);
  }
  if (res.status === 403 || res.status === 404) throw new Error(`GitHub can't find ${gh.path} in ${gh.repo} with this token.`);
  if (!res.ok) throw new Error(`GitHub said ${res.status}. Showing the last copy.`);
  let raw;
  try { raw = JSON.parse(await res.text()); } catch { throw new Error(`${gh.path} in ${gh.repo} isn't valid JSON.`); }
  return { raw: validate(raw), etag: res.headers.get("ETag") };
}

/** When the file was last changed in the repository (for "Data from …"). Best effort. */
async function githubFileDate(gh) {
  try {
    const url = `https://api.github.com/repos/${gh.repo}/commits?path=${encodeURIComponent(gh.path)}&per_page=1`;
    const res = await fetch(url, { headers: { Authorization: "Bearer " + gh.token, Accept: "application/vnd.github+json" }, cache: "no-store" });
    if (!res.ok) return null;
    const list = await res.json();
    return list[0] ? Date.parse(list[0].commit.committer.date) : null;
  } catch { return null; }
}

export async function connectGitHub(gh) {
  const clean = { repo: gh.repo.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""), path: (gh.path || "swim-data.json").trim(), token: cleanToken(gh.token) };
  if (!/^[\w.-]+\/[\w.-]+$/.test(clean.repo)) throw new Error("The repository should look like owner/name.");
  const r = await githubGet(clean, null);
  write(K.source, { kind: "github", ...clean });
  save(r.raw, { checked: Date.now(), etag: r.etag, fileDate: await githubFileDate(clean) });
  return r.raw;
}

/**
 * Fetch the latest data if the source can refresh by itself.
 * Returns { raw, changed } or { unchanged: true } or { skipped: true }; throws a friendly error.
 */
export async function refresh() {
  const src = read(K.source);
  if (!src || src.kind !== "github") return { skipped: true };
  const meta = read(K.meta, {});
  const r = await githubGet(src, meta.etag);
  if (r.unchanged) { write(K.meta, { ...meta, checked: Date.now() }); return { unchanged: true }; }
  save(r.raw, { checked: Date.now(), etag: r.etag, fileDate: (await githubFileDate(src)) || meta.fileDate || null });
  return { raw: r.raw, changed: true };
}

export function source() { return read(K.source); }

// ---------- ticks and preferences (this device only) ----------

export function ticks() { return new Set(read(K.ticks, [])); }
export function toggleTick(key) {
  const s = ticks();
  if (s.has(key)) s.delete(key); else s.add(key);
  write(K.ticks, [...s]);
  return s;
}
export function prefs() { return { tab: "week", course: "SC", unofficial: false, ...read(K.prefs, {}) }; }
export function setPrefs(p) { write(K.prefs, { ...prefs(), ...p }); }
