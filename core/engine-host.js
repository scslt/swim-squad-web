// Runs the dashboard's engine (engine.js, generated from dashboard/tools/template.html) on the swim data.
import { makeEngine } from "./engine.js";

/** A forgiving stand-in for the DOM: the engine's layout code is never run, but some of it is declared at the top. */
function fake() {
  const f = function () { return fake(); };
  return new Proxy(f, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : fake()), set: () => true });
}

/** A Date class whose "now" is noon on a fixed day ("2026-10-19"), for tests and screenshots. */
export function fixedDate(isoDay) {
  const [y, m, d] = isoDay.split("-").map(Number);
  const Real = Date;
  return class FixedDate extends Real {
    constructor(...a) { if (a.length === 0) super(y, m - 1, d, 12, 0, 0); else super(...a); }
    static now() { return new Real(y, m - 1, d, 12, 0, 0).getTime(); }
  };
}

/**
 * The data as the engine expects it. The swimmer's own dates on a meet are stored under a field named after him;
 * the published engine reads `swimmer_dates`, so copy whichever "<name>_dates" field there is (other than `dates`).
 */
export function normaliseData(raw) {
  const D = structuredClone(raw);
  for (const m of D.meets || []) {
    if (m.swimmer_dates) continue;
    const key = Object.keys(m).find((k) => k !== "dates" && k.endsWith("_dates") && Array.isArray(m[k]));
    if (key) m.swimmer_dates = m[key];
  }
  return D;
}

/**
 * What the web app uses from the dashboard's engine. If the dashboard renames or removes one of these, the build's
 * tests fail and the app says which one, rather than showing wrong answers. Listed in docs/handover.md for the dashboard session.
 */
export const ENGINE_USES = ["D", "SW", "TODAY", "RES", "EVENT_ORDER", "MONTHS", "WDAYS", "absentOn", "addDays", "ageLabel", "ageOn",
  "allDeadlines", "buildAgenda", "changesOn", "days", "describeChange", "eligibilityRows", "entryPb", "fmt", "fmtRange", "historyRows",
  "isOfficial", "iso", "lastDrop", "medalRes", "meetAbsence", "meetResults", "meetStatus", "money", "pbFor", "pd", "prevBest",
  "primaryStandard", "raceLog", "sameSession", "seasonOf", "sec", "shareText", "shortWhat", "spendItems", "squadMatch", "squadsHit",
  "squadsOf", "stdGroup", "stdLevels", "stdTarget", "trainingStats", "upcomingMeets", "venue", "vshort"];

/** The engine for this data. `today` ("YYYY-MM-DD") freezes the date; leave it out for the real date. */
export function createEngine(raw, today) {
  const D = normaliseData(raw);
  const DateClass = today ? fixedDate(today) : Date;
  const g = { document: fake(), window: fake(), location: { hash: "", protocol: "https:" }, localStorage: fake(), history: fake(), navigator: {}, matchMedia: fake() };
  const E = makeEngine(D, DateClass, g.document, g.window, g.location, g.localStorage, g.history, g.navigator, g.matchMedia);
  const missing = ENGINE_USES.filter((n) => E[n] === undefined);
  if (missing.length) throw new Error("the dashboard's engine no longer has " + missing.join(", ") + " (see docs/handover.md)");
  E.Date = DateClass;
  E.todayIso = E.iso(E.TODAY);
  return E;
}
