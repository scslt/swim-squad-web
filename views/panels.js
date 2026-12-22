// Panels: what slides up when something is tapped. One panel at a time; going deeper inside it shows a back button.
// Each returns { title, body, dock?, tall? }. `title` names the panel (dialog label and the back button of the next one).
import { html, raw, icon, safeUrl } from "../ui.js";
import * as L from "../core/logic.js";
import { eventsFor } from "../core/ics.js";
import { status, chev, medal, pbStar, line, todo, navRow, directionsHref } from "./common.js";
import { meetRow } from "./meets.js";
import { eventCard, spokenEvent } from "./times.js";

const ph = (title, sub, aside = "") =>
  html`<div class="phead"><div><h2 class="ptitle" id="sheet-title" tabindex="-1">${title}</h2>${sub ? html`<p class="psub">${sub}</p>` : ""}</div>${aside}</div>`;
const gone = (what) => ({ title: what, body: html`${ph(what)}<p class="note">This isn’t in the data any more. It may have been removed in the last update.</p>` });

export { directionsHref };
const directions = (v) => html`<a class="btn" href="${directionsHref(v)}" target="_blank" rel="noopener">${icon("nav")}Directions</a>`;

/** "Calendar", when this panel's item is still to come and can go in one. */
const calendar = (E, route, quiet = true) => (eventsFor(E, route).length ? html`<button class="btn${quiet ? " quiet" : ""}" data-act="cal-one" data-arg="${route}" aria-label="Add to Calendar">${icon("cal")}${quiet ? "Calendar" : "Add to Calendar"}</button>` : "");
const dockOf = (...bits) => (bits.some((b) => b !== "") ? html`<div class="btns">${bits}</div>` : "");

const KIT = [[/goggle/i, "goggles"], [/towel/i, "bag"], [/drink|water|squash|bottle/i, "bottle"], [/snack|food|lunch|banana/i, "food"],
  [/shirt|jumper|clothes|hoodie|t-shirt|top/i, "shirt"], [/bag/i, "bag"], [/shoe|footwear|flip|slider/i, "shoe"], [/list|pb|event|pen/i, "list"],
  [/money|cash|£|card|fee/i, "money"], [/hat|cap/i, "people"], [/costume|swimsuit|trunks|jammer/i, "train"]];
const kitIcon = (item) => (KIT.find(([re]) => re.test(item)) || [null, "done"])[1];

// ---------- a meet ----------

function step(s, timed, course) {
  const chips = s.races.length ? html`<div class="chips">${s.races.map((r) => {
    const inner = html`<span>${r.event}</span>${r.problem ? html`<span class="bad">${r.problem}</span>` : r.result ? html`<span class="r">${r.result}</span>` : ""}${r.isPB ? pbStar() : ""}${medal(r.medal)}`;
    // A race with a time to show opens it (PB, every swim, the gap to the county time); otherwise it's just a label.
    return timed.has(r.event) ? html`<button class="chip stroke s-${L.strokeOf(r.event)}" data-go="stroke:${course}:${r.event}">${inner}</button>`
      : html`<span class="chip stroke s-${L.strokeOf(r.event)}">${inner}</span>`;
  })}</div>` : "";
  return html`<li class="step${s.key ? " key" : ""}"><span class="tm">${s.time || ""}</span><span class="rail" aria-hidden="true"></span>
    <div class="what"><span class="t">${s.title}</span>${s.detail ? html`<span class="sub">${s.detail}</span>` : ""}${chips}</div></li>`;
}

function meetDetailsHTML(E, id, swFirst) {
  const d = L.meetDetails(E, id);
  let h = "";
  if (d.races.length) {
    const anyResult = d.races.some((r) => r.result);
    h = html`<section aria-labelledby="races-h"><h3 class="h" id="races-h">${anyResult ? "Results" : html`Entries<span class="aside">${d.races.some((r) => r.estimate) ? "entry times; grey = coach’s estimate" : "entry times"}</span>`}</h3><div class="card list">${d.races.map((r) =>
      html`<${raw(r.route ? "button" : "div")} class="row"${r.route ? html` data-go="${r.route}"` : ""}><span class="grow"><span class="t s-${L.strokeOf(r.event)}">${r.event}</span>${r.heatLane ? html`<span class="sub">${r.heatLane}</span>` : ""}${r.dqReason ? html`<span class="sub">${r.dqReason}</span>` : ""}</span>
        ${r.problem ? status({ tone: "crit", label: r.problem }) : r.result ? html`${r.isPB ? pbStar() : ""}${medal(r.medal)}<span class="value num">${r.result}</span>` : html`<span class="value num${r.estimate ? " small" : ""}">${r.entryTime || ""}${r.estimate ? html`<span class="sr"> (coach estimate)</span>` : ""}</span>`}${r.route ? chev() : ""}</${raw(r.route ? "button" : "div")}>`)}</div>
</section>`;
  } else if (d.entriesNote) h = html`<div class="card"><p class="sub">${d.entriesNote}</p></div>`;
  if (d.relays.length) h = html`${h}<div class="card list">${d.relays.map((q) => html`<div class="row"><span class="grow"><span class="t">${q.event}</span>${q.leg ? html`<span class="sub">${q.leg}</span>` : ""}</span>${medal(q.medal)}<span class="value num">${q.time || ""}</span></div>`)}</div>`;
  if (d.deadlines.length) {
    h = html`${h}<section aria-labelledby="dl-h"><h3 class="h" id="dl-h">Deadlines</h3><div class="card list">${d.deadlines.map((x) =>
      html`<div class="row"><span class="grow"><span class="t">${x.what}</span><span class="sub">${x.label}${x.time ? " · by " + x.time : ""}</span></span>${x.done ? status({ tone: "good", label: "Done" }) : x.optional ? status({ tone: "neutral", label: "If needed" }) : ""}</div>`)}</div></section>`;
  }
  h = html`${h}<section aria-labelledby="facts-h"><h3 class="h" id="facts-h">About the meet</h3><div class="card list">${d.facts.map(([k, v, route]) => route
    ? html`<button class="row fact" data-go="${route}"><span class="grow"><span class="k">${k}</span><span class="t">${v}</span></span>${chev()}</button>`
    : html`<div class="row fact"><span class="grow"><span class="k">${k}</span>${v}</span></div>`)}</div></section>`;
  const folds = d.folds.map((f) => html`<details><summary>${f.title}${chev()}</summary><div class="inner"><ul>${f.items.map((x) => html`<li>${x}</li>`)}</ul></div></details>`);
  if (d.eligibility) folds.push(html`<details><summary>Events ${swFirst} could enter${chev()}</summary><div class="inner table-wrap" data-scroll-x tabindex="0" role="region" aria-label="Events ${swFirst} could enter, scrolls sideways">${raw(String(d.eligibility).replace(/\sstyle="[^"]*"/g, ""))}</div></details>`);
  if (d.standard) folds.push(html`<button class="row" data-go="qualifying"><span class="grow t">Qualifying times</span>${chev()}</button>`);
  if (folds.length) h = html`${h}<div class="card list">${folds}</div>`;
  if (safeUrl(d.entryLink)) h = html`${h}<a class="btn quiet" href="${safeUrl(d.entryLink)}" target="_blank" rel="noopener">${icon("link")}Entry form</a>`;
  return h;
}

function meetPanel(S, E, id, ticks) {
  const p = L.meetPlan(E, id, ticks);
  if (!p) return gone("Meet");
  const sw = L.swimmer(E);
  const course = p.meet.course || "SC";
  const timed = new Set(L.pbRows(E, course, true).map((r) => r.event));
  const multi = p.days.length > 1;
  let h = ph(p.name, html`${p.dates} · <b>${p.when}</b>`, status(p.status, { pill: true }));
  if (p.todos.length) h = html`${h}<div class="card list">${p.todos.map((t) => todo({ ...t, route: null }))}</div>`;
  if (p.swam) {
    h = p.swims.length
      ? html`${h}<section aria-labelledby="res-h"><h3 class="h" id="res-h">How ${sw.first || "he"} did</h3><ul class="card list" role="list">${p.swims.map((r) => {
          const inner = html`<span class="grow"><span class="t">${r.event}</span>${r.place || r.medal ? html`<span class="sub">${[r.medal, r.place && "place " + r.place].filter(Boolean).join(" · ")}</span>` : ""}</span>
            ${r.isPB ? status({ tone: "good", label: "PB" }) : ""}<span class="value num">${r.time}</span>`;
          return html`<li>${r.route ? html`<button class="row" data-go="${r.route}">${inner}${chev()}</button>` : html`<div class="row">${inner}</div>`}</li>`;
        })}</ul></section>`
      : html`${h}<div class="banner info">${icon("clock")}<span>${p.resultsNote || "Results not in yet. They’ll appear here when the club sends them."}</span></div>`;
  }
  h = html`${h}<div class="seg" role="tablist" aria-label="Meet">
    ${[["day", multi ? "The days" : "The day"], ["bring", "Bring"], ["details", "Details"]].map(([k, label]) =>
      html`<button role="tab" id="tab-${k}" aria-controls="part" aria-selected="${S.part === k}" data-act="part" data-arg="${k}">${label}</button>`)}</div>`;
  let part;
  if (S.part === "bring") {
    part = p.bring.length ? html`<ul class="card list" role="list">${p.bring.map((x) => html`<li class="kit">${icon(kitIcon(x))}<span>${x}</span></li>`)}</ul>`
      : html`<p class="note">No kit list for this meet.</p>`;
  } else if (S.part === "details") {
    part = meetDetailsHTML(E, id, sw.first || "the swimmer");
  } else {
    part = "";
    const planned = p.days.filter((d) => d.steps.length);
    if (p.timesTBC || !planned.length) part = html`<div class="banner info">${icon("clock")}<span>Times not out yet. They’ll appear here when the club sends them.</span></div>`;
    // Days with nothing planned are one line of dates, not a heading and an empty note each.
    const empty = p.days.filter((d) => !d.steps.length);
    if (multi && empty.length) part = html`${part}<p class="note">${planned.length ? "No times yet for " : ""}${empty.map((d) => d.label).join(" · ")}</p>`;
    for (const d of planned) {
      if (p.days.length > 1) part = html`${part}<h3 class="h">${d.label}</h3>`;
      part = html`${part}${d.steps.length ? html`<ol class="card steps" role="list">${d.steps.map((x) => step(x, timed, course))}</ol>` : html`<p class="note">Nothing planned for this day yet.</p>`}`;
    }
    const soonish = p.days.length > 0 && !E.meetAbsence(p.meet) && ["entered", "selected"].includes(p.meet.status) && E.days(p.days[p.days.length - 1].date) >= 0;
    if (p.venue || (hasUnwell(E) && soonish)) part = html`${part}<div class="card list">${p.venue ? navRow(`venue:${p.meet.venue}`, E.vshort(p.venue), "Pool, parking and directions", "pin") : ""}${soonish ? cantMake(E, `m:${id}`) : ""}</div>`;
  }
  h = html`${h}<div id="part" role="tabpanel" aria-labelledby="tab-${S.part}">${part}</div>`;
  const dock = p.past ? html`<div class="btns"><button class="btn quiet" data-act="share" data-arg="${id}">${icon("share")}Share</button></div>` : html`<div class="btns">${p.venue ? directions(p.venue) : ""}
    ${calendar(E, "meet:" + id, !!p.venue)}
    <button class="btn quiet icon" data-act="share" data-arg="${id}" aria-label="Share the meet details">${icon("share")}</button></div>`;
  return { title: p.meet.short || p.name, body: h, dock, tall: true };
}

// ---------- training, club, pools, days ----------

function changePanel(E, id) {
  const c = L.changeDetail(E, id);
  if (!c) return gone("Training");
  let h = ph(c.title, c.when, c.tag ? status(c.tag, { pill: true }) : "");
  if (c.sessions.length) h = html`${h}<div class="card list">${c.sessions.map((s) => html`<div class="row"><span class="value num">${s.time}</span><span class="grow"><span>${s.place || ""}</span>${s.note ? html`<span class="sub">${s.note}</span>` : ""}</span>${s.maybe ? status({ tone: "warn", label: "Maybe" }) : ""}</div>`)}</div>`;
  const info = [c.why && ["Why", c.why], c.note && ["Note", c.note]].filter(Boolean);
  if (info.length) h = html`${h}<div class="card list">${info.map(([k, v]) => html`<div class="row fact"><span class="grow"><span class="k">${k}</span>${v}</span></div>`)}</div>`;
  const s0 = c.sessions.find((x) => x.venueId) || c.sessions[0];
  const rows = [s0 && s0.venueId ? navRow(`venue:${s0.venueId}`, s0.place, "Pool details", "pin") : "", c.upcoming && s0 && s0.start ? cantMake(E, `s:${c.date}T${s0.start}`) : ""].filter(Boolean);
  if (rows.length) h = html`${h}<div class="card list">${rows}</div>`;
  if (c.was.length) h = html`${h}<div class="card list"><details><summary>Earlier versions${chev()}</summary><div class="inner"><ul>${c.was.map((x) => html`<li>${x}</li>`)}</ul></div></details></div>`;
  return { title: "Training change", body: h, dock: dockOf(s0 && s0.venue ? directions(s0.venue) : "", calendar(E, "change:" + id, !!(s0 && s0.venue))) };
}

function sessionPanel(E, index, day) {
  const s = L.sessionDetail(E, index, day);
  if (!s) return gone("Training");
  let h = ph(s.title, html`${s.onLabel || "Every " + s.day} · <b class="num">${s.time}</b>${s.venue ? " · " + s.venue.name : ""}`, s.notGoing ? status({ tone: "crit", label: "Not going" }, { pill: true }) : "");
  if (s.note) h = html`${h}<p class="note">${s.note}</p>`;
  if (s.next.length) h = html`${h}<section aria-labelledby="nx-h"><h3 class="h" id="nx-h">${s.on ? "Every " + s.day : "Next"}</h3><div class="card list">${s.next.map((n) => html`<div class="row"><span class="grow${n.off ? " sub" : ""}">${n.label}</span>${n.off ? status({ tone: "crit", label: n.reason || "Not going" }) : n.moved ? status({ tone: "warn", label: n.moved }) : ""}</div>`)}</div></section>`;
  const nextOn = s.next.find((n) => !n.off && n.date === s.on) || (s.on ? null : s.next.find((n) => !n.off));
  const when = s.on && !s.notGoing && E.days(s.on) >= 0 ? `s:${s.on}T${L.clock(s.time)}` : nextOn && nextOn.start ? `s:${nextOn.date}T${nextOn.start}` : "";
  if (s.venue || hasUnwell(E)) h = html`${h}<div class="card list">${s.venue ? navRow(`venue:${s.venue.id}`, s.venue.name, "Pool details", "pin") : ""}${cantMake(E, when)}</div>`;
  return { title: "Training", body: h, dock: dockOf(s.venue ? directions(s.venue.maps) : "", s.on ? calendar(E, `session:${index}:${s.on}`, !!s.venue) : "") };
}

function clubEventPanel(E, id, ticks) {
  const e = L.clubEvent(E, id);
  if (!e) return gone("Club");
  let h = ph(e.title, e.when, e.notGoing ? status({ tone: "crit", label: "Not going" }, { pill: true }) : "");
  if (e.detail) h = html`${h}<div class="card"><p>${e.detail}</p></div>`;
  if (e.place) h = html`${h}<div class="card list">${e.venueId ? navRow(`venue:${e.venueId}`, e.place, "Pool details", "pin") : html`<div class="row">${icon("pin", null, "lead")}<span class="grow">${e.place}</span></div>`}</div>`;
  const done = e.tickKey && ticks && ticks.has(e.tickKey);
  const link = safeUrl(e.link) ? html`<a class="btn${e.tickKey ? " quiet" : ""}" href="${safeUrl(e.link)}" target="_blank" rel="noopener">${icon("link")}${e.deadline ? "Open the form" : "Open link"}</a>` : "";
  const tick = e.tickKey ? html`<button class="btn${done ? " quiet" : ""}" data-act="tick" data-arg="${e.tickKey}" aria-pressed="${!!done}">${icon(done ? "done" : "circle")}${done ? "Done · undo" : "Mark done"}</button>` : "";
  const dock = dockOf(tick, link, done ? "" : calendar(E, "event:" + id, !!(link || tick)));
  return { title: e.title, body: h, dock };
}

function venuePanel(E, id) {
  const v = L.venueDetail(E, id);
  if (!v) return gone("Pool");
  let h = ph(v.short, v.address);
  if (v.pool) h = html`${h}<p class="note">${v.pool}</p>`;
  if (v.notes.length) h = html`${h}<div class="card"><ul>${v.notes.map((n) => html`<li>${n}</li>`)}</ul></div>`;
  return { title: v.short, body: h, dock: html`<div class="btns">${directions(v.v)}</div>` };
}

function dayPanel(E, d) {
  const x = L.dayDetail(E, d);
  return { title: x.title, body: html`${ph(x.title)}<div class="card days"><div class="items">${x.lines.length ? x.lines.map(line) : html`<div class="free">Nothing on</div>`}</div></div>` };
}

function weeksPanel(S, E) {
  const list = L.weekJumps(E);
  return { title: "Weeks", tall: true, body: html`${ph("Jump to a week")}<div class="card list">${list.map((w) =>
    html`<button class="row" data-act="jump" data-arg="${w.offset}" aria-current="${w.offset === S.week ? "true" : "false"}">
      <span class="grow"><span class="t">${w.isThisWeek ? "This week" : w.offset === 1 ? "Next week" : w.range}${w.offset === S.week ? html` <span class="st info">${icon("done")}Showing</span>` : ""}</span>
      ${w.highlights.length ? html`<span class="sub">${w.isThisWeek || w.offset === 1 ? w.range + " · " : ""}${w.highlights.join(" · ")}</span>` : w.isThisWeek || w.offset === 1 ? html`<span class="sub">${w.range}</span>` : ""}</span>
      ${w.hasMeet ? icon("meet", "Meet", "lead") : ""}</button>`)}</div>` };
}

function todosPanel(E, ticks) {
  const list = L.todos(E, ticks), done = L.doneTodos(E, ticks);
  let h = ph("To do", list.length ? `${list.length} ${list.length === 1 ? "thing" : "things"} in the next two months` : "Nothing left in the next two months");
  if (list.length) h = html`${h}<div class="card list">${list.map((t) => todo(t))}</div>`;
  if (done.length) h = html`${h}<section aria-labelledby="done-h"><h3 class="h" id="done-h">Done<span class="aside">tap the tick to undo</span></h3><div class="card list done">${done.map((t) => todo(t, true))}</div></section>`;
  return { title: "To do", body: h };
}

// ---------- search ----------

export function searchResults(S, E) {
  const q = S.q.trim();
  if (!q) {
    const nx = L.nextRace(E);
    const tries = [nx && (nx.meet.short || nx.meet.name), "50 Back", "Saturday", "Pool"].filter(Boolean);
    return html`<p class="note">Try</p><div class="chips">${tries.map((t) => html`<button class="chip" data-act="try" data-arg="${t}">${t}</button>`)}</div>`;
  }
  const res = L.search(E, q);
  if (!res.length) return html`<p class="note" role="status">Nothing found for “${q}”. Try a meet, a stroke, a day or a pool.</p>`;
  const n = res.reduce((a, s) => a + s.rows.length, 0);
  return html`<p class="sr" role="status">${n} ${n === 1 ? "result" : "results"}</p>${res.map((s) => html`<section><h3 class="h">${s.title}</h3><div class="card list">${s.rows.map((r) =>
    html`<button class="row" data-go="${r.route}"><span class="grow"><span class="t">${r.title}</span>${r.sub ? html`<span class="sub">${r.sub}</span>` : ""}</span>${r.status ? status(r.status) : ""}${chev()}</button>`)}</div></section>`)}`;
}

function searchPanel(S, E) {
  return { title: "Search", tall: true, body: html`<h2 class="sr" id="sheet-title" tabindex="-1">Search</h2>
    <div class="search">${icon("search")}<input id="q" type="search" placeholder="Meets, strokes, days, pools" value="${S.q}" aria-label="Search meets, strokes, days and pools" autocomplete="off" autocorrect="off" enterkeyhint="search"></div>
    <div id="results">${searchResults(S, E)}</div>` };
}

// ---------- the swimmer and settings ----------

const srcLabel = (src) => (!src ? "Not connected" : src.kind === "github" ? "Private GitHub repository" : src.kind === "file" ? "File: " + (src.name || "swim-data.json") : "Sample data");

function swimmerPanel(S, E) {
  const sw = L.swimmer(E);
  const contacts = E.D.contacts || [];
  const unwell = contacts.some((c) => /unwell/i.test(c.role || ""));
  const latest = L.updates(E)[0];
  let h = html`<div class="who"><span class="me" aria-hidden="true">${sw.initial}</span><div><h2 class="ptitle" id="sheet-title" tabindex="-1">${sw.name}</h2><p class="psub">${[sw.squad, sw.age && "age " + sw.age].filter(Boolean).join(" · ")}</p></div></div>
    <div class="tiles">
      ${unwell ? html`<button class="tile alert" data-go="unwell">${icon("stop")}<span class="t">Can’t make it</span><span class="sub">Who to tell</span></button>` : ""}
      <button class="tile" data-go="contacts">${icon("people")}<span class="t">Contacts</span><span class="sub">${contacts.length} ${contacts.length === 1 ? "person" : "people"}</span></button>
      <button class="tile" data-go="pools">${icon("pin")}<span class="t">Pools</span><span class="sub">${Object.keys(E.D.venues || {}).length} with directions</span></button>
      <button class="tile" data-go="updates">${icon("clock")}<span class="t">What changed</span><span class="sub">${latest ? latest.label : "Nothing yet"}</span></button>
    </div>`;
  if (sw.se) h = html`${h}<div class="card list"><a class="row" href="https://www.swimmingresults.org/individualbest/personal_best.php?mode=A&amp;tiref=${encodeURIComponent(sw.se)}" target="_blank" rel="noopener">${icon("list", null, "lead")}<span class="grow"><span class="t">Swim England rankings</span><span class="sub">Official times, opens the website</span></span>${icon("link", null, "chev")}</a></div>`;
  const src = S.source;
  h = html`${h}<section aria-labelledby="set-h"><h3 class="h" id="set-h">Settings</h3><div class="card list">
    ${navRow("data", "Data", [...new Set([srcLabel(src), S.fresh.text].filter(Boolean))].join(" · "), "cloud")}
    <button class="row" data-act="cal-all">${icon("cal", null, "lead")}<span class="grow"><span class="t">Add the next 12 weeks to Calendar</span><span class="sub">Meets, deadlines and club events</span></span></button>
    ${navRow("documents", "Sources", `${(E.D.documents || []).length} club emails and documents`, "doc")}</div></section>`;
  if (S.isIOS && !S.standalone) h = html`${h}<div class="banner info">${icon("share")}<span><b>Add it to your Home Screen.</b> In Safari, tap Share, then Add to Home Screen. It then opens like an app and works offline.</span></div>`;
  h = html`${h}<p class="foot">Version ${S.built || "–"}</p>`;
  return { title: sw.first || "Swimmer", body: h, tall: true };
}

const hasUnwell = (E) => (E.D.contacts || []).some((c) => /unwell|coach/i.test(c.role || ""));
/** "Can't make it?": the one route to who to tell, from the places a parent finds out he's ill. `ctx` names the session or meet. */
const cantMake = (E, ctx = "") => (hasUnwell(E) ? navRow(ctx ? "unwell:" + ctx : "unwell", "Can’t make it?", "Who to tell", "stop") : "");

/** A contact with call and email buttons. With a message ({subject, body}), also a text button, both prefilled. */
function person(c, msg) {
  const tel = c.phone ? c.phone.replace(/[^\d+]/g, "") : "";
  const mail = msg ? "?subject=" + encodeURIComponent(msg.subject) + "&body=" + encodeURIComponent(msg.body) : "";
  const sms = msg && /^(\+44)?0?7\d{9}$/.test(tel) ? `sms:${tel}?&body=` + encodeURIComponent(msg.body.replace(/^Hello,\n\n/, "").replace(/\n\nThanks$/, "")) : "";
  return html`<div class="row"><span class="grow"><span class="t">${c.name}</span>${c.role ? html`<span class="sub">${c.role}</span>` : ""}</span>
    ${tel ? html`<a class="fab" href="tel:${tel}" aria-label="Call ${c.name}">${icon("phone")}</a>` : ""}
    ${sms ? html`<a class="fab" href="${sms}" aria-label="Text ${c.name}">${icon("text")}</a>` : ""}
    ${c.email ? html`<a class="fab" href="mailto:${c.email}${mail}" aria-label="Email ${c.name}">${icon("mail")}</a>` : ""}</div>`;
}

function contactsPanel(E) {
  return { title: "Contacts", body: html`${ph("Contacts")}<div class="card list">${(E.D.contacts || []).map((c) => person(c))}</div>` };
}

function unwellPanel(S, E, kind, arg) {
  const who = L.swimmer(E).first || "the swimmer";
  const u = L.unwellFor(E, kind, arg);
  const msg = L.absenceMessage(who, u.label, S.reason);
  let h = ph("Can’t make it", u.label ? html`Tell them before it starts: <b>${u.label}</b>` : `Tell them before the session if ${who} can’t make it.`);
  h = html`${h}<div class="reasons" role="group" aria-labelledby="why-h"><p class="why" id="why-h"><b>Why?</b> <span class="sub">It goes in the message</span></p><div class="choices">${L.ABSENCE_REASONS.map((r) =>
    html`<button class="choice" data-act="reason" data-arg="${r.id}" aria-pressed="${S.reason === r.id}">${r.label}</button>`)}</div></div>`;
  if (u.withdraw.length) h = html`${h}<div class="card list">${u.withdraw.map((w) => w.link && safeUrl(w.link)
    ? html`<a class="row" href="${safeUrl(w.link)}" target="_blank" rel="noopener">${icon("warn", null, "lead")}<span class="grow"><span class="t">${w.what}</span><span class="sub">by ${w.when}</span></span>${icon("link", null, "chev")}</a>`
    : html`<div class="row">${icon("warn", null, "lead")}<span class="grow"><span class="t">${w.what}</span><span class="sub">by ${w.when}</span></span></div>`)}</div>`;
  for (const g of u.groups) h = html`${h}${g.title ? html`<h3 class="h">${g.title}</h3>` : ""}<div class="card list">${g.people.map((c) => person(c, msg))}</div>`;
  if (!u.groups.length) h = html`${h}<p class="note">No contacts in the data.</p>`;
  return { title: "Can’t make it", body: h };
}

function poolsPanel(E) {
  return { title: "Pools", body: html`${ph("Pools")}<div class="card list">${Object.entries(E.D.venues || {}).map(([id, v]) => navRow(`venue:${id}`, E.vshort(v), v.address || "", "pin"))}</div>` };
}

function updatesPanel(E) {
  const list = L.updates(E).slice(0, 15);
  return { title: "What changed", tall: true, body: html`${ph("What changed", "The latest updates to the data")}${list.length ? list.map((u) => html`<section class="card"><p class="small">${u.label}</p><p class="t">${u.title}</p>
    <ul class="sub">${u.items.map((x) => html`<li>${x.text}</li>`)}</ul></section>`) : html`<p class="note">Nothing yet.</p>`}` };
}

function documentsPanel(E) {
  const docs = (E.D.documents || []).slice().sort((a, b) => ((a.doc_date || "") < (b.doc_date || "") ? 1 : -1));
  return { title: "Sources", body: html`${ph("Sources", "The club emails and documents this information came from. For reference: the files themselves aren’t in the app.")}<ul class="card list plain" role="list">${docs.map((d) => html`<li class="row"><span class="grow"><span>${d.title}</span>${d.doc_date ? html`<span class="sub">${E.fmt(d.doc_date)}</span>` : ""}</span></li>`)}</ul>` };
}

// ---------- times ----------

function strokePanel(S, E, course, ev) {
  const row = L.pbRows(E, course, true).find((r) => r.event === ev);
  if (!row) return { title: ev, body: html`${ph(ev)}<p class="note">No time yet for ${spokenEvent(ev)}${course === "LC" ? " in a 50m pool" : ""}.</p>` };
  return { title: ev, body: html`<h2 class="sr" id="sheet-title" tabindex="-1">${ev}</h2>${eventCard(E, row, true, "pev")}` };
}

function seasonPanel(E) {
  const s = L.seasonSummary(E);
  let h = ph("Season " + s.season);
  if (s.training) h = html`${h}<div class="card"><p class="small">Training</p><p class="ev"><span class="big"><b>${s.training.planned - s.training.missed}</b><span class="sub">of ${s.training.planned} sessions</span></span></p>
    <p class="sub">since ${E.fmt(s.training.from, false)}${s.training.cancelled ? ` · ${s.training.cancelled} cancelled by the club` : ""}</p></div>`;
  if (s.medals.length) h = html`${h}<section><h3 class="h">Medals</h3><div class="card list">${s.medals.map((m) => html`<div class="row">${medal(m.medal)}<span class="grow"><span class="t">${m.event}</span><span class="sub">${m.meet}</span></span><span class="value num">${m.time || ""}</span></div>`)}</div></section>`;
  if (s.spend.length) h = html`${h}<section><h3 class="h">Spent<span class="aside">${E.money(s.spent)}</span></h3><div class="card list">${s.spend.map((x) => html`<div class="row"><span class="grow"><span class="t">${x.what}</span><span class="sub">${x.label}${x.paid ? "" : " · not paid yet"}</span></span><span class="value num">${E.money(x.amount)}</span></div>`)}</div></section>`;
  return { title: "Season", body: h, tall: true };
}

function raceLogPanel(S, E) {
  const list = L.raceLog(E).filter((r) => r.official || S.unofficial);
  return { title: "All races", tall: true, body: html`${ph("All races", `${list.length} swims, newest first`)}<div class="card list">${list.map((r) => html`<div class="row"><span class="grow"><span class="t s-${L.strokeOf(r.event)}">${r.event}</span><span class="sub">${r.label} · ${r.note}</span></span>${r.isPB ? pbStar() : ""}${medal(r.medal)}<span class="value num">${r.time || ""}</span></div>`)}</div>` };
}

function medalsPanel(E) {
  const list = L.medals(E);
  return { title: "Medals", body: html`${ph("Medals", list.length ? `${list.length} so far` : "")}${list.length ? html`<div class="card list">${list.map((m) => html`<div class="row">${medal(m.medal)}<span class="grow"><span class="t">${m.event}</span><span class="sub">${m.meet} · ${m.label}</span></span><span class="value num">${m.time || ""}</span></div>`)}</div>` : html`<p class="note">No medals yet.</p>`}` };
}

function qualifyingPanel(E) {
  const q = L.qualifying(E);
  if (!q) return { title: "Qualifying", body: html`${ph("Qualifying times")}<p class="note">No qualifying times in the data.</p>` };
  let h = ph("Qualifying times", `${q.name} · age group ${String(q.group).replace(/(\d)-(\d)/g, "$1–$2")}`);
  for (const c of q.courses) {
    const label = c.course === "LC" ? "50m pool" : "25m pool";
    // A list, not a table. Events he has swum come first; the rest wait behind "Show all" so the answer isn't buried.
    const row = (r) => html`<li class="row"><span class="grow"><span class="t">${r.event}</span><span class="sub num">${c.levels[0]} ${r.times[0] || "–"}</span>${r.times[1] ? html`<span class="sub small num">${c.levels[1]} ${r.times[1]}</span>` : ""}</span>
        <span class="end"><span class="value num">${r.pb || ""}</span>${r.made ? status({ tone: "good", label: r.made }, { pill: true }) : r.gap ? html`<span class="sub num">${r.gap}</span>` : ""}</span></li>`;
    const swum = c.rows.filter((r) => r.pb), rest = c.rows.filter((r) => !r.pb);
    h = html`${h}<section><h3 class="h">${label}</h3>
      ${swum.length ? html`<ul class="card list qual">${swum.map(row)}</ul>` : html`<p class="note">No times in a ${label} yet.</p>`}
      ${rest.length ? html`<details class="card list"><summary>${rest.length} more ${rest.length === 1 ? "event" : "events"} not swum yet${chev()}</summary><ul class="list qual">${rest.map(row)}</ul></details>` : ""}</section>`;
  }
  if (q.note) h = html`${h}<p class="note">${q.note}</p>`;
  return { title: "Qualifying", body: h, tall: true };
}

// ---------- data ----------

export function dataForm(S, level = 3) {
  const src = S.source;
  const gh = src && src.kind === "github" ? src : {};
  const needRepo = !(gh.repo || S.defaultRepo);
  const h = level === 2 ? "h2" : "h3";
  return html`<section class="card" aria-labelledby="gh-h"><${raw(h)} class="t" id="gh-h">From a private GitHub repository</${raw(h)}><p class="sub">Updates by itself. Needs a read-only token for that one repository.</p>
    <form data-form="github" class="stack" novalidate>
      <details class="help"><summary>What’s a token, and how do I get one?${chev()}</summary><div class="inner">
        <p>A token is a password that can only <b>read</b> the one repository with the data. A setup code comes from whoever set the data up for you, and fills everything in at once.</p>
        <ol><li>On github.com: your picture › <b>Settings</b> › <b>Developer settings</b> › <b>Personal access tokens</b> › <b>Fine-grained tokens</b> › <b>Generate new token</b>.</li>
          <li><b>Repository access</b>: only the data repository.</li>
          <li><b>Permissions</b>: <b>Contents</b>, <b>Read-only</b>. Nothing else.</li>
          <li>Pick the longest expiry, generate, and copy it with GitHub’s copy button.</li>
          <li>Paste it here. Never paste it into a chat or an email.</li></ol></div></details>
      <label class="field">Token or setup code<input type="text" name="token" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="github_pat_…" aria-describedby="gh-err"></label>
      <details${needRepo ? raw(" open") : ""}><summary>Repository and file${chev()}</summary><div class="inner stack">
        <label class="field">Repository<input type="text" name="repo" value="${gh.repo || S.defaultRepo}" placeholder="owner/swim-squad-data" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
        <label class="field">File<input type="text" name="path" value="${gh.path || "swim-data.json"}" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
        <label class="field">Token runs out on <span class="sub">(optional: the app reminds you 2 weeks before)</span><input type="date" name="expires" value="${gh.expires ? new Date(gh.expires).toISOString().slice(0, 10) : ""}"></label></div></details>
      <p class="err" id="gh-err" role="alert">${S.setupError || ""}</p>
      <button class="btn" type="submit" id="gh-go">${icon("cloud")}<span>Connect</span></button>
    </form></section>
    <section class="card" aria-labelledby="file-h"><${raw(h)} class="t" id="file-h">From a file</${raw(h)}><p class="sub">Pick swim-data.json, for example from iCloud Drive › Swim. Pick it again after each update.</p>
      <label class="btn quiet file">${icon("file")}Choose file<input type="file" accept=".json,application/json" data-act="file" class="sr"></label>
      <p class="err" id="file-err" role="alert"></p></section>`;
}

function dataPanel(S) {
  const src = S.source;
  let h = ph("Data", [...new Set([srcLabel(src), S.fresh.text].filter(Boolean))].join(" · "));
  if (S.fresh.stale) h = html`${h}<div class="banner warn">${icon("warn")}<span>This data is over a week old. ${src && src.kind === "file" ? "Pick the latest file to update it." : "Check that the dashboard is still publishing."}</span></div>`;
  if (S.expiry) h = html`${h}<div class="banner ${S.expiry.days <= 0 ? "crit" : "warn"}">${icon("warn")}<span>${S.expiry.text}</span></div>`;
  if (S.meta && S.meta.warnings && S.meta.warnings.length) h = html`${h}<div class="banner warn">${icon("warn")}<span>${S.meta.warnings.join(" ")}</span></div>`;
  if (src && src.kind === "github") h = html`${h}<button class="btn" data-act="refresh"${S.busy ? raw(" disabled") : ""}>${icon("refresh")}${S.busy ? "Checking…" : "Check for new data"}</button>`;
  h = html`${h}<h3 class="h">${src ? "Change where it comes from" : "Connect"}</h3>${dataForm(S)}`;
  if (S.demoAvailable) h = html`${h}<button class="btn quiet" data-act="demo">Use the sample data</button>`;
  h = html`${h}<div class="card list">
    <button class="row" data-act="diagnostics">${icon("copy", null, "lead")}<span class="grow"><span class="t">Copy diagnostics</span><span class="sub">Version, source and last check, with no token or data</span></span></button>
    ${src ? html`<button class="row" data-act="forget">${icon("close", null, "lead")}<span class="grow"><span class="t">Forget the data on this phone</span></span></button>` : ""}</div>
    <p class="note">The data stays on this phone. With GitHub, the phone reads the file directly using its own token; nothing goes anywhere else.</p>`;
  return { title: "Data", body: h, tall: true };
}

// ---------- routing ----------

export const TITLES = { search: "Search", swimmer: "Swimmer", contacts: "Contacts", unwell: "Can’t make it", pools: "Pools", updates: "What changed",
  documents: "Sources", season: "Season", racelog: "All races", medals: "Medals", qualifying: "Qualifying", data: "Data", weeks: "Weeks", todos: "To do" };

export function panel(S, E, route, ticks) {
  const [kind, a, ...rest] = route.split(":");
  const b = rest.join(":");
  if (!E) return dataPanel(S);
  switch (kind) {
    case "meet": return meetPanel(S, E, a, ticks);
    case "change": return changePanel(E, a);
    case "session": return sessionPanel(E, +a, b);
    case "event": return clubEventPanel(E, a, ticks);
    case "venue": return venuePanel(E, a);
    case "day": return dayPanel(E, a);
    case "stroke": return strokePanel(S, E, a, b);
    case "weeks": return weeksPanel(S, E);
    case "todos": return todosPanel(E, ticks);
    case "search": return searchPanel(S, E);
    case "swimmer": return swimmerPanel(S, E);
    case "contacts": return contactsPanel(E);
    case "unwell": return unwellPanel(S, E, a, b);
    case "pools": return poolsPanel(E);
    case "updates": return updatesPanel(E);
    case "documents": return documentsPanel(E);
    case "season": return seasonPanel(E);
    case "racelog": return raceLogPanel(S, E);
    case "medals": return medalsPanel(E);
    case "qualifying": return qualifyingPanel(E);
    case "data": return dataPanel(S);
    default: return { title: "", body: html`${ph("Not found")}<p class="note">This link doesn’t lead anywhere any more.</p>` };
  }
}

export { meetRow };
