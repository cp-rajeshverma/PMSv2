// Publishing a run on its page (RUN-11, BR-RUN-10): the button, the question, what RAM shows, and waiting for the file. The
// server decides who may do it and when, and gives the reasons (AD-3).
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { progressText } from './places.mjs';
import { askFirst } from './switch.mjs';

const EVERY = 2_000; // milliseconds between two questions, as in the contract
const SIGNED_OUT = 30_000; // the same while nobody is signed in: only signing in helps then
const REASON = 'published'; // id of the place that says why the button is off

const count = (number, what) => `${number} ${what}${number === 1 ? '' : 's'}`;

/**
 * Off when only the run is the reason, for example nothing to publish. Whoever may change nothing on this run has no
 * button, and nobody has one on an inactive run.
 */
const isOff = ({ status }, { publish, deactivate }) => status === 'active' && !publish.ok && deactivate.ok;
export const publishButton = (data, can) =>
  (can.publish.ok || isOff(data, can)) &&
  html`<button class="primary" data-publish="now"${
    !can.publish.ok && html` disabled aria-describedby="${REASON}"`
  }>Publish<span class="sr"> ${data.run}</span></button>`;

/** The server says that publishing failed. This stands beside it, for those who can publish. */
export const tryAgain = ({ publish }) =>
  publish.ok && html`<button data-publish="again">Try again<span class="sr"> to publish</span></button>`;

/** Why this person has no button on the active run, as a list. */
export const whyNoPublish = (data, can) =>
  data.status === 'active' && !can.publish.ok && !isOff(data, can) ? [can.publish.why] : [];

/**
 * "Not published yet" only when that is sure: RAM shows what was published last. So a run that started after it was never
 * published, and an earlier one can have been replaced. After a restore SIA knows only its own last publish.
 */
function lastPublished({ run, started_at, published: { in_ram, shown, may_be_later, changes_since: changes } }) {
  if (may_be_later && !in_ram)
    return `SIA does not know what RAM shows.${shown ? ` The last publish that it knows is of ${shown.run}.` : ''}`;
  if (!shown) return 'Not published yet. RAM shows nothing of this project.';
  if (!in_ram)
    return `${shown.at < started_at ? 'Not published yet' : `${run} is not in RAM`}. RAM shows ${shown.run}.`;
  return `${timeOf(shown.at)}, by ${shown.by} · ${changes === 0 ? 'no changes' : count(changes, 'change')} since`;
}
/** For the summary of the run. */
export function publishedText(data, can) {
  const isWaiting = data.published.state === 'waiting' && 'A run of this project is being published.';
  const why = isOff(data, can) ? can.publish.why : isWaiting;
  return html`<span id="${REASON}">${lastPublished(data)}${why && html`<br><span class="muted">${why}</span>`}</span>`;
}

/* ---- The question ---- */
/** What nobody has written yet is in the published run too, so it is named here. */
function unfinished({ progress: { chunks, validated }, not_validated: drafts }) {
  const empty = chunks - validated - drafts;
  return [
    drafts > 0 &&
      `${count(drafts, 'chunk')} with a text ${drafts === 1 ? 'is' : 'are'} not validated. RAM shows ${drafts === 1 ? 'it with its' : 'each with its'} status.`,
    empty > 0 && `${count(empty, 'chunk')} ${empty === 1 ? 'has' : 'have'} no text yet.`,
  ].filter(Boolean);
}
function replacing({ in_ram, shown, may_be_later }) {
  if (may_be_later) return 'RAM may show a later publish than SIA knows. This one replaces it.';
  if (!shown) return 'RAM shows nothing of this project yet.';
  if (!in_ram) return `It replaces ${shown.run} there.`;
  return `It replaces what was published ${timeOf(shown.at)}.`;
}
const validatedOf = (chunks) => ({
  chunks: chunks.length,
  validated: chunks.filter(({ status }) => status === 'validated').length,
});
const question = (
  data,
) => html`<p>RAM will show this run as it is now: ${count(data.documents.length, 'document')}, ${progressText(data.progress)} chunks validated. ${replacing(data.published)}</p>
  <ul class="list small">${data.documents.map(
    ({ code, title, revision, chunks }) =>
      html`<li>${title} <span class="mono">${code}</span> ${revision} · ${progressText(validatedOf(chunks))} validated</li>`,
  )}</ul>${unfinished(data).map((text) => html`<p>${text}</p>`)}`;

/**
 * Makes the buttons work. data: of the run, as the page shows it. reload(problem): shows the page as it is now. What is
 * sent stays the same while the question is open, so after a lost answer the server knows it again (S03-4).
 */
export function startPublishing(view, { code, data, reload }) {
  const { run, version, changes, published } = data;
  const body = { version, changes, replaces: published.shown?.run ?? null };
  const publish = () =>
    askFirst({
      ...{ title: `Publish ${run}?`, confirm: 'Publish', content: question(data) },
      ...{ said: `${run} is being published.`, reload },
      send: () => ask(`/projects/${code}/runs/${run}/publish`, body),
    });
  for (const button of view.querySelectorAll('[data-publish]')) button.onclick = publish;
}

/* ---- Until the file is written ---- */
/**
 * Asks until no publish of the project is on its way, or until the page shows something else. It asks by itself: so it does
 * not keep the session alive, and asks nobody to sign in. While a question is open nothing changes behind it.
 * address: of the run. arrived(answer): the run after that. gone(): it is not there any more for this person.
 */
export function waitForPublish(view, { address, arrived, gone }) {
  const page = view.firstElementChild; // every other page replaces it
  const isAsked = () => document.querySelector('dialog') !== null;
  const later = (time = EVERY) => setTimeout(look, time);
  const look = async () => {
    if (!page.isConnected) return;
    if (isAsked()) return later();
    const { answer, error } = await askOnce(address, undefined, 'GET', { unattended: '1' }).then(
      (found) => ({ answer: found }),
      (problem) => ({ error: problem }),
    );
    if (!page.isConnected) return;
    if (error?.status === 401) return later(SIGNED_OUT);
    const isGone = [403, 404].includes(error?.status);
    if (isAsked() || (error && !isGone) || answer?.data.published.state === 'waiting') return later();
    if (isGone) gone();
    else arrived(answer);
  };
  later();
}
