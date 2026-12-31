// The usage of a project as SIA published it: by stage and outcome, and by session (USE-05, USE-06). The server adds up.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import {
  askProjects,
  nothingPublished,
  noticesAbove,
  overviewAddress,
  projectNotFound,
  titleOf,
  whenOf,
} from '../../../../07_dashboard/02_code/ram/browser/pages.mjs';
import {
  costOfSum,
  ESTIMATE,
  entriesText,
  LIST_PRICE,
  notShown,
  numberOf,
  pageButtons,
  periodOf,
  shareText,
  TITLE,
  tilesOf,
} from '../../packages/browser/words.mjs';

export const usageAddress = (code) => `#/projects/${code}/usage`;
/** Whether this path is the page of usage. */
export const isUsage = (path) => /^\/projects\/[A-Z]{3,6}\/usage$/.test(path);

const TRIES = 3;
const pageOf = (code) => ({
  title: TITLE,
  crumbs: [{ href: overviewAddress(code), label: titleOf(code) }, TITLE],
});

/**
 * The sums, and one page of the sessions. These are two answers, and RAM can take over a newer publish between them. So the
 * sums are read once more, and both belong together when they are the same as before (BR-DSH-02).
 */
async function read(code, page) {
  const sums = () => ask(`/projects/${code}/usage`);
  let before = await sums();
  for (let tries = 0; tries < TRIES && before.data.state === 'shown'; tries += 1) {
    const sessions = await ask(`/projects/${code}/usage/sessions?page=${page}`);
    const after = await sums();
    if (JSON.stringify(after.data) === JSON.stringify(before.data)) return { ...after, sessions };
    before = after;
  }
  if (before.data.state === 'shown') throw new Error('SIA is publishing at the moment. Try again in a minute.');
  return before;
}

/** What somebody sees instead who may not see it, or undefined for every other error. */
const insteadFor = (code, { status, message }) => {
  if (status === 403) return notShown(pageOf(code), message);
  return status === 404 ? projectNotFound : undefined;
};

export const publishedPage = (code) =>
  loadPage({
    ...pageOf(code),
    load() {
      askProjects();
      return read(code, 1);
    },
    page: (answer) => openedPage(code, answer),
    failed: (error) => insteadFor(code, error),
  });

function openedPage(code, answer) {
  const { data, notices } = answer;
  if (data.state === 'not_published') return { ...pageOf(code), content: nothingPublished(notices) };
  const { run, at } = data.published;
  const intro = `What the work on this project used, as SIA published it with ${run} ${whenOf(at)}. ${LIST_PRICE}`;
  const page = { ...pageOf(code), intro };
  if (data.state === 'no_usage') return { ...page, content: html`${noticesAbove(notices)}${NO_USAGE}` };
  return {
    ...page,
    content: html`${noticesAbove(notices)}${tilesOf(data.sum, sessionsTile(data))}${stagesCard(data)}
      <section class="card" data-sessions>${sessionsOf(answer.sessions)}</section>${
        data.sum.tokens_estimated > 0 && html`<p class="small muted">${ESTIMATE}</p>`
      }`,
    after: (view, showPage) => startSessions(view, { code, showPage, shown: textOf(answer) }),
  };
}
/** Everything except the sessions. */
const textOf = ({ data, notices }) => JSON.stringify([data, notices]);

const NO_USAGE = html`<div class="state"><h2>No usage published yet</h2>
  <p>The last publish has no usage in it. It appears with the next publish in SIA.</p></div>`;

const sessionsTile = ({ sessions, sum }) => ({
  ...{ label: 'Sessions', value: numberOf(sessions), below: entriesText(sum.entries) },
});

/* ---- By stage and outcome ---- */
const NOT_STATED = 'Outcome not stated';
const heads = (names) => html`<thead><tr>${names.map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>`;
const figures = (sum) => html`<td class="num oneline">${numberOf(sum.entries)}</td>
  <td class="num oneline">${numberOf(sum.tokens)}<br><span class="muted">${shareText(sum)}</span></td>
  <td class="num oneline">${costOfSum(sum)}</td>`;
const headRow = (name, sum) => html`<tr><th scope="row" class="group">${name}</th>${figures(sum)}</tr>`;
const otherRuns = ({ runs, sum }) =>
  headRow(`${numberOf(runs)} ${runs === 1 ? 'run that was' : 'runs that were'} not published`, sum);

const stagesCard = ({ stages, other_runs: others }) => html`<section class="card"><h2>By stage and outcome</h2>
  <div class="scroll" tabindex="0" role="region" aria-label="Usage by stage and outcome"><table class="log" data-stages>
    ${heads(['Stage and outcome', 'Entries', 'Tokens', 'Cost'])}
    <tbody>${stages.map(
      ({ stage, name, sum, outcomes }) =>
        html`${headRow(`${stage} ${name}`, sum)}${outcomes.map(
          (one) => html`<tr><td class="member">${one.name ?? NOT_STATED}</td>${figures(one.sum)}</tr>`,
        )}`,
    )}${others && otherRuns(others)}</tbody></table></div></section>`;

/* ---- Sessions ---- */
const kindOf = ({ tokens, tokens_estimated: estimated }) => {
  if (estimated === 0) return 'Measured';
  return estimated === tokens ? 'Estimated' : 'Partly estimated';
};
const orMuted = (text, none) => (text ? text : html`<span class="muted">${none}</span>`);

const sessionsOf = (answer) => html`<h2>Sessions</h2>
  <p class="small muted above">Work of one person on one outcome, without a break of more than 60 minutes. Sessions from the token log are as they were logged.</p>
  <div class="row above"><b tabindex="-1" id="count">${numberOf(answer.total)} ${answer.total === 1 ? 'session' : 'sessions'}</b>${pageButtons(answer, 'Pages, above the list')}</div>
  ${
    answer.data.length > 0 &&
    html`<div class="scroll" tabindex="0" role="region" aria-label="Sessions"><table class="log">
    ${heads(['When', 'What', 'Run', 'Model', 'Tokens', 'Cost'])}<tbody>${answer.data.map(sessionRow)}</tbody></table></div>`
  }<div class="under">${pageButtons(answer, 'Pages, below the list')}</div>`;

function sessionRow({ from, to, run, outcomes, activities, models, sum }) {
  const [day, time] = periodOf(from, to);
  return html`<tr><td class="oneline">${day}<br><span class="muted">${time}</span></td>
    <td class="what"><b>${outcomes.join(', ') || NOT_STATED}</b><br><span class="muted">${activities.join(' · ')}</span></td>
    <td class="oneline">${orMuted(run, 'None')}</td><td>${orMuted(models.join(', '), 'Not stated')}</td>
    <td class="num oneline">${numberOf(sum.tokens)}<br><span class="tag">${kindOf(sum)}</span></td>
    <td class="num oneline">${costOfSum(sum)}</td></tr>`;
}

/** Another page of the sessions. Only they change, unless SIA has published meanwhile: then the whole page does. */
function startSessions(view, { code, showPage, shown }) {
  const place = view.querySelector('[data-sessions]');
  let latest = 0;
  const load = async (page) => {
    latest += 1;
    const mine = latest;
    place.setAttribute('aria-busy', 'true');
    try {
      const answer = await read(code, page);
      if (mine !== latest || !place.isConnected) return; // another page was chosen meanwhile
      if (textOf(answer) !== shown) return showPage(openedPage(code, answer));
      show(place, sessionsOf(answer.sessions));
      place.querySelector('#count').focus();
    } catch (error) {
      if (mine !== latest || !place.isConnected) return;
      const instead = insteadFor(code, error);
      if (instead) return showPage(instead);
      show(
        place,
        html`<h2>Sessions</h2><div role="alert">${noticeOf(error.message)}</div><button type="button" data-again>Try again</button>`,
      );
      const again = place.querySelector('[data-again]');
      again.onclick = () => load(page);
      again.focus(); // the button that was pressed is gone
    }
    place.removeAttribute('aria-busy');
  };
  place.onclick = ({ target }) => {
    const button = target.closest('[data-page]');
    if (button) load(Number(button.dataset.page));
  };
}
