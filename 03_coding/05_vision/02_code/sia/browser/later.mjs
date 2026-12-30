// The answers to questions that came back from an assistant. They can be corrected and removed at the end of the questions.
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { isFixed } from './canvas.mjs';
import { problemOfLater } from './typed.mjs';

const listOf = (canvas) =>
  canvas.data.later.map((one) => html`<div data-later="${one.id}">${itemOf(canvas, one)}</div>`);

function itemOf(canvas, { id, section, question }) {
  const { text, removed } = canvas.values.later[id];
  const fixed = isFixed(canvas);
  if (removed)
    return html`<p><b>${question}</b></p><div class="row above"><span class="muted">Your answer is removed with the next save.</span>${
      !fixed &&
      html` <button type="button" class="quiet" data-bring-back="${id}">Keep it<span class="sr"> ${id}</span></button>`
    }</div>`;
  return html`${field({
    ...{ name: id, label: question, type: 'lines', value: text, autocomplete: 'off', isFixed: fixed },
    hint: [id, sectionOf(section)].filter(Boolean).join(', '),
  })}${!fixed && html`<p class="above"><button type="button" class="quiet danger" data-remove-later="${id}">Remove<span class="sr"> ${id}</span></button></p>`}`;
}
/** §2 also stands for "no section", see the design. So it is not shown. */
export const sectionOf = (section) => (section === '2' ? '' : `§${section}`);

export const laterCard = (canvas, below) => html`<section class="card"><h2>Answered later</h2>
  <p class="muted above">These questions came back when you asked what is missing. Your answers go into the next prompt.</p>
  <div data-laters>${listOf(canvas)}</div>${below()}</section>`;

export function startLater(view, { canvas, form, changed, isBusy }) {
  const place = view.querySelector('[data-laters]');
  const { later } = canvas.values;
  place.oninput = ({ target }) => {
    later[target.name].text = target.value;
    changed();
  };
  place.onchange = ({ target }) => form.mark(target.name, problemOfLater(later[target.name]));
  place.onclick = ({ target }) => {
    const { removeLater, bringBack } = target.closest('button')?.dataset ?? {};
    const id = removeLater ?? bringBack;
    if (!id || isBusy()) return;
    later[id].removed = removeLater !== undefined;
    changed();
    const item = place.querySelector(`[data-later="${id}"]`);
    show(
      item,
      html`${itemOf(
        canvas,
        canvas.data.later.find((one) => one.id === id),
      )}`,
    );
    item.querySelector('button').focus();
  };
}
