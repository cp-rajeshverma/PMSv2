// What the pages of packs and of templates have in common: drafts with their mistakes, two texts side by side, reasons, and
// the earlier revisions.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field, noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';

export const button = (name, value, label, about, look = '') =>
  html`<button type="button" class="quiet ${look}" data-${name}="${value}">${label}<span class="sr"> ${about}</span></button>`;
/** columns: the last one can be undefined, for the actions. */
export const table = (label, columns, rows) =>
  html`<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table>
    <thead><tr>${columns.map((name) => html`<th scope="col">${name ?? html`<span class="sr">Actions</span>`}</th>`)}</tr></thead>
    <tbody>${rows}</tbody></table></div>`;
export const alertOf = (problem) => problem && html`<div role="alert" data-problem>${noticeOf(problem)}</div>`;
/** The state of a page for somebody who may not see it. */
export const noAccess = (title, text, address, label) =>
  html`<div class="state"><h2>${title}</h2><p>${text}</p>${address && html`<a class="btn" href="${address}">${label}</a>`}</div>`;

/** One request that is sent again with the same key while nobody knows whether it has arrived (S03-5). */
export function onceSender() {
  let key;
  return async (address, body) => {
    key ??= crypto.randomUUID();
    try {
      const answer = await ask(address, body, 'POST', { 'request-key': key });
      key = undefined;
      return answer;
    } catch (error) {
      if (error.status !== 0 && error.status < 500) key = undefined;
      throw error;
    }
  };
}

/**
 * A dialog with one request. Gives { answer }, { problem } when somebody else changed something meanwhile, so the page has to
 * be read again, or undefined when it was closed. given: for openDialog. work(values): sends it.
 */
export async function askInDialog(given, work) {
  let result;
  const isDone = await openDialog({
    ...given,
    async send(values) {
      try {
        result = { answer: await work(values) };
      } catch (error) {
        if (error.status !== 409) throw error;
        result = { problem: error.message };
      }
    },
  });
  return isDone ? result : undefined;
}

export const reasonField = field({
  ...{ name: 'reason', label: 'Reason', type: 'lines', value: '', autocomplete: 'off', longest: 1000 },
  hint: 'It is kept in the activity log.',
});
export const wrongReason = ({ reason }) => (reason.trim() === '' ? { reason: 'Enter a reason.' } : {});

/** RULE-CFG-45: everything that keeps a draft from being used. */
export const mistakesCard = (mistakes) =>
  mistakes?.length > 0 &&
  html`<section class="card" data-card="mistakes"><h2 tabindex="-1">What has to be corrected</h2>
    <ul class="checks above">${mistakes.map(
      ({ place, text }) => html`<li>${badge('blocking')}<span><b>${place}:</b> ${text}</span></li>`,
    )}</ul></section>`;

/** list: of differentParts. */
const bothTexts = (list, [mine, now]) =>
  list.length === 0
    ? html`<p>Both texts are the same.</p>`
    : html`<div class="scroll" tabindex="0" role="region" aria-label="What differs" data-differs><table>
        <thead><tr><th scope="col">Part</th><th scope="col">${mine}</th><th scope="col">${now}</th></tr></thead>
        <tbody>${list.map(
          (one) => html`<tr><th scope="row">${one.label}</th><td>${one.mine}</td><td>${one.now}</td></tr>`,
        )}</tbody></table></div>`;

/** RULE-CFG-44: what somebody typed and what somebody else saved. Gives whether the person goes on with the own changes. */
export const askAfterConflict = (list) =>
  openDialog({
    title: 'What differs',
    confirm: 'Keep my changes',
    content: html`${
      list.length > 0 ? bothTexts(list, ['Yours', 'Saved now']) : html`<p>Both changed different things.</p>`
    }<p class="small muted under">Everything that you did not change is taken over.</p>`,
    async send() {},
  });

/** An import, or a colleague, brought a newer text than the one with which the draft began. */
export const newerNotice = ({ revision, draft }) =>
  html`<div class="note warn" data-newer><div><b>${revision} is in use now, and this draft began ${
    draft.begun_from ? `with ${draft.begun_from}` : 'before it'
  }.</b> Look at both texts before you put the draft into use.</div>
    <button type="button" data-both>See both texts</button></div>`;
/** Both texts, and the decision. send(): saves it, or nothing. */
export const askNewer = (list, { revision }, send = async () => {}) =>
  openDialog({
    title: 'Both texts',
    confirm: 'Go on from the new one',
    content: html`${bothTexts(list, ['Draft', `${revision}, in use`])}<p class="small muted under">The draft then has everything of ${revision}, with the changes of the draft on top.</p>`,
    send,
  });

const byOf = ({ at, by }) => (by ? `put into use by ${by}, ${timeOf(at)}` : `came with the library, ${timeOf(at)}`);
/** revisions: of the answer, the newest first. shown: the one that the page shows. */
export function earlierCard({ revisions, revision }) {
  const others = revisions.filter((one) => one.revision !== revision);
  return html`<section class="card" data-card="revisions"><details><summary><b>Other revisions</b> <span class="tag num">${others.length}</span></summary>${
    others.length === 0
      ? html`<p class="muted under">None.</p>`
      : html`<ul class="list under">${others.map(
          (one) =>
            html`<li>${one.revision}, ${byOf(one.saved)}${one.has_file && ', with a certified PDF'} ${button('revision', one.revision, 'Read', one.revision)}</li>`,
        )}</ul>`
  }</details></section>`;
}
export const earlierNotice = (shown, label) =>
  html`<div class="note info" data-earlier><div><b>This is ${shown}.</b> It is not the text that is in use now.</div><button type="button" data-current>${label}</button></div>`;

/** Gives the focus to the first of these that is there. */
export const focusOn = (view, ...selectors) =>
  selectors
    .map((selector) => view.querySelector(selector))
    .find(Boolean)
    ?.focus();
