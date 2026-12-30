// AD-9, RULE-VIS-04: nothing is overwritten without a word. The page says who saved and which answers differ, and the person
// chooses. Also for text that comes back after somebody else has saved.
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { keep } from './canvas.mjs';
import { listOf } from './places.mjs';
import { namesOf, valuesOf } from './typed.mjs';

const startsLarge = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function conflictCard({ data, can, saved, values, differs, message }) {
  const [first, ...others] = (message ?? whySaved(data)).split(/(?<=\.) /);
  const names = namesOf(differs);
  const isOne = names.length === 1 && names[0] !== 'the volumes';
  return html`<section class="card" aria-labelledby="differs">
    <div class="note warn" role="alert"><div><b>${first}</b> ${others.join(' ')} ${startsLarge(listOf(names))} ${isOne ? 'differs' : 'differ'}. Your text is still here.</div></div>
    <h2 id="differs">What differs</h2>
    <div class="scroll" tabindex="0" role="region" aria-labelledby="differs" data-differs><table>
      <thead><tr><th scope="col">Answer</th><th scope="col">Saved</th><th scope="col">Your text</th></tr></thead>
      <tbody>${differs.map((key) => rowOf(key, { data, saved, values }))}</tbody></table></div>
    <div class="row under"><button type="button" data-use-saved>Use the saved version</button>
      ${can.save.ok && html`<button type="button" class="primary" data-keep-mine>Keep my text</button>`}</div>
    ${!can.save.ok && html`<p class="small muted under">${can.save.why} Your text stays in this browser for 7 days.</p>`}</section>`;
}
/** Text from the store, after a reload. */
const whySaved = ({ saved, revision }) =>
  saved
    ? `${saved.by} saved the answers in ${revision}, ${timeOf(saved.at)}, after you began.`
    : 'The answers that you began with are not there any more.';

function rowOf(key, { data, saved, values }) {
  const [label, one, other] = partOf(key, { data, saved, values });
  return html`<tr><th scope="row">${label}</th><td>${one || wordOf('Empty')}</td><td>${other || wordOf('Empty')}</td></tr>`;
}
const answerText = (one) => (one?.does_not_apply ? 'Does not apply' : one?.text);
const wordOf = (text) => html`<span class="muted">${text}</span>`;
const REMOVED = wordOf('Removed');
const NOT_THERE = wordOf('Not there');

/** What it is, the saved one and the one of this person. */
function partOf(key, { data, saved, values }) {
  if (key === 'growth') return ['Growth in a year, in %', saved.growth, values.growth];
  if (key in saved.answers) {
    const { text } = data.steps.flatMap(({ questions }) => questions).find(({ id }) => id === key);
    return [`${key} ${text}`, answerText(saved.answers[key]), answerText(values.answers[key])];
  }
  if (key in saved.later) {
    const { question } = data.later.find(({ id }) => id === key);
    const { removed, text } = values.later[key];
    return [`${key} ${question}`, saved.later[key].text, removed ? REMOVED : text];
  }
  const [one, other] = [saved, values].map(({ rows }) => rows.find((row) => row.key === key));
  const { id, what } = one ?? other;
  return [`${id ?? 'New row'} ${what}`, ...differentCells(one, other)];
}
const COLUMNS = { what: 'What', who: 'Who or which', normal: 'Normal', busiest: 'Busiest', when: 'When is it busiest' };
/** Only the cells that differ, because the others say nothing. */
function differentCells(one, other) {
  const names = Object.keys(COLUMNS).filter((name) =>
    one && other ? one[name] !== other[name] : (one ?? other)[name],
  );
  const cells = (row) => {
    if (row) return names.map((name) => `${COLUMNS[name]}: ${row[name] || 'empty'}`).join('\n');
    return other?.id === null ? NOT_THERE : REMOVED;
  };
  return [cells(one), cells(other)];
}

/** showNext(canvas): shows the same place with other answers. */
export function startConflict(view, canvas, showNext) {
  if (!canvas.differs) return;
  const { data, text } = canvas;
  const saved = valuesOf(data);
  const chosen = { ...canvas, differs: undefined, message: undefined };
  view.querySelector('[data-use-saved]').onclick = () => {
    text.drop();
    showNext({ ...chosen, values: saved });
  };
  const mine = view.querySelector('[data-keep-mine]');
  if (!mine) return;
  mine.onclick = () => {
    keep(chosen);
    showNext(chosen);
  };
}
