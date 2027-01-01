// "What people want": every expectation with what became of it, and what was typed and is not saved yet (RULE-DIS-01, RULE-DIS-03).
import { choice, field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { answerQuestion, askWords, explainAgain } from './dialogs.mjs';
import { packsAddress } from './places.mjs';
import {
  isFull,
  MOST,
  problemsOf,
  withAdded,
  withChange,
  withNext,
  withoutAdded,
  withoutRemoved,
  withRemoved,
} from './typed.mjs';
import { becameText, isInPack, isWaiting, openQuestion, STATUS } from './words.mjs';

const ON_A_PAGE = 50;
const ALL = 'all';
export const firstView = () => ({ filter: ALL, at: 0, isAdding: false });

const shownIn = ({ answer, ui }) =>
  answer.data.expectations.filter(({ status }) => ui.filter === ALL || status === ui.filter);

/** page: of expectations.mjs. isFixed: while the person has to choose after a conflict. */
export const listCard = (
  page,
) => html`<section class="card" data-card="list"><h2 id="list" tabindex="-1">What people want</h2>
  <div data-list>${listPart(page)}</div>${addPart(page)}</section>`;

function listPart(page) {
  const { answer, typed, ui } = page;
  const { count, expectations } = answer.data;
  const found = shownIn(page);
  if (ui.at >= found.length) ui.at = 0; // the list got shorter
  const shown = found.slice(ui.at, ui.at + ON_A_PAGE);
  const rows = [...typed.added.map((one) => newRow(one, page)), ...shown.map((one) => rowOf(one, page))];
  return html`${
    expectations.length > 0 &&
    html`<div class="row"><div class="filters">${choice({
      ...{ name: 'filter', label: 'Status', none: `All, ${expectations.length}`, value: ui.filter },
      options: Object.entries(STATUS).map(([id, [, word]]) => ({ id, name: `${word}, ${count[id]}` })),
    })}</div>${pager(page, found.length)}</div>`
  }${
    rows.length === 0
      ? html`<p class="muted above" data-none>${expectations.length > 0 ? 'None with this status.' : 'None yet.'}</p>`
      : html`<div class="scroll" tabindex="0" role="region" aria-labelledby="list"><table><thead><tr>${[
          'Id',
          'In everyday words',
          'Raised by',
          'Became',
          'Status',
        ].map(
          (name) => html`<th scope="col">${name}</th>`,
        )}<th scope="col"><span class="sr">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div>`
  }`;
}
const pager = ({ ui: { at } }, count) =>
  count > ON_A_PAGE &&
  html`<div class="row pager"><span class="small muted num" role="status" data-range>${at + 1} to ${Math.min(at + ON_A_PAGE, count)} of ${count}</span>
    <button type="button" data-turn="-1"${at === 0 && html` disabled`}>Earlier ones</button>
    <button type="button" data-turn="1"${at + ON_A_PAGE >= count && html` disabled`}>Later ones</button></div>`;

const NOT_SAVED = html`<span class="tag">Not saved yet</span>`;
const button = (action, id, words, name = id) =>
  html`<button type="button" class="quiet" data-${action}="${id}">${words}<span class="sr"> ${name}</span></button>`;

const newRow = (
  { key, text, raised_by: raised },
  { isFixed },
) => html`<tr data-added="${key}"><td>${NOT_SAVED}</td><td class="words" data-text>${text}</td>
  <td>${raised}</td><td></td><td class="oneline">${badge(...STATUS.draft)}</td><td class="act">${
    !isFixed &&
    html`${button('change-new', key, 'Change', 'the new one')}${button('drop-new', key, 'Remove', 'the new one')}`
  }</td></tr>`;

function rowOf(entry, { typed, isFixed, code, run }) {
  const { id, status, requirements, can } = entry;
  const isRemoved = id in typed.removed;
  const words = typed.changed[id] ?? entry;
  const open = openQuestion(entry);
  return html`<tr data-entry="${id}"><td class="mono">${id}</td><td class="words"><div data-text>${words.text}</div>${
    (isRemoved || id in typed.changed) && NOT_SAVED
  }${notesOf(entry)}</td><td>${words.raised_by}</td><td>${
    requirements.length === 0
      ? html`<span class="muted">Nothing yet</span>`
      : requirements.map((link) => html`<div>${becamePart(link, id, packsAddress(code, run))}</div>`)
  }</td><td class="oneline">${badge(...STATUS[status])}</td><td class="act">${
    !isFixed &&
    (isRemoved
      ? html`<span class="small muted">Removed with the next save.</span> ${button('keep', id, 'Keep it')}`
      : html`${open && can.explain.ok && button('answer', id, 'Answer', `the question about ${id}`)}${
          can.change.ok && html`${button('change', id, 'Change')}${button('remove', id, 'Remove')}`
        }${!open && can.explain.ok && !isWaiting(entry) && button('again', id, 'Explain it again')}`)
  }</td></tr>`;
}
/** To its card while it waits, and to the packs once it counts. */
function becamePart(link, id, packs) {
  const words = becameText(link);
  if (link.waits) return button('card', id, words, 'on its card');
  return isInPack(link) ? html`<a href="${packs}">${words}</a>` : words;
}
/** What was said about it since, and why something of it was declined. */
const notesOf = ({ answers, requirements }) =>
  html`${answers.map(({ question, answer }) =>
    question === ''
      ? html`<p class="small muted" data-explained>Explained again: "${answer}"</p>`
      : answer === ''
        ? html`<p class="small" data-open><b>Question: ${question}</b></p>`
        : html`<p class="small muted">${question} "${answer}"</p>`,
  )}${requirements
    .filter(({ requirement }) => requirement.state === 'declined' && requirement.reason)
    .map(
      ({ requirement }) =>
        html`<p class="small" data-declined>${requirement.id} was declined: ${requirement.reason}</p>`,
    )}`;

/** While nothing can be saved, only what was typed already can be typed on. */
const addPart = ({ answer, typed, isFixed }) =>
  !isFixed &&
  (answer.can.save.ok || typed.next.text !== '') &&
  html`<div class="under">${field({
    ...{ name: 'wish', label: 'Add another one', type: 'lines', value: typed.next.text, autocomplete: 'off' },
    hint: 'One wish in each entry. For example: managers should be able to approve on their phone.',
  })}${field({
    ...{ name: 'raised', label: 'Raised by', value: typed.next.raised_by, autocomplete: 'off' },
    hint: 'A name. This person does not need an account.',
  })}<button type="button" data-add>Add</button></div>`;

/**
 * work: of expectations.mjs. form: of startForm. changed(typed): what was typed is another one now. isBusy(): it is being sent.
 */
export function startList(view, work, { form, changed, isBusy }) {
  const { page } = work;
  const place = view.querySelector('[data-list]');
  const fill = (focus) => {
    show(place, html`${listPart(page)}`);
    if (focus) (place.querySelector(focus) ?? view.querySelector('#list')).focus();
  };
  const edit = (typed, focus) => {
    changed(typed);
    fill(focus);
  };
  const savedOf = (id) => page.answer.data.expectations.find((one) => one.id === id);
  /** The server takes at most 40 of each kind in one save. */
  const isTooMany = (kind, id) => {
    const isOne = isFull(page.typed, kind) && !(id in page.typed[kind]);
    if (isOne) say(`Save first. One save takes up to ${MOST}.`);
    return isOne;
  };
  const acts = {
    card: (id) => document.getElementById(`card-${id}`).focus(),
    answer: (id) => answerQuestion(work, id),
    again: (id) => explainAgain(work, id),
    async change(id) {
      if (isTooMany('changed', id)) return;
      const words = await askWords(work, id, id, page.typed.changed[id] ?? savedOf(id));
      if (words && place.isConnected) edit(withChange(page.typed, savedOf(id), words), `[data-change="${id}"]`);
    },
    remove: (id) => isTooMany('removed', id) || edit(withRemoved(page.typed, savedOf(id)), `[data-keep="${id}"]`),
    keep: (id) => edit(withoutRemoved(page.typed, id), `[data-remove="${id}"]`),
    async changeNew(key) {
      const words = await askWords(
        work,
        key,
        'the new expectation',
        page.typed.added.find((one) => one.key === key),
      );
      if (words && place.isConnected) edit(withAdded(page.typed, key, words), `[data-change-new="${key}"]`);
    },
    dropNew: (key) => edit(withoutAdded(page.typed, key), '#list'),
    turn(by) {
      page.ui.at += Number(by) * ON_A_PAGE;
      fill(`[data-turn="${by}"]:not(:disabled)`);
    },
  };
  place.onclick = ({ target }) => {
    const data = target.closest('button')?.dataset;
    const name = data && Object.keys(acts).find((one) => one in data);
    if (name && !isBusy()) acts[name](data[name]);
  };
  place.onchange = ({ target }) => {
    if (target.name !== 'filter') return;
    Object.assign(page.ui, { filter: target.value || ALL, at: 0 });
    fill('#filter');
  };

  const wish = view.querySelector('[name=wish]');
  if (!wish) return;
  const raised = view.querySelector('[name=raised]');
  const typing = () => changed({ ...page.typed, next: { text: wish.value, raised_by: raised.value } });
  wish.oninput = typing;
  raised.oninput = typing;
  const add = () => {
    if (isBusy()) return;
    const { text, raised_by: nobody } = problemsOf(page.typed.next);
    if (text || nobody) return form.markAll({ ...(text && { wish: text }), ...(nobody && { raised: nobody }) });
    if (isTooMany('added')) return;
    edit(withNext(page.typed, page.name));
    wish.value = page.typed.next.text;
    raised.value = page.typed.next.raised_by;
    say('Added. Save it, then translate it.');
    wish.focus();
  };
  view.querySelector('[data-add]').onclick = add;
  raised.onkeydown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault(); // Enter would save
    add();
  };
}
