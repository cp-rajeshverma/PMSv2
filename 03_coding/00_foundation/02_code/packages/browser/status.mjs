// How a status looks: colour, symbol and word together. One list for both applications (EXPERIENCE.md, status vocabulary).
import { html } from './html.mjs';

/** As the API names it: [word, symbol, class of the theme]. */
const STATUS = {
  draft: ['Draft', '✎', 'warn'],
  in_review: ['In review', '◔', 'info'],
  approved: ['Approved', '✓', 'ok'],
  archived: ['Archived', '▣', ''],
  // Of a run
  active: ['Active', '●', 'ok'],
  inactive: ['Inactive', '○', ''],
  // Of a chunk
  not_started: ['Not started', '○', ''],
  validated: ['Validated', '✓', 'ok'],
  rework: ['Rework', '↺', 'bad'],
  needs_regeneration: ['Needs regeneration', '⟳', 'bad'],
  // Of a check
  passed: ['Passed', '✓', 'ok'],
  blocking: ['Blocking', '✕', 'bad'],
};
export const statusName = (status) => STATUS[status][0];
export function badge(status) {
  const [word, symbol, colour] = STATUS[status];
  return html`<span class="badge ${colour}"><span aria-hidden="true">${symbol}</span>${word}</span>`;
}
