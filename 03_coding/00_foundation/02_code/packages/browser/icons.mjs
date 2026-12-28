import { html } from './html.mjs';

const PATHS = {
  menu: html`<path d="M3 5h12M3 9h12M3 13h12"/>`,
  theme: html`<circle cx="9" cy="9" r="6.2"/><path d="M9 2.8a6.2 6.2 0 0 1 0 12.4z" fill="currentColor"/>`,
  palette: html`<path d="M9 2.5a6.5 6.5 0 1 0 0 13c1.2 0 1.6-.8 1.3-1.7-.4-1.2.3-2.1 1.5-2.1h1.7c1.2 0 2-.9 2-2.2C15.5 5.4 12.6 2.5 9 2.5z"/><path d="M6 8.5h.01M8 5.7h.01M11.3 6h.01"/>`,
  person: html`<circle cx="9" cy="6" r="3"/><path d="M3.2 15.5c.6-3 2.9-4.5 5.8-4.5s5.2 1.5 5.8 4.5"/>`,
};
export const icon = (name) => html`<svg class="ic" viewBox="0 0 18 18" aria-hidden="true">${PATHS[name]}</svg>`;
