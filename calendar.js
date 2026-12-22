// "Add to Calendar", opened in Safari by the Home Screen app. iOS only offers to add a calendar file's events in
// Safari itself: a Home Screen app that opens one is left on a blank page. The events come in the part of the address
// after "#", which is never sent to a server, and it's cleared from the address as soon as it's read.
import { calendarFile, unpackEvents } from "./core/ics.js";

const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
const day = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

const events = unpackEvents(location.hash.slice(1));
history.replaceState(null, "", location.pathname);
const main = document.getElementById("add");

if (!events.length) {
  main.append(el("p", "note", "There’s nothing to add here. Go back to Swim Squad and tap Calendar again."));
} else {
  const a = el("a", "btn", events.length === 1 ? "Add to Calendar" : `Add ${events.length} events to Calendar`);
  // A blob: link with no `download`. iPhone Safari ignores a tap on a data: calendar link, and `download` only saves the
  // file. Kept for the life of the page, so it can be tapped again.
  const file = new File([calendarFile(events)], "swim-squad.ics", { type: "text/calendar" });
  a.href = URL.createObjectURL(file);
  const list = el("ul", "card list");
  for (const e of events) {
    const li = el("li", "row"), body = el("span", "grow");
    body.append(el("span", "t", e.title), el("span", "sub", `${day(e.date)} · ${e.start}–${e.end}`));
    if (e.location) body.append(el("span", "sub", e.location));
    li.append(body);
    list.append(li);
  }
  main.append(a, el("p", "note", "Then go back to Swim Squad."), list);
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    const b = el("button", "btn quiet", "Send the calendar file instead");
    b.type = "button";
    b.addEventListener("click", () => navigator.share({ files: [file] }).catch(() => {}));
    main.append(el("p", "note", "Button not working? Send the file to Mail or Messages, then open it there."), b);
  }
}
