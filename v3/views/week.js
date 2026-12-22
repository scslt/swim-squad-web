// The Week tab: what's on, day by day, with the next race and anything to do at the top.
import { html, icon } from "../ui.js";
import * as L from "../core/logic.js";
import { top, line, todo, hero, raceCard, chev, foot } from "./common.js";

export function weekView(S, E, ticks) {
  const w = L.week(E, L.addDays(E, E.todayIso, S.week * 7));
  const sw = L.swimmer(E);
  const titled = w.title !== w.range;
  const spoken = (titled ? w.title + ", " : "") + w.range;
  const nav = html`<div class="weeknav" role="group" aria-label="Week">
    <button class="fab" data-act="week" data-arg="-1" aria-label="Previous week">${icon("back")}</button>
    <button class="range" data-go="weeks"><span class="grow" aria-hidden="true"><span class="l1">${titled ? w.title : S.week > 0 ? `In ${S.week} weeks` : `${-S.week} weeks ago`}</span><span class="sub">${L.weekRangeShort(E, w.monday)}</span></span>${icon("down")}<span class="sr">${spoken}. Jump to a week</span></button>
    <button class="fab" data-act="week" data-arg="1" aria-label="Next week">${icon("next")}</button></div>`;
  // Back to this week sits up in the title row, away from the arrows, so the arrows never move under a thumb.
  // On this week it's there but hidden, so the row is the same height either way and nothing below it moves.
  const today = w.isThisWeek ? html`<span class="pillbtn today ghost" aria-hidden="true">${icon("back")}This week</span>`
    : html`<button class="pillbtn today" data-act="week" data-arg="home" aria-label="Back to this week">${icon("back")}This week</button>`;

  const lead = [];
  if (w.isThisWeek && S.expiry) lead.push(html`<button class="banner warn tap" data-go="data">${icon("warn")}<span class="grow">${S.expiry.text}</span>${chev()}</button>`);
  if (w.isThisWeek) {
    const soon = L.raceSoon(E, S.nowMin);
    const nx = soon || L.nextRace(E);
    if (soon) lead.push(raceCard(E, soon));
    else if (nx) lead.push(hero(E, nx, L.statusOf(E, nx.meet)));
    const list = L.todos(E, ticks), done = L.doneTodos(E, ticks);
    if (list.length || done.length) {
      const shown = list.slice(0, 3);
      const more = list.length > 3 ? `All ${list.length} to-dos` : done.length ? `Done · ${done.length}` : "";
      lead.push(html`<section aria-labelledby="todo-h"><h2 class="h" id="todo-h">To do${list.length > 3 ? html`<span class="aside">${list.length}</span>` : ""}</h2>
        <div class="card list">${shown.map((t) => todo(t))}${!list.length ? html`<div class="row"><span class="grow sub">All done for now</span></div>` : ""}${more ? html`<button class="row more-row" data-go="todos"><span class="grow">${more}</span>${chev()}</button>` : ""}</div></section>`);
    }
  }

  // This week starts at today: the days already gone fold into one line above it.
  const gone = w.isThisWeek ? w.days.filter((d) => E.days(d.date) < 0) : [];
  const foldPast = gone.length > 0 && !S.pastDays;
  const pastRow = gone.length ? html`<button class="day past-toggle" data-act="past-days" aria-expanded="${!foldPast}">
      <span class="grow">${foldPast ? `${gone[0].wd}${gone.length > 1 ? "–" + gone[gone.length - 1].wd : ""} · ${gone.length === 1 ? "1 earlier day" : gone.length + " earlier days"}` : "Hide earlier days"}</span>${icon("down", null, "chev")}</button>` : "";
  const days = w.days.filter((d) => !foldPast || E.days(d.date) >= 0).map((d) => {
    const p = L.dateParts(E, d.date);
    const label = `${L.weekdayLong(E, d.date)} ${d.day} ${p.monthLong}${d.isToday ? ", today" : ""}`;
    const past = E.days(d.date) < 0;
    return html`<div class="day${d.isToday ? " today" : ""}${past ? " past" : ""}${d.lines.length ? "" : " empty"}" id="d-${d.date}">
      <h3 class="date"><span class="wd" aria-hidden="true">${d.wd}</span><span class="dn" aria-hidden="true">${d.day}</span><span class="sr">${label}</span></h3>
      <div class="items">${d.lines.length ? d.lines.map(line) : html`<div class="free">Nothing on</div>`}</div></div>`;
  });

  return html`${top("Week", sw, today)}${nav}${lead}
    <section aria-labelledby="days-h"><h2 class="sr" id="days-h">${spoken}</h2><div class="card days" id="days">${pastRow}${days}</div></section>
    ${foot(S.fresh)}`;
}
