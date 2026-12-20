// The data contract: what the app needs from swim-data.json (dashboard/docs/schema.md is the full schema).
// Platform-neutral: no DOM, no storage. A native app can reuse it as is.

/** Newest data format this app understands (meta.schema_version). */
export const SCHEMA_VERSION = 1;

/**
 * Checks a parsed file is swim data the app can show. Throws a plain-English error if it can't be used at all;
 * returns warnings for things that are odd but survivable (so the app can still show the rest).
 */
export function checkData(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("That file isn't swim data (it should be swim-data.json from the dashboard).");
  const missing = ["swimmer", "training", "meets"].filter((k) => raw[k] == null);
  if (missing.length) throw new Error("That file isn't swim data (it should be swim-data.json from the dashboard).");
  if (!Array.isArray(raw.meets)) throw new Error("The swim data is damaged: its meets aren't a list.");
  const warnings = [];
  const v = raw.meta && raw.meta.schema_version;
  if (typeof v === "number" && v > SCHEMA_VERSION) warnings.push(`This data is in a newer format (version ${v}); some details may not show until the app is updated.`);
  if (!raw.meta || !raw.meta.last_updated) warnings.push("The data doesn't say when it was last updated.");
  for (const k of ["results", "events", "contacts", "absences", "changelog", "documents", "expenses"]) {
    if (raw[k] != null && !Array.isArray(raw[k])) warnings.push(`"${k}" in the data isn't a list, so it's left out.`);
  }
  return { warnings };
}

/** A copy with the odd parts removed (non-list collections become empty lists), so one bad section can't break the app. */
export function tolerant(raw) {
  const D = { ...raw };
  for (const k of ["results", "events", "contacts", "absences", "changelog", "documents", "expenses"]) if (D[k] != null && !Array.isArray(D[k])) D[k] = [];
  if (!D.training || typeof D.training !== "object") D.training = { regular: [], changes: [] };
  return D;
}

/** "2026-12-14" → the data's own idea of when it was last updated. */
export const lastUpdated = (raw) => (raw && raw.meta && raw.meta.last_updated) || null;
