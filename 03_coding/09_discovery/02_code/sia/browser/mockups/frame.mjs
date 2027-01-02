// The frame with a mockup. It has no script and an origin of its own, so the page sees nothing of it: not whether it worked, and not how high it
// is. That is why "Show it again" always stands beside it.
import { html, show } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { journeyAddress } from '../places.mjs';
import { frameAddress } from './values.mjs';

/** Chosen once for all mockups, until SIA is opened again. */
let isWide = true;
/** Looks after the theme for the mockup that is shown. There is only one at a time. */
let look;
const lookNow = () => {
  const { theme, palette } = document.documentElement.dataset;
  return { theme, palette };
};

/** The buttons above a mockup. */
const buttons = () => html`<div class="row above"><span class="seg" role="group" aria-label="Width">
    <button type="button" data-width="wide" aria-pressed="${String(isWide)}">Wide</button><button type="button" data-width="phone" aria-pressed="${String(!isWide)}">Phone</button></span>
    <button type="button" class="quiet" data-show-again>Show it again</button></div>`;
/** "sandbox" without a value allows nothing. The server sends the same with the page itself, which holds without the frame too. */
const frameOf = (place, name, shown) =>
  html`<iframe sandbox title="Mockup: ${name}" src="${frameAddress(place, lookNow(), shown)}"></iframe>`;

/** place: { code, run, screen }. name: of the screen. shown: of shownMockup, saved or preview. */
export const mockupPart = (place, name, shown) => html`<div data-mockup="${place.screen}">${buttons()}
  <button type="button" class="quiet" data-skip>Skip the mockup</button>
  <p class="small muted">Mockup with invented data. Nothing is saved or sent.</p>
  <div class="mockup${!isWide && ' phone'}" data-frame>${frameOf(place, name, shown)}</div><span data-behind tabindex="-1" class="sr">End of the mockup</span></div>`;

/** Where the actions lead: no link works inside of the mockup. actions: of leadsToText. */
export const leadsPart = ({ code, run }, actions) =>
  actions.length > 0 &&
  html`<h3 class="above">Where the actions lead</h3><ul class="list" data-leads-to>${actions.map(
    ({ action, screen, words }) =>
      html`<li>${action}: ${screen === null ? words : html`<a href="${journeyAddress(code, run, screen)}">${words}</a>`}</li>`,
  )}</ul>`;

/** view: with one mockupPart in it. The same values as for it. */
export function startMockup(view, place, name, shown) {
  const part = view.querySelector('[data-mockup]');
  if (!part) return;
  const frame = part.querySelector('[data-frame]');
  /** Always a new frame: another address in the same one would be a step for the button "Back" of the browser. */
  const again = () => show(frame, frameOf(place, name, shown));
  part.querySelector('[data-show-again]').onclick = again;
  part.querySelector('[data-skip]').onclick = () => part.querySelector('[data-behind]').focus();
  for (const button of part.querySelectorAll('[data-width]'))
    button.onclick = () => {
      isWide = button.dataset.width === 'wide';
      frame.classList.toggle('phone', !isWide);
      for (const one of part.querySelectorAll('[data-width]')) one.setAttribute('aria-pressed', String(one === button));
    };
  look?.disconnect();
  look = new MutationObserver(() => {
    if (part.isConnected) again();
    else look.disconnect();
  });
  look.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-palette'] });
}
