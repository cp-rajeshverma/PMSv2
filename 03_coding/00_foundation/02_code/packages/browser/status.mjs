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
  // Of a part that a person fills in
  in_progress: ['In progress', '◐', 'warn'],
  completed: ['Completed', '✓', 'ok'],
  // Of a check
  passed: ['Passed', '✓', 'ok'],
  warning: ['Warning', '◆', 'warn'],
  blocking: ['Blocking', '✕', 'bad'],
};
export const statusName = (status) => STATUS[status][0];
/** text: instead of the word, when it says more, for example "2 of 3". */
export function badge(status, text) {
  const [word, symbol, colour] = STATUS[status];
  return html`<span class="badge ${colour}"><span aria-hidden="true">${symbol}</span>${text ?? word}</span>`;
}
