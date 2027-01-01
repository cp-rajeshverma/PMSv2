// The table of volumes and its five years. The server calculates, the page shows what it says (AD-3, RULE-VIS-09).
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { listOf, numberOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { isFixed } from './canvas.mjs';
import { apiOf } from './places.mjs';
import {
  differencesOf,
  figureOf,
  growthOf,
  isOfVolumes,
  MOST_ROWS,
  newRow,
  problemOfFigure,
  problemOfGrowth,
  problemOfLine,
  rowField,
} from './typed.mjs';

const WAIT = 300; // milliseconds after the last key, before the five years are asked for
/** name: [the column, what a screen reader says for a field in it]. */
const COLUMNS = {
  what: ['What', 'What'],
  who: ['Who or which', 'Who or which'],
  normal: ['Normal, first year', 'Normal in the first year'],
  busiest: ['Busiest', 'Busiest'],
  when: ['When is it busiest', 'When is it busiest'],
};
const NUMBERS = ['normal', 'busiest'];
const WIDTHS = { what: ' wider', who: ' wide', when: ' wide' };
const problemOf = (name, text) => (NUMBERS.includes(name) ? problemOfFigure(text) : problemOfLine(text));

export function volumeCard(canvas, below) {
  const fixed = isFixed(canvas);
  return html`<section class="card"><h2>Put your figures into the table</h2>
    <p class="muted above">Rough figures are fine. Leave a row empty when it does not apply. SIA uses the figures exactly as you type them.</p>
    <div data-rows>${tableOf(canvas)}</div>
    <div class="field under"><label for="growth">Growth in a year, in %</label>
      <input id="growth" name="growth" value="${canvas.values.growth}" inputmode="numeric" autocomplete="off" class="short${fixed && ' fixed'}"${fixed && html` readonly`} aria-describedby="growth-hint">
      <span class="hint" id="growth-hint">One whole number for all rows, from 0 to 500.</span></div>
    <p class="small" role="status" data-below>${belowText(canvas)}</p>
    <div data-five></div><p class="small muted under" role="status" data-five-line></p>${below()}</section>`;
}

function tableOf(canvas) {
  const { rows } = canvas.values;
  const fixed = isFixed(canvas);
  return html`${
    rows.length === 0
      ? html`<p class="muted above">The table has no rows.</p>`
      : html`<div class="scroll" tabindex="0" role="region" aria-label="Volumes"><table>
    <thead><tr><th scope="col">Id</th>${Object.values(COLUMNS).map(([label]) => html`<th scope="col">${label}</th>`)}${
      !fixed && html`<th scope="col"><span class="sr">Actions</span></th>`
    }</tr></thead><tbody>${rows.map((row, index) => rowOf(row, index, { rows, fixed }))}</tbody></table></div>`
  }${!fixed && addButton(rows)}`;
}
const addButton = ({ length }) =>
  html`<div class="row under"><button type="button" data-add${length >= MOST_ROWS && html` disabled`}>Add a row</button>${
    length >= MOST_ROWS && html`<span class="small muted">The table has ${MOST_ROWS} rows, which is the most.</span>`
  }</div>`;
/** VOL-08, or "new row 1" until the save gives it a number. */
const nameOf = (row, rows) => row.id ?? `new row ${rows.filter(({ id }) => id === null).indexOf(row) + 1}`;

const rowOf = (row, index, { rows, fixed }) => {
  const name = nameOf(row, rows);
  return html`<tr><td class="mono">${row.id ?? html`<span class="muted">New</span>`}</td>${Object.entries(COLUMNS).map(
    ([column, [, label]]) => {
      const id = rowField(column, index);
      const isNumber = NUMBERS.includes(column);
      return html`<td><div class="field${WIDTHS[column]}"><input id="${id}" name="${id}" value="${row[column]}" autocomplete="off"${
        isNumber && html` inputmode="numeric"`
      } class="${fixed && 'fixed'}"${fixed && html` readonly`} aria-label="${label}, ${name}" aria-describedby="${id}-hint"><span class="hint" id="${id}-hint"></span></div></td>`;
    },
  )}${
    !fixed &&
    html`<td class="act"><button type="button" class="quiet" data-remove="${index}">Remove<span class="sr"> ${name}</span></button></td>`
  }</tr>`;
};

/** It can be right, so it is only said. */
function belowText({ values: { rows } }) {
  const names = rows
    .filter(({ normal, busiest }) => {
      const [usual, most] = [figureOf(normal), figureOf(busiest)];
      return typeof usual === 'number' && typeof most === 'number' && most < usual;
    })
    .map((row) => nameOf(row, rows));
  if (names.length === 0) return '';
  return `The busiest figure of ${listOf(names)} is below the normal one. You can save it like this.`;
}

/** work: see questions.mjs. */
export function startVolumes(view, { canvas, form, changed, isBusy }) {
  const place = view.querySelector('[data-rows]');
  const growth = view.querySelector('#growth');
  const { values } = canvas;
  const years = startFiveYears(view, canvas);
  const markWrong = (input) => {
    if (input === growth) return form.mark('growth', problemOfGrowth(values.growth));
    const [name, index] = input.name.split('-');
    form.mark(input.name, problemOf(name, values.rows[index][name]));
  };
  const markAllWrong = () => {
    for (const input of place.querySelectorAll('input:not(.fixed)')) markWrong(input);
  };
  const tell = () => {
    const line = view.querySelector('[data-below]');
    const text = belowText(canvas);
    if (line.textContent !== text) line.textContent = text; // a screen reader reads every change
    changed();
  };
  place.addEventListener('input', ({ target }) => {
    const [name, index] = target.name.split('-');
    values.rows[index][name] = target.value;
    tell();
    if (['what', 'normal'].includes(name)) years.ask(); // nothing else changes them
  });
  growth.oninput = () => {
    values.growth = growth.value;
    tell();
    years.ask();
  };
  // Not with every key: "1," is on the way to "1,200".
  place.addEventListener('change', ({ target }) => markWrong(target));
  growth.onchange = () => markWrong(growth);
  /** focus: a selector in the new table. */
  const showRows = (focus) => {
    show(place, html`${tableOf(canvas)}`);
    markAllWrong();
    tell();
    years.ask(0);
    place.querySelector(focus)?.focus();
  };
  place.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (!button || isBusy()) return;
    if (button.dataset.add !== undefined) {
      values.rows.push(newRow());
      showRows(`#${rowField('what', values.rows.length - 1)}`);
    } else {
      const index = Number(button.dataset.remove);
      values.rows.splice(index, 1);
      const next = Math.min(index, values.rows.length - 1);
      showRows(next < 0 ? '[data-add]' : `[data-remove="${next}"]`);
    }
  });
  if (isFixed(canvas)) return;
  markAllWrong();
  markWrong(growth);
}

/* ---- Five years ---- */
const NONE = 'The five years appear once a row has a normal figure.';
const NO_GROWTH = 'The five years appear once the growth is a whole number from 0 to 500.';
const NOT_NOW = 'The five years cannot be calculated at the moment. You can go on typing, and save.';

/** Gives { ask(wait) }. A late answer to earlier figures counts no more. */
function startFiveYears(view, canvas) {
  const place = view.querySelector('[data-five]');
  const line = view.querySelector('[data-five-line]');
  const { values, saved, data } = canvas;
  let timer;
  let latest = 0;
  const say = (text) => {
    if (line.textContent !== text) line.textContent = text;
  };
  const hide = (text) => {
    place.removeAttribute('aria-busy');
    show(place, html``);
    say(text);
  };
  /** rows: of now, each with its five years. */
  const showYears = (rows, growth) => {
    place.removeAttribute('aria-busy');
    say('');
    show(place, yearsOf(rows, growth));
  };
  const ask = (wait = WAIT) => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    const growth = growthOf(values.growth);
    // A wrong figure is said at its field. The other rows still have their five years.
    const rows = values.rows
      .map((row) => ({ name: row.what.trim() || nameOf(row, values.rows), figure: figureOf(row.normal) }))
      .filter(({ figure }) => typeof figure === 'number');
    if (rows.length === 0) return hide(NONE);
    if (growth === undefined) return hide(NO_GROWTH);
    place.setAttribute('aria-busy', 'true');
    timer = setTimeout(async () => {
      // Nobody is interrupted while typing, so this never asks to sign in.
      const address = `${apiOf(canvas.code, canvas.run)}/five-years`;
      const body = { growth, figures: rows.map(({ figure }) => figure) };
      const answer = await askOnce(address, body).catch(() => undefined);
      if (mine !== latest || !place.isConnected) return;
      if (!answer) return hide(NOT_NOW);
      showYears(
        rows.map(({ name }, index) => ({ name, years: answer.data.rows[index] })),
        growth,
      );
    }, wait);
  };
  if (differencesOf(values, saved).some(isOfVolumes)) ask(0);
  else {
    const rows = data.volumes.filter(({ five_years: years }) => years !== null);
    if (rows.length === 0) hide(NONE);
    else
      showYears(
        rows.map(({ id, what, five_years: years }) => ({ name: what || id, years })),
        data.growth,
      );
  }
  return { ask };
}

const YEARS = [1, 2, 3, 4, 5];
const yearsOf = (rows, growth) => html`<h2 class="under above">Five years at ${growth}% a year</h2>
  <div class="scroll" tabindex="0" role="region" aria-label="Five years"><table>
    <thead><tr><th scope="col">What</th>${YEARS.map((year) => html`<th scope="col">Year ${year}</th>`)}</tr></thead>
    <tbody>${rows.map(
      ({ name, years }) =>
        html`<tr><th scope="row">${name}</th>${years.map((figure) => html`<td class="num">${numberOf(figure)}</td>`)}</tr>`,
    )}</tbody></table></div>`;
