// A short message about something that went well, or that runs. It disappears after 5 seconds, so it is no error.
import { html, show } from './html.mjs';

const SECONDS = 5;
let timer;

export const messagePlace = html`<div role="status" id="message"></div>`;

export function say(text) {
  const place = document.querySelector('#message');
  if (!place) return; // the page is covered, and nothing of its person may be shown any more
  show(place, html`<div class="toast">${text}</div>`);
  clearTimeout(timer);
  timer = setTimeout(() => show(place, html``), SECONDS * 1000);
}

/** Opens another address of this application from the beginning. The next page says the message, once. */
export function openWith(message, address) {
  history.replaceState({ ...history.state, message }, '', address);
  location.reload();
}

/** The message that the page before left, or undefined. */
export function takeMessage() {
  const { message, ...state } = history.state ?? {};
  if (message) history.replaceState(state, '');
  return message;
}
