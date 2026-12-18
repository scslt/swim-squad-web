// The Times tab: the chosen event big (time, progress line, every swim, the gap to the target), then every PB on a grid.
import { html, raw, icon } from "../ui.js";
import * as L from "../core/logic.js";
import { top, chev, medal, pbStar } from "./common.js";

const STROKE_NAME = { Free: "Freestyle", Back: "Backstroke", Breast: "Breaststroke", Fly: "Butterfly", IM: "Individual medley" };

/** Spoken event name: "50 Free" → "50 metres freestyle". */
export function spokenEvent(ev) {
  const s = L.gridSlot(ev);
  return s ? `${s.distance} metres ${STROKE_NAME[s.stroke].toLowerCase()}` : ev;
}

/** The progress line: faster is higher; the PB point is filled. Scales evenly, so points stay round. */
export function chart(points, summary) {
  if (points.length < 2) return "";
  const W = 320, H = 92, px = 10, py = 12;
  const ys = points.map((p) => p.seconds), lo = Math.min(...ys), hi = Math.max(...ys);
  const x = (i) => px + (i * (W - 2 * px)) / (points.length - 1);
  const y = (s) => (hi === lo ? H / 2 : py + ((s - lo) * (H - 2 * py)) / (hi - lo));
  const pts = points.map((p, i) => `${x(i).toFixed(1)},${y(p.seconds).toFixed(1)}`).join(" ");
  const bestI = ys.indexOf(lo);
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${summary}">
    <polygon points="${x(0)},${H} ${pts} ${x(points.length - 1)},${H}" fill="var(--color-accent)" opacity="0.10"/>
    <polyline points="${pts}" fill="none" stroke="var(--color-accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${points.map((p, i) => html`<circle cx="${x(i).toFixed(1)}" cy="${y(p.seconds).toFixed(1)}" r="${i === bestI ? 5.5 : 4}" fill="${i === bestI ? "var(--color-accent)" : "var(--color-surface)"}" stroke="${p.official ? "var(--color-accent)" : "var(--color-text-3)"}" stroke-width="2" ${p.official ? "" : raw('stroke-dasharray="2 2"')}/>`)}
  </svg><div class="chart-x" aria-hidden="true"><span>${points[0].label}</span><span>Faster is higher</span><span>${points[points.length - 1].label}</span></div>`;
}

/** One event in full. Used on the Times tab and in a panel (from a meet's race). */
export function eventCard(E, row, unofficial, idp = "ev") {
  const c = L.eventCard(E, row.event, row.course, unofficial);
  const stroke = L.strokeOf(row.event);
  const pts = c.points;
  const first = pts[0], best = pts.reduce((a, b) => (b.seconds < a.seconds ? b : a), pts[0] || null);
  const summary = pts.length >= 2 ? `${spokenEvent(row.event)}: ${pts.length} swims since ${first.label}, best ${best.time} on ${best.label}` : "";
  const recent = pts.slice().reverse();
  const swim = (p) => html`<div class="swim"><span class="d">${p.label}</span><span class="grow m">${String(p.meet || "").replace(/\s(19|20)\d\d$/, "")}${p.official ? "" : html` <span class="small">(unofficial)</span>`}</span>
    <span class="tm${p.time === row.time ? "" : " old"}">${p.isPB ? pbStar() : ""}${medal(p.medal)}${p.time}</span></div>`;
  return html`<article class="card ev" aria-labelledby="${idp}-h">
    <div class="head"><h2 class="t s-${stroke}" id="${idp}-h">${row.event}${row.course === "LC" ? " · 50m pool" : ""}</h2>${medal(row.medal)}</div>
    <div class="big"><b>${row.time}</b>${row.drop != null ? html`<span class="st good">${icon("down")}${row.drop.toFixed(2)}s faster<span class="sr"> than the PB before</span></span>` : html`<span class="small">First time</span>`}</div>
    ${chart(pts, summary)}
    ${c.target ? html`<div class="target">${icon("target")}<span class="grow">${/county/i.test(c.target.name) ? "County time" : c.target.name} <b class="num">${c.target.time}</b></span><b class="${c.target.achieved ? "gain" : ""}">${c.target.achieved ? "Made " + c.target.achieved : c.target.gap || ""}</b></div>` : ""}
    <div class="swims">${recent.slice(0, 4).map(swim)}</div>
    ${recent.length > 4 ? html`<details><summary>All ${recent.length} swims${chev()}</summary><div class="swims">${recent.slice(4).map(swim)}</div></details>` : ""}
  </article>`;
}

function grid(g, chosen, big) {
  if (big) {
    // Large text: one list per stroke instead of a cramped table.
    return html`<div class="card list stroke-list">${g.all.map((r) => html`<button class="row" data-act="event" data-arg="${r.event}" aria-pressed="${chosen && chosen.event === r.event}">
      <span class="grow"><span class="t s-${L.strokeOf(r.event)}">${r.event}</span></span>${medal(r.medal)}<span class="value num">${r.time}</span></button>`)}</div>`;
  }
  return html`<div class="card grid" role="group" aria-label="Personal bests: distance down, stroke across">
    <span aria-hidden="true"></span>${g.strokes.map((s) => html`<span class="sh s-${s.toLowerCase()}" aria-hidden="true">${s}</span>`)}
    ${g.rows.map((row, i) => html`<span class="dist" aria-hidden="true">${g.distances[i]}</span>${row.map((c) => c.pb
      ? html`<button class="cell${c.pb.time.length > 5 ? " long" : ""}" data-act="event" data-arg="${c.event}" aria-pressed="${!!chosen && chosen.event === c.event}" aria-label="${spokenEvent(c.event)}, ${c.pb.time}${c.pb.medal ? ", " + c.pb.medal + " medal" : ""}"><span>${c.pb.time}</span>${medal(c.pb.medal)}</button>`
      : html`<span class="cell empty" aria-hidden="true"></span>`)}`)}</div>`;
}

export function timesView(S, E, big) {
  const g = L.pbGrid(E, S.course, S.unofficial);
  const sw = L.swimmer(E);
  const medals = E.medalRes().length;
  const seg = html`<div class="seg" role="group" aria-label="Pool length">
    <button data-act="course" data-arg="SC" aria-pressed="${S.course === "SC"}">25m pool</button>
    <button data-act="course" data-arg="LC" aria-pressed="${S.course === "LC"}">50m pool</button></div>`;
  let h = html`${top("Times", sw)}${seg}`;
  if (!g.count) {
    h = html`${h}<div class="card"><p class="t">No times in a ${S.course === "LC" ? "50m" : "25m"} pool yet</p><p class="sub">They appear here after ${sw.first || "the swimmer"}’s first race in one.</p></div>`;
  } else {
    const chosen = g.all.find((r) => r.event === S.event) || L.latestPB(E, S.course, g.all);
    h = html`${h}<p class="small" aria-live="off">${g.count} ${g.count === 1 ? "PB" : "PBs"} · ${medals} ${medals === 1 ? "medal" : "medals"}${S.unofficial ? " · including unofficial swims" : ""}${g.rows.flat().some((c) => c.pb && c.pb.medal) ? html`<span class="legend"> · <span class="medal gold" aria-hidden="true"></span> dot = a medal with that time</span>` : ""}</p>
      <section aria-labelledby="pb-h"><h2 class="sr" id="pb-h">Personal bests</h2>${grid(g, chosen, big)}
      ${g.others.length && !big ? html`<div class="card list">${g.others.map((r) => html`<button class="row" data-act="event" data-arg="${r.event}" aria-pressed="${!!chosen && chosen.event === r.event}"><span class="grow t">${r.event}</span><span class="value num">${r.time}</span></button>`)}</div>` : ""}</section>
      ${chosen ? eventCard(E, chosen, S.unofficial) : ""}`;
  }
  h = html`${h}<section aria-labelledby="more-h"><h2 class="h" id="more-h">More</h2><div class="card list">
    <button class="row" data-go="racelog">${icon("list", null, "lead")}<span class="grow t">All races</span>${chev()}</button>
    <button class="row" data-go="qualifying">${icon("target", null, "lead")}<span class="grow t">Qualifying times</span>${chev()}</button>
    <button class="row" data-go="medals">${icon("medal", null, "lead")}<span class="grow t">Medals</span>${chev()}</button>
    <button class="toggle" role="switch" aria-checked="${S.unofficial}" data-act="unofficial"><span class="grow"><span class="t">Include unofficial swims</span><span class="sub">Club time trials and galas</span></span><span class="switch" aria-hidden="true"></span></button>
  </div></section>`;
  return h;
}
