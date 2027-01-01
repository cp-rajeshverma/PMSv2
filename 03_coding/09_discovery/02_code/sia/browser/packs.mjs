// The requirement packs of a run (DIS-06): everything that was confirmed, for the next stages. It is read each time and never a copy
// (RULE-DIS-22). A run can have 1,000 requirements, so each pack is read and shown in pages.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { numberOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { notFound } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { firstPage, isEverythingEmpty, isNothingMore, laterPage, packQuery, rangeText } from './pack-values.mjs';
import {
  apiOfRun,
  crumbsOf,
  TITLE as EXPECTATIONS,
  expectationsAddress,
  noticesOf,
  PACKS as TITLE,
} from './places.mjs';
import { placeOf, STATE } from './words.mjs';

const KINDS = {
  business: { title: 'Business requirements', use: 'For journeys and the BRD.' },
  technical: { title: 'Technical requirements', use: 'For the solution design.' },
};
const crumbs = (code, run) => crumbsOf(code, { href: expectationsAddress(code, run), label: EXPECTATIONS }, TITLE);
const readPack = (code, run, query) => ask(`${apiOfRun(code, run)}/requirements?${query}`);

export const packsPage = (code, run) =>
  loadPage({
    title: TITLE,
    crumbs: crumbs(code, run),
    async load() {
      const read = (given) =>
        Promise.all(Object.keys(KINDS).map((kind) => readPack(code, run, packQuery({ kind, ...firstPage(given) }))));
      const packs = await read(false);
      // Nothing counts now. Something can have counted before, and then it can still be read (RULE-DIS-23).
      const isEmpty = isEverythingEmpty(packs) && isEverythingEmpty(await read(true));
      return { packs, isEmpty };
    },
    page: ({ packs, isEmpty }) => openedPage({ code, run }, packs, isEmpty),
    failed: notFound(code, 'run'),
  });

function openedPage({ code, run }, packs, isEmpty) {
  const shown = Object.keys(KINDS).map((kind, index) => ({ kind, ...firstPage(false), answer: packs[index] }));
  return {
    title: TITLE,
    crumbs: crumbs(code, run),
    intro: html`What was confirmed. The next stages read it here, never a copy. <span class="mono">${run}</span>`,
    content: html`<div role="status">${noticesOfRun(code, packs)}</div>${
      isEmpty
        ? nothingYet({ code, run }, packs)
        : html`${shown.map((pack) => html`<section class="card" data-pack="${pack.kind}">${insideOf(pack)}</section>`)}${withoutCard({ code, run }, packs[0].data)}`
    }`,
    after(view) {
      if (!isEmpty) for (const pack of shown) startPack(view, { code, run }, pack);
    },
  };
}

/** What the server says about one pack begins with a number, for example of those that wait. Everything else is about the run. */
const isOfPack = ({ text }) => /^\d/.test(text);
const noticesOfRun = (code, [{ data }]) => noticesOf(code, { notices: data.notices.filter((one) => !isOfPack(one)) });

const nothingYet = ({ code, run }, packs) => {
  const waits = packs.reduce((sum, { data }) => sum + data.to_confirm, 0);
  return html`<div class="state"><h2>Nothing is confirmed yet</h2><p>Requirements appear here once a person has confirmed what SIA understood.${
    waits > 0 && ` ${numberOf(waits)} ${waits === 1 ? 'waits' : 'wait'} for an answer.`
  }</p><a class="btn primary" href="${expectationsAddress(code, run)}">Open expectations</a></div>`;
};

/* ---- One pack ---- */
/** pack: { kind, isAll, after: see pack-values.mjs, answer: of readRequirements, problem }. */
function insideOf(pack) {
  const { kind, isAll, answer, problem } = pack;
  const { in_force: inForce, to_confirm: waits, requirements } = answer.data;
  const { title, use } = KINDS[kind];
  const isBusiness = kind === 'business';
  const columns = ['Id', 'Requirement', ...(isBusiness ? ['Feature', 'User'] : []), 'Confirmed by', 'From'];
  return html`<h2 id="pack-${kind}" tabindex="-1">${title} <span class="tag num">${numberOf(inForce)} confirmed</span>${
    waits > 0 && html` <span class="tag num">${numberOf(waits)} to confirm</span>`
  }</h2>
    <p class="small muted above">${use}</p>${answer.data.notices
      .filter(isOfPack)
      .map(
        ({ kind: look, text }) => html`<div data-own-notice>${noticeOf(text, look)}</div>`,
      )}${problem && html`<div role="alert">${noticeOf(problem)}</div>`}
    <div class="row above"><button type="button" data-all aria-pressed="${String(isAll)}">${isAll ? 'Hide' : 'Show'} replaced and declined ones</button>${pager(pack)}</div>${
      requirements.length > 0
        ? html`<div class="scroll" tabindex="0" role="region" aria-labelledby="pack-${kind}"><table><thead><tr>${columns.map(
            (name) => html`<th scope="col">${name}</th>`,
          )}</tr></thead><tbody>${requirements.map((one) => rowOf(one, isBusiness))}</tbody></table></div>`
        : html`<p class="muted" data-none>None is confirmed.</p>`
    }${isAll && isNothingMore(pack) && html`<p class="small muted under" data-no-others>Nothing was replaced, declined or ended.</p>`}`;
}
const pager = (pack) => {
  const { after, answer } = pack;
  const isFirst = after.length === 1;
  if (isFirst && !answer.more) return undefined;
  return html`<div class="row pager"><span class="small muted num" role="status" data-range>${rangeText(pack)}</span>
    <button type="button" data-turn="earlier"${isFirst && html` disabled`}>Earlier ones</button>
    <button type="button" data-turn="later"${!answer.more && html` disabled`}>Later ones</button></div>`;
};

const rowOf = (
  { requirement: one, expectations },
  isBusiness,
) => html`<tr data-requirement="${one.id}"><td class="mono">${one.id}</td>
  <td class="words"><div>${one.text}</div>${one.state !== 'confirmed' && overPart(one)}</td>${
    isBusiness &&
    html`<td>${placeOf(one)}${one.feature_is_gone && html`<p class="small" data-gone>This feature is not in the vision any more.</p>`}</td><td>${one.user}</td>`
  }<td>${whoPart(one.confirmed)}</td><td class="mono">${expectations.map((id) => html`<div>${id}</div>`)}</td></tr>`;

/** RULE-DIS-23: why it does not count any more, and who said so. */
const overPart = ({ state, reason, ended }) =>
  html`<p class="small" data-over>${badge('archived', STATE[state])} ${reason}</p>${
    ended && html`<p class="small muted" data-ended>Ended by ${whoText(ended)}</p>`
  }`;
/** RULE-DIS-15: both names. */
const whoText = ({ at, by, role, on_behalf_of: other }) =>
  `${by}, ${role.toLowerCase()}, ${timeOf(at)}${other && `, on behalf of ${other}`}`;
const whoPart = (confirmed) => confirmed && whoText(confirmed);

/** Turning a page and "Show replaced ..." read again, so the pack is as it is now. */
function startPack(view, { code, run }, pack) {
  const card = view.querySelector(`[data-pack="${pack.kind}"]`);
  let isReading = false;
  const turnTo = async (wanted, focus) => {
    if (isReading) return;
    isReading = true;
    card.setAttribute('aria-busy', 'true');
    try {
      const answer = await readPack(code, run, packQuery({ kind: pack.kind, ...wanted }));
      Object.assign(pack, wanted, { answer, problem: undefined });
    } catch ({ message }) {
      pack.problem = message; // what is there stays
    }
    isReading = false;
    card.removeAttribute('aria-busy');
    if (!card.isConnected) return;
    show(card, insideOf(pack));
    (card.querySelector(`${focus}:not(:disabled)`) ?? card.querySelector('h2')).focus();
  };
  card.onclick = ({ target }) => {
    const { all, turn } = target.closest('button')?.dataset ?? {};
    if (all !== undefined) turnTo(firstPage(!pack.isAll), '[data-all]');
    if (turn) turnTo(laterPage(pack, turn), `[data-turn="${turn}"]`);
  };
}

/* ---- What nobody asked for yet ---- */
const withoutCard = ({ code, run }, { features_without: features }) =>
  features.length > 0 &&
  html`<section class="card" data-card="without"><h2>Features of the vision without a requirement</h2>
    <p class="small muted above">Only a hint. A feature can also be covered later.</p><ul class="list">${features.map(
      ({ feature, name }) =>
        html`<li class="row"><span><span class="mono">${feature}</span> ${name}</span><a class="btn" href="${expectationsAddress(code, run)}">Write an expectation<span class="sr"> for ${feature}</span></a></li>`,
    )}</ul></section>`;
