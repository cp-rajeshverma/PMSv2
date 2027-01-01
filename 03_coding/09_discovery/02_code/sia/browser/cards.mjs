// "Is this what you meant?": one card for each expectation that waits for an answer (RULE-DIS-14 to 21). What a person may do
// comes from the server.
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { changeWording, confirmAll, confirmFeature, declineFeature, explainAgain } from './dialogs.mjs';
import { journeyAddress } from './places.mjs';
import {
  affectedPieces,
  becameText,
  earlierOf,
  isNewFeature,
  isWaiting,
  KIND,
  placeOf,
  STATUS,
  toConfirm,
} from './words.mjs';

const waitingIn = ({ data }) => data.expectations.filter(isWaiting);

/** The heading and the cards, in the order of the server: what this person can answer comes first. */
export function waitingPart({ answer, code, run }) {
  const addressOf = (chunk) => journeyAddress(code, run, chunk);
  const waiting = waitingIn(answer);
  return (
    waiting.length > 0 &&
    html`<h2 class="above" id="waiting" tabindex="-1">Answers needed: ${waiting.length}</h2>${waiting.map((one) => cardOf(one, answer.can.save.ok, addressOf))}`
  );
}

/** mayWrite: otherwise a notice on top of the page says why nothing can be done, and the card does not repeat it. */
const cardOf = (entry, mayWrite, addressOf) => {
  const { id, text, raised_by: raised, understood, requirements, can } = entry;
  const canConfirm = can.confirm.ok && toConfirm(entry).length > 0;
  const hasOnlyFeatures = toConfirm(entry).length === 0;
  return html`<section class="card" data-waiting="${id}" aria-labelledby="card-${id}"><h2 id="card-${id}" tabindex="-1">${id}: is this what you meant? ${badge(...STATUS.to_confirm)}</h2>
    <p class="muted"><span data-text>${raised}</span> said:</p><p data-text data-said>${text}</p>
    <p class="under"><b>SIA understood:</b> <span data-understood data-text>${understood}</span></p>
    ${requirements.map((link) => linkPart(link, entry, { mayWrite, addressOf }))}
    <div class="row under">${canConfirm && html`<button type="button" class="primary" data-yes="${id}">Yes, confirm<span class="sr"> ${id}</span></button>`}${
      can.explain.ok &&
      html`<button type="button" data-explain="${id}">No, explain it again<span class="sr">: ${id}</span></button>`
    }</div>${
      mayWrite &&
      !canConfirm &&
      !hasOnlyFeatures &&
      html`<p class="small muted under" data-why-not>${can.confirm.why}</p>`
    }</section>`;
};

const tagsOf = ({ id, kind, user, feature_is_gone: isGone, ...requirement }, isNew) =>
  html`<span class="mono">${id}</span> <span class="tag">${KIND[kind]}</span>${[
    isNew ? 'New feature' : placeOf(requirement),
    user,
  ]
    .filter(Boolean)
    .map((one) => html` <span class="tag">${one}</span>`)}${
    isGone && html` <span class="small">This feature is not in the vision any more.</span>`
  }`;

/** What is decided already stays on the card with one line, so nobody asks where it is. */
function linkPart(link, entry, { mayWrite, addressOf }) {
  const { relation, waits, requirement, today, affects, blocked, can } = link;
  if (!waits)
    return html`<p class="under small muted" data-decided="${requirement.id}">${becameText(link)}: <span data-text>${requirement.text}</span>${requirement.reason && html` <b data-text>${requirement.reason}</b>`}</p>`;
  const isNew = isNewFeature(link);
  const word =
    can.change.ok &&
    html`<button type="button" class="quiet" data-word="${requirement.id}">Change the wording<span class="sr"> of ${requirement.id}</span></button>`;
  return html`<div class="under" data-link="${requirement.id}">${
    relation === 'covers'
      ? html`<p>${tagsOf(requirement)}</p><p><b>Already covered by ${requirement.id}.</b> <span data-text>${requirement.text}</span></p><p class="small muted">Confirming only connects the two.</p>`
      : relation === 'ends' || today
        ? change(link, isNew)
        : html`<p>${tagsOf(requirement, isNew)}</p><p data-text>${requirement.text}</p>`
  }${
    affects.length > 0 &&
    html`<p class="small under" data-affects>${affectedPieces(affects, earlierOf(link)).map((one) =>
      one.chunk ? html`<a href="${addressOf(one.chunk)}">${one.text}</a>` : one,
    )}</p>`
  }${blocked && blockedNote(blocked, entry)}${
    isNew && featureNote(link, mayWrite)
  }${word && html`<div class="row">${word}</div>`}</div>`;
}

/** RULE-DIS-19: both texts, today first. What is new is not marked by its colour alone. */
function change({ relation, requirement, today }, isNew) {
  const isEnd = relation === 'ends';
  const now = isEnd ? requirement : today;
  return html`<h3>This changes something that is already confirmed</h3>
    <div class="two above"><div data-today><p><b>Today, ${now.id}</b></p><p data-text>${now.text}</p>${confirmedLine(now.confirmed)}</div>
    <div data-proposed>${
      isEnd
        ? html`<p><b>Proposed</b></p><p><b>No longer wanted.</b> ${now.id} stays readable, but does not count any more.</p>`
        : html`<p><b>Proposed</b> ${tagsOf(requirement, isNew)}</p><p data-text>${today.differs.map(({ text, same }) =>
            same ? text : html`<ins><b>${text}</b></ins>`,
          )}</p><p class="small muted">What is new is bold and underlined.</p>`
    }</div></div>`;
}
const confirmedLine = (confirmed) =>
  confirmed &&
  html`<p class="small muted" data-confirmed>Confirmed ${timeOf(confirmed.at)} by ${confirmed.by}, ${confirmed.role.toLowerCase()}${
    confirmed.on_behalf_of && html` on behalf of <span data-text>${confirmed.on_behalf_of}</span>`
  }</p>`;

/** RULE-DIS-20: somebody else confirmed another change first. The next translation starts from what counts now. */
const blockedNote = (blocked, { id, can }) =>
  html`<div data-blocked>${noticeOf(
    blocked,
    'warn',
    can.explain.ok &&
      html`<button type="button" data-explain="${id}">Translate again<span class="sr">: ${id}</span></button>`,
  )}</div>`;

/** RULE-DIS-16 */
const featureNote = ({ requirement: { id }, can }, mayWrite) =>
  html`<div class="note info under" data-feature="${id}"><div><b>This is a new feature. It is not in the vision.</b> ${
    can.decide.ok ? 'You are the product owner, so you decide.' : mayWrite && can.decide.why
  }</div>${
    can.decide.ok &&
    html`<button type="button" class="primary" data-confirm-feature="${id}">Confirm the new feature<span class="sr"> ${id}</span></button><button type="button" data-decline="${id}">Decline<span class="sr"> ${id}</span></button>`
  }</div>`;

const WORK = {
  yes: confirmAll,
  explain: explainAgain,
  word: changeWording,
  confirmFeature,
  decline: declineFeature,
};
export function startCards(view, work) {
  for (const [name, act] of Object.entries(WORK)) {
    const attribute = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
    for (const button of view.querySelectorAll(`[${attribute}]`))
      button.onclick = () => act(work, button.dataset[name]);
  }
}
