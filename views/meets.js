// The Meets tab: the next race big, the rest one line each, past meets folded away.
import { html, icon } from "../ui.js";
import * as L from "../core/logic.js";
import { top, hero, status, chev, foot } from "./common.js";

export function meetRow(E, m) {
  const p = L.dateParts(E, m.date);
  return html`<button class="row mrow${m.off ? " off" : ""}" data-go="${m.route}">
    <span class="mdate"><b aria-hidden="true">${p.day}</b><span aria-hidden="true">${p.monthShort}</span><span class="sr">${L.weekdayLong(E, m.date)} ${p.day} ${p.monthLong}.</span></span>
    <span class="grow"><span class="t">${m.name}</span><span class="sub">${status(m.status)}</span></span>${chev()}</button>`;
}

export function meetsView(S, E) {
  const o = L.meetsOverview(E);
  const sw = L.swimmer(E);
  let h = top("Meets", sw);
  if (o.next) h = html`${h}${hero(E, o.next, o.nextStatus, true)}`;
  else h = html`${h}<div class="card"><p class="t">No race entered yet</p><p class="sub">When ${sw.first || "the swimmer"} is entered for a meet, it shows here with a countdown.</p></div>`;
  if (o.comingUp.length) {
    h = html`${h}<section aria-labelledby="up-h"><h2 class="h" id="up-h">${o.next ? "After that" : "Coming up"}</h2><div class="card list">${o.comingUp.map((m) => meetRow(E, m))}</div></section>`;
  }
  if (o.past.length) {
    h = html`${h}<section aria-labelledby="past-h"><h2 class="sr" id="past-h">Past meets</h2><div class="card list">
      <button class="disclose" data-act="past" aria-expanded="${S.pastOpen}" aria-controls="past-list"><span class="grow"><span class="t">Past meets</span><span class="sub">${o.pastSummary} this season</span></span>${chev()}</button>
      ${S.pastOpen ? html`<div id="past-list">${o.past.map((m) => meetRow(E, m))}<button class="row" data-go="season">${icon("medal", null, "lead")}<span class="grow"><span class="t">Season totals</span><span class="sub">Training, medals and spending</span></span>${chev()}</button></div>` : html`<div id="past-list" hidden></div>`}
    </div></section>`;
  }
  return html`${h}${foot(S.fresh)}`;
}
