// The review of one chunk (REV-01 to REV-04): read it, see what SIA checked, decide. In this order, because nobody decides about something that
// they did not read. The server checks everything again with the decision (AD-3).
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { documentView } from '../../../../00_foundation/02_code/packages/browser/document-view.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { checksList } from '../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { questionsTable } from '../../../../02_run/02_code/sia/browser/later.mjs';
import { crumbsBehind, noticesAbove, runsAddress } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import {
  readSavedMockup,
  savedMockup,
  startSavedMockup,
} from '../../../../09_discovery/02_code/sia/browser/shown/later.mjs';
import { decideCard, startDeciding } from './decide.mjs';
import { decisionOf } from './decisions.mjs';
import { apiOfChunk, sectionAddress, TITLE } from './places.mjs';
import { keptFrom } from './values.mjs';

const OTHER_NOW = 'Something changed while this page was open. What you see is how it is now.';
const crumbsOf = ({ code, run }, name) =>
  crumbsBehind('Work', code, { href: sectionAddress(code, run), label: TITLE }, name);

/** problem: what the server said to a decision. The page shows it above everything as it is now. */
export function chunkReviewPage(code, run, document, chunk, { problem } = {}) {
  const place = { code, run, document, chunk };
  return loadPage({
    title: 'Review',
    crumbs: crumbsOf(place, chunk),
    load: () => readReview(place, ask),
    page(loaded) {
      const text = textOf(`review/${code}/${run}/${document}/${chunk}`); // read now, because another tab can have changed it
      const backAt = problem ? undefined : text.earlier?.at;
      return openedPage({ place, text, loaded, typed: keptFrom(text.earlier?.value), problem, backAt });
    },
    failed: (error) =>
      error.status === 404 ? notThere(place, error.message === problem ? undefined : problem) : undefined,
  });
}

/** { answer: of readChunkReview, mockup: of 09_discovery, for a mockup }. */
async function readReview(place, asking) {
  const answer = await asking(`${apiOfChunk(place)}/review`);
  const { type, text, chunk: screen } = answer.data;
  if (type !== 'mockups' || text === null) return { answer };
  return { answer, mockup: await readSavedMockup({ code: place.code, run: place.run, screen }, asking) };
}

/** It also happens when a journey left the plan. Its decisions stay in the list. */
const notThere = (place, problem) => ({
  title: 'Chunk not found',
  crumbs: crumbsOf(place, 'Not found'),
  content: html`${noticesAbove(problem, [])}<div class="state"><h2>This chunk does not exist, or you cannot open it</h2>
    <p>It may have left its document. What was decided about it stays in the list of decisions.</p>
    <a class="btn" href="${sectionAddress(place.code, place.run)}">Open Section review</a></div>`,
});

/** page: { place, text: of the store, loaded, typed: see values.mjs, problem, isOther: it changed by itself, backAt: when the comment was typed }. */
function openedPage(page) {
  const { place, loaded, problem, isOther, backAt, typed } = page;
  const { answer, mockup } = loaded;
  const { data } = answer;
  const isOpen = ['in_review', 'validated'].includes(data.status);
  return {
    title: data.name ? `${data.title}: ${data.name}` : data.title,
    crumbs: crumbsOf(place, data.title),
    intro: html`${badge(data.status)} <span class="mono">${data.document}</span> ${data.revision} · ${data.run}`,
    content: html`${noticesOf(place, data, problem)}${isOther && html`<div role="alert" data-other>${noticeOf(OTHER_NOW, 'warn')}</div>`}${
      backAt &&
      typed.comment &&
      html`<div class="note info" data-back><div><b>Your comment from ${timeOf(backAt)} is back.</b> Nothing was decided with it yet.</div></div>`
    }${stateNotice(data)}${readCard(data, mockup)}${checkCard(data)}${decideCard(page)}${
      data.earlier.length > 0 &&
      html`<section class="card" data-card="earlier"><h2>Earlier decisions</h2><ul class="list">${data.earlier.map(
        (one) => html`<li><span class="small muted">${one.revision}</span> ${decisionOf(one)}</li>`,
      )}</ul></section>`
    }`,
    after(view, showPage) {
      const mark = view.firstElementChild; // of this page: the next one replaces it
      const work = {
        ...{ view, page, place, typed },
        isShown: () => mark.isConnected,
        /** Stores what was typed, with every change. Nobody has to save it, so leaving asks nothing. */
        keep() {
          const { text } = page;
          if (typed.comment === '' && typed.person === undefined) return text.drop();
          text.keep(typed.comment === '' ? '' : `${place.code}, comment on ${data.title} in ${place.run}`, {
            ...typed,
          });
          text.mayWait = true;
        },
        /** After a decision: the page with its new state. */
        showAnswer(next) {
          showPage(openedPage({ place, text: page.text, loaded: { ...loaded, answer: next }, typed: keptFrom() }));
        },
        /** The server has something else than the page shows. The comment comes back from the store. */
        reload: (said) =>
          showPage(chunkReviewPage(place.code, place.run, place.document, place.chunk, { problem: said })),
      };
      page.text.open({ isUnsaved: page.text.earlier !== undefined });
      page.text.mayWait = true;
      if (mockup) startSavedMockup(view, mockup);
      if (isOpen || typed.comment) startDeciding(work);
      whenLookedAt(work, showPage);
    },
  };
}

/* ---- Above ---- */
/** Without an address of its page the run is not active, and what the server says is about it. */
const noticesOf = ({ code }, { notices, page }, problem) =>
  html`<div data-above>${noticesAbove(
    problem,
    notices,
    page === undefined && html`<a class="btn" href="${runsAddress(code)}">Go to the runs</a>`,
  )}</div>`;

const NOT_IN_REVIEW = {
  not_started: 'It has no text yet.',
  draft: 'It comes here once somebody sends it for review.',
  rework: 'It was sent back, and comes here again after a new text was saved and sent.',
  needs_regeneration: 'It can be sent again after it was saved again.',
};
function stateNotice({ status, checks, reason, page }) {
  const wrong = checks.find(({ result }) => result === 'blocking');
  if (status === 'in_review' && wrong)
    return html`<div class="note bad" role="alert" data-fails><div><b>This chunk cannot be validated now.</b> ${wrong.text} It can be sent back.</div></div>`;
  if (!NOT_IN_REVIEW[status]) return undefined;
  const why = status === 'needs_regeneration' && reason;
  return html`<div class="note info" data-not-in-review><div><b>This chunk is not in review.</b> ${why && `${why} `}${NOT_IN_REVIEW[status]}</div>${
    page && html`<a class="btn" href="${page}">Open the chunk</a>`
  }</div>`;
}

/* ---- 1. Read it ---- */
const readCard = ({ text, saved, sent, questions }, mockup) =>
  html`<section class="card" data-card="read"><h2>1. Read it</h2>${
    saved &&
    html`<p class="small muted" data-who>Written by ${saved.by}, ${timeOf(saved.at)}.${sent && ` Sent for review by ${sent.by}, ${timeOf(sent.at)}.`}</p>`
  }${
    text === null
      ? html`<p class="muted">No text yet</p>`
      : html`${mockup ? html`<div class="under">${savedMockup(mockup)}</div>` : html`<div data-as-document>${documentView(text)}</div>`}
        <details class="under" data-as-saved><summary>${mockup ? 'Show the code as it was saved' : 'Show the text as it was saved'}</summary><div data-text class="mono small">${text}</div></details>`
  }${questions.length > 0 && html`<h3 class="above">Open questions of this chunk</h3>${questionsTable(questions)}`}</section>`;

/* ---- 2. What SIA checked ---- */
const checkCard = ({ checks, text }) =>
  html`<section class="card" data-card="check"><h2>2. What SIA checked</h2>${
    checks.length > 0
      ? html`${checksList(checks)}<p class="small muted under">Checked when this page was opened, against everything that is saved and confirmed by now.</p>`
      : html`<p class="muted">${text === null ? 'There is nothing to check yet.' : 'The checks cannot be made now.'}</p>`
  }</section>`;

/* ---- Coming back to the tab ---- */
/**
 * RULE-REV-11: nobody decides about something that they did not see. So when it is another one by now, the page says so. It asks by itself,
 * and what was typed stays.
 */
function whenLookedAt({ view, page, isShown }, showPage) {
  const look = async () => {
    if (!isShown()) return document.removeEventListener('visibilitychange', look);
    if (document.hidden) return;
    const loaded = await readReview(page.place, (address) =>
      askOnce(address, undefined, 'GET', { unattended: '1' }),
    ).catch(() => undefined); // any other problem is said when the person does something
    if (!loaded || !isShown() || view.querySelector('[aria-busy]')) return;
    if (JSON.stringify(loaded.answer) === JSON.stringify(page.loaded.answer)) return;
    const { place, text, typed } = page;
    showPage(openedPage({ place, text, loaded, typed, isOther: true }));
  };
  document.addEventListener('visibilitychange', look);
}
