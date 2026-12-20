// First run (or after "Forget"): what this is, and the two ways to bring the data in.
import { html, icon } from "../ui.js";
import { dataForm } from "./panels.js";

export function setupView(S) {
  return html`<main id="main" class="setup stack">
    <img class="logo" src="./icons/icon-192.png" alt="" width="72" height="72">
    <h1 id="page-title" tabindex="-1">Swim Squad</h1>
    <p class="sub">Training, meets and times for your swimmer, in one place. Connect the swim data to start: it stays on this phone.</p>
    ${S.error ? html`<div class="banner crit" role="alert">${icon("stop")}<span>${S.error}</span></div>` : ""}
    ${S.isIOS && !S.standalone ? html`<div class="banner info">${icon("share")}<span><b>First, add it to your Home Screen.</b> In Safari, tap Share, then Add to Home Screen, and open it from there. The Home Screen app keeps its own copy of the data.</span></div>` : ""}
    ${dataForm(S, 2)}
    ${S.demoAvailable ? html`<button class="btn quiet" data-act="demo">Try it with sample data</button>` : ""}
    <p class="note">Nothing is sent anywhere except the request to GitHub, made directly from this phone.</p>
  </main>`;
}
