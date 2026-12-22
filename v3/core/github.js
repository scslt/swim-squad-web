// Reading swim-data.json from a private GitHub repository with a read-only token.
// Platform-neutral: needs only fetch (present in browsers, React Native and Node); the caller stores the result.

/** GitHub tokens are letters, digits and underscores. Look-alike underscores from a paste become real ones; anything else is dropped. */
export const cleanToken = (t) => String(t || "").normalize("NFKC")
  .replace(/[\p{Pc}\p{Pd}]/gu, "_")
  .replace(/[^A-Za-z0-9_]/g, "");

/** "github_pat_11AB…wXyZ, 93 characters": enough to compare with GitHub's page without showing the whole token. */
export const tokenShape = (t) => `${t.slice(0, 15)}…${t.slice(-4)}, ${t.length} characters`;

/** A setup code (base64url of {repo, path, token}), a link carrying one (#connect=…), or a bare token. */
export function parseSetup(text) {
  const t = String(text || "").trim();
  const bare = cleanToken(t);
  if (/^(github_pat_|ghp_)\w+$/.test(bare) && bare.length >= 30) return { token: bare };
  const m = t.match(/connect=([A-Za-z0-9_\-+/=]+)/) || t.match(/^([A-Za-z0-9_\-+/=]{40,})$/);
  if (m) {
    try {
      const json = JSON.parse(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (json.token && json.repo) return { repo: json.repo, path: json.path || "swim-data.json", token: cleanToken(json.token) };
    } catch { /* not a setup code */ }
  }
  return null;
}
export function makeSetup({ repo, path, token }) {
  return btoa(JSON.stringify({ repo, path, token })).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** "https://github.com/a/b/" → "a/b"; throws if it isn't owner/name. */
export function cleanRepo(repo) {
  const r = String(repo || "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
  if (!/^[\w.-]+\/[\w.-]+$/.test(r)) throw new Error("The repository should look like owner/name.");
  return r;
}

const TIMEOUT = 20000;
async function get(url, token, extra, fetchImpl) {
  // Only headers GitHub allows from a browser: Authorization, Accept, If-None-Match.
  const headers = { Authorization: "Bearer " + token, Accept: "application/vnd.github.raw+json", ...extra };
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), TIMEOUT);
  try { return await fetchImpl(url, { headers, cache: "no-store", credentials: "omit", signal: ctl && ctl.signal }); }
  catch (e) { throw new Error(e && e.name === "AbortError" ? "GitHub didn't answer within 20 seconds. Try again." : "Couldn't reach GitHub (no connection, or the request was blocked)."); }
  finally { if (timer) clearTimeout(timer); }
}

/**
 * The file's contents if they changed since `etag`.
 * Returns { raw, etag } or { unchanged: true }; throws an Error whose message can be shown as is.
 */
export async function fetchData(gh, etag, fetchImpl = fetch) {
  const url = `https://api.github.com/repos/${gh.repo}/contents/${gh.path.split("/").map(encodeURIComponent).join("/")}`;
  const res = await get(url, gh.token, etag ? { "If-None-Match": etag } : {}, fetchImpl);
  const expires = tokenExpiry(res);
  if (res.status === 304) return { unchanged: true, expires };
  if (res.status === 401) {
    const why = await res.json().then((j) => j.message).catch(() => "");
    const expect = gh.token.startsWith("github_pat_") ? " A fine-grained token is usually 93 characters." : gh.token.startsWith("ghp_") ? " A classic token is 40 characters." : " It should start github_pat_.";
    throw new Error(`GitHub didn't accept the token${why ? ` ("${why}")` : ""}. The app sent ${tokenShape(gh.token)}.${expect} If that doesn't match the token GitHub showed you, paste it again; if it does, the token may have expired or been deleted.`);
  }
  if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") throw new Error("GitHub's limit for this token is used up for now. Try again in an hour.");
  if (res.status === 403 || res.status === 404) throw new Error(`GitHub can't find ${gh.path} in ${gh.repo} with this token. Check the token was given access to that repository (Contents: read-only).`);
  if (!res.ok) throw new Error(`GitHub said ${res.status}. Showing the last copy.`);
  let raw;
  try { raw = JSON.parse(await res.text()); } catch { throw new Error(`${gh.path} in ${gh.repo} isn't valid JSON.`); }
  return { raw, etag: res.headers.get("ETag"), expires };
}

/**
 * When the token runs out, from the header GitHub adds to every answer ("2027-01-02 00:00:00 UTC"), as a time in ms;
 * null when GitHub doesn't say (no expiry, or the browser hides the header).
 */
export function tokenExpiry(res) {
  const h = res && res.headers && res.headers.get("github-authentication-token-expiration");
  if (!h) return null;
  const t = Date.parse(h.trim().replace(" UTC", "Z").replace(/ ([+-]\d{2})(\d{2})$/, "$1:$2").replace(" ", "T"));
  return Number.isFinite(t) ? t : null;
}

/** A warning once the token has 14 days or fewer left: { days, text }, else null. */
export function expiryWarning(expires, now) {
  if (!expires) return null;
  const days = Math.ceil((expires - now) / 86400000);
  if (days > 14) return null;
  const text = days <= 0 ? "The GitHub token has run out. Make a new one and paste it in Data."
    : `The GitHub token runs out ${days === 1 ? "within a day" : `in ${days} days`}. Make a new one and paste it in Data.`;
  return { days, text };
}

/** When the file last changed in the repository (for "Data from …"). Best effort: null on any problem. */
export async function fetchFileDate(gh, fetchImpl = fetch) {
  try {
    const res = await get(`https://api.github.com/repos/${gh.repo}/commits?path=${encodeURIComponent(gh.path)}&per_page=1`, gh.token,
      { Accept: "application/vnd.github+json" }, fetchImpl);
    if (!res.ok) return null;
    const list = await res.json();
    return list[0] ? Date.parse(list[0].commit.committer.date) : null;
  } catch { return null; }
}
