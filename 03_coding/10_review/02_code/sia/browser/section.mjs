// Section review (REV-05): what waits for me and for others, what is not ready, and what was decided. Nothing is decided here, because each
// text is opened before somebody decides about it (RULE-REV-15).
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { numberOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import {
  crumbsBehind,
  notFound,
  noticesAbove,
  runAddress,
  runsAddress,
} from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { decisionOf, waitingRole } from './decisions.mjs';
import { apiOfRun, reviewAddress, TITLE } from './places.mjs';
import { bothText, countsOf, isNothingWaiting } from './values.mjs';

const MOST = 50; // decisions at once
const reviewsOf = (code, run, before) =>
  `${apiOfRun(code, run)}/reviews?limit=${MOST}${before ? `&before=${before}` : ''}`;

export const sectionReviewPage = (code, run) => {
  const read = (asking) =>
    Promise.all([asking(`${apiOfRun(code, run)}/review`), asking(reviewsOf(code, run))]).then(
      ([{ data }, decided]) => ({
        ...{ data, decided },
      }),
    );
  return loadPage({
    title: TITLE,
    crumbs: crumbsBehind('Work', code, TITLE),
    load: () => read(ask),
    page: (answer) => openedPage({ code, run, read }, answer),
    failed: notFound(code, 'run'),
  });
};

/** place: { code, run, read(asking) }. answer: { data: of readSectionReview, decided: of listReviews }. */
const openedPage = (place, answer) => {
  const { code, run } = place;
  return {
    title: TITLE,
    crumbs: crumbsBehind('Work', code, TITLE),
    intro: html`Nothing counts before people have read it. Here is what waits, and what was decided. <span class="tag mono">${run}</span>`,
    content: html`<div data-section>${contentOf(place, answer)}</div>`,
    after(view) {
      const section = view.querySelector('[data-section]');
      const page = { place, section, answer };
      startEarlier(page);
      whenLookedAt(page);
    },
  };
};

const contentOf = (place, { data, decided }) => {
  const { code, run } = place;
  const mine = data.chunks.filter(({ is_mine }) => is_mine);
  const others = data.chunks.filter(({ is_mine }) => !is_mine);
  const isEmpty = isNothingWaiting(data);
  return html`${noticesAbove(undefined, data.notices, html`<a class="btn" href="${runsAddress(code)}">Go to the runs</a>`)}${
    data.documents.length > 0 && figuresOf(run, data)
  }${isEmpty && nothingWaits(code)}${
    mine.length > 0 && card('mine', 'Waiting for you', chunksTable(place, 'Waiting for you', mine, 'Review'))
  }${
    others.length > 0 &&
    card(
      'others',
      'Waiting for others',
      html`${chunksTable(place, 'Waiting for others', others, 'Open')}<p class="small muted under">Whoever has a reviewer role in this project can enter what somebody else decided. Both names are kept.</p>`,
    )
  }${
    data.chunks.length === 0 &&
    !isEmpty &&
    card('nothing', 'Waiting for a review', html`<p class="muted">No chunk waits for a review.</p>`)
  }${data.requirements.all > 0 && requirementsCard(place, data.requirements)}${
    data.not_ready.length > 0 && notReadyCard(place, data.not_ready)
  }${data.documents.length > 0 && documentsCard(data.documents)}${
    decided.data.length > 0 &&
    card(
      'decided',
      'Decided so far',
      html`<ul class="list">${decided.data.map((one) => decidedLine(place, one))}</ul>
        <div data-more>${decided.more && moreButton}</div><div role="alert" data-not-more></div>
        <p class="small muted under">The newest first. Nothing is ever taken out of this list, also not after a chunk was written again.</p>`,
    )
  }`;
};
const card = (name, title, inside) =>
  html`<section class="card" data-card="${name}"><h2>${title}</h2>${inside}</section>`;

/* ---- Figures ---- */
const tile = (label, value, below) =>
  html`<div class="kpi"><div class="l">${label}</div><div class="v num">${value}</div><div class="d">${below}</div></div>`;
function figuresOf(run, data) {
  const { mine, all } = countsOf(data);
  const { reviews, requirements, progress } = data;
  return html`<div class="kpis">${tile('Waiting for you', mine, bothText(reviews.mine, requirements.mine))}${tile(
    ...['All that waits', all, bothText(reviews.all, requirements.all)],
  )}${tile('Validated in this run', `${progress.validated} of ${progress.chunks}`, `Chunks of ${run}`)}</div>`;
}

const nothingWaits = (code) => html`<div class="state above"><h2>Nothing waits for a review</h2>
  <p>A chunk appears here after somebody selected "Send for review" on its page.</p>
  <a class="btn primary" href="#/projects/${code}/vision">Open the vision canvas</a></div>`;

/* ---- Lists ---- */
const chunksTable = ({ code, run }, label, chunks, action) =>
  html`<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table>
    <thead><tr><th scope="col">Chunk</th><th scope="col">What it is</th><th scope="col">Still has to decide</th><th scope="col">Sent</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
    <tbody>${chunks.map(({ document, chunk, title, name, revision, sent, waits_for }) => {
      const href = reviewAddress(code, run, document, chunk);
      return html`<tr data-chunk="${document}/${chunk}"><td class="words"><a href="${href}"><b>${title}</b></a><br><span class="small muted mono">${document} ${revision}</span></td>
        <td>${name}</td><td class="words">${waits_for.map((role, index) => html`${index > 0 && html`<br>`}${waitingRole(role)}`)}</td>
        <td class="oneline">${timeOf(sent.at)}<br><span class="small muted">${sent.by}</span></td>
        <td class="act"><a class="btn" href="${href}">${action}<span class="sr"> ${title}</span></a></td></tr>`;
    })}</tbody></table></div>`;

/** They belong to 09_discovery and are decided there, so each line only leads to them. */
function requirementsCard({ code, run }, { all, first }) {
  const expectations = `${runAddress(code, run)}/expectations`;
  const more = all - first.length;
  return card(
    'requirements',
    'Requirements to confirm',
    html`<div class="scroll" tabindex="0" role="region" aria-label="Requirements to confirm"><table>
      <thead><tr><th scope="col">Id</th><th scope="col">Requirement</th><th scope="col">Who confirms</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
      <tbody>${first.map(
        ({
          id,
          text,
          is_new_feature: isNew,
          is_mine: isMine,
        }) => html`<tr data-requirement="${id}"><td class="mono">${id}</td>
          <td class="words">${text}${isMine && html`<br><span class="tag">You can confirm it</span>`}</td>
          <td>${isNew ? 'The product owner, because it is a new feature' : 'Who asked for it, or somebody for them'}</td>
          <td class="act"><a class="btn" href="${expectations}">Open<span class="sr"> ${id}</span></a></td></tr>`,
      )}</tbody></table></div>${
        more > 0 &&
        html`<p class="under" data-more-requirements>${numberOf(more)} more ${more === 1 ? 'waits' : 'wait'}. <a href="${expectations}">Open the expectations</a></p>`
      }`,
  );
}

const WHY_NOT_READY = { draft: 'It was not sent for review yet.' };
const notReadyCard = ({ code, run }, list) =>
  card(
    'not-ready',
    'Not ready for a review',
    html`<ul class="list">${list.map(({ document, chunk, title, status, reason, page }) => {
      const why = status === 'rework' ? `It was sent back: "${reason}"` : reason || WHY_NOT_READY[status];
      return html`<li data-chunk="${document}/${chunk}">${badge(status)} <a href="${page ?? reviewAddress(code, run, document, chunk)}">${title}</a>. ${why}</li>`;
    })}</ul>`,
  );

const documentsCard = (documents) =>
  card(
    'documents',
    'Documents',
    html`<ul class="list">${documents.map(
      ({ document, title, status }) =>
        html`<li data-document="${document}">${badge(status)} ${title} <span class="small muted mono">${document}</span></li>`,
    )}</ul>`,
  );

/* ---- Decided so far ---- */
const decidedLine = ({ code, run }, one) =>
  html`<li data-decision="${one.number}"><a href="${reviewAddress(code, run, one.document, one.chunk)}">${one.title}</a> <span class="small muted">${one.revision}</span><br>${decisionOf(one)}</li>`;
const moreButton = html`<button type="button" data-earlier>Show earlier decisions</button>`;

function startEarlier({ place, section, answer }) {
  const list = section.querySelector('[data-card=decided] ul');
  const more = section.querySelector('[data-more]');
  if (!more) return;
  let last = answer.decided.data.at(-1).number;
  let isAsked = false;
  more.onclick = async ({ target }) => {
    if (!target.closest('[data-earlier]') || isAsked) return;
    isAsked = true;
    const problem = section.querySelector('[data-not-more]');
    show(problem, html``);
    try {
      const { data, more: isMore } = await ask(reviewsOf(place.code, place.run, last));
      if (!more.isConnected) return;
      for (const one of data) {
        const line = document.createElement('ul');
        show(line, decidedLine(place, one));
        list.append(line.firstElementChild);
      }
      last = data.at(-1)?.number ?? last;
      show(more, html`${isMore && moreButton}`);
      // The button is another one or gone, so the keyboard goes on with the first line that is new.
      list.querySelector(`[data-decision="${data[0]?.number}"] a`)?.focus();
    } catch ({ message }) {
      if (more.isConnected) show(problem, noticeOf(message));
    }
    isAsked = false;
  };
}

/* ---- Coming back to the tab ---- */
/** It asks by itself, so it does not keep the session alive. Whoever reads on with the keyboard stays where they are. */
function whenLookedAt(page) {
  const { place, section } = page;
  const askAgain = (address) => askOnce(address, undefined, 'GET', { unattended: '1' });
  const look = async () => {
    if (!section.isConnected) return document.removeEventListener('visibilitychange', look);
    if (document.hidden) return;
    const now = await place.read(askAgain).catch(() => undefined); // any other problem is said when the person does something
    if (!now || !section.isConnected || JSON.stringify(now) === JSON.stringify(page.answer)) return;
    const href = section.contains(document.activeElement) && document.activeElement.getAttribute('href');
    page.answer = now;
    show(section, contentOf(place, now));
    startEarlier(page);
    if (href) [...section.querySelectorAll('a')].find((one) => one.getAttribute('href') === href)?.focus();
  };
  document.addEventListener('visibilitychange', look);
}
