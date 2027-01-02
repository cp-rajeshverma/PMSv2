// Translating expectations (DIS-02): the prompt goes to a model, its answer comes back, SIA checks it, and the person shows the
// requirements for confirmation. Nothing counts before somebody confirmed it (RULE-DIS-14).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticeOf, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import {
  answerCard,
  checksList,
  KEPT,
  promptCard,
  readPromptWithWays,
  startPrompt,
  startReading,
} from '../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { isUnclear, notFound, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import {
  apiOf,
  apiOfRun,
  crumbsOf,
  TITLE as EXPECTATIONS,
  expectationsAddress,
  noticesOf,
  readAll,
  visionAddress,
} from './places.mjs';
import {
  answersToSend,
  emptyState,
  hasOtherAnswers,
  hasText,
  isReadAsItIs,
  mayLose,
  problemOfAnswer,
  saysOther,
  stateFrom,
  withFound,
  withoutFound,
} from './translated.mjs';
import { actionText, KIND, openQuestion, placeOf } from './words.mjs';

const TITLE = 'Translate expectations';
const PROMPT = 'expectations/next'; // its name for a call
const crumbs = (code, run) =>
  crumbsOf(code, { href: expectationsAddress(code, run), label: EXPECTATIONS }, 'Translate');
const promptAddress = (code, run) => `${apiOf(code, run)}/prompt`;
const backTo = (code, run) =>
  html`<a class="btn" href="${expectationsAddress(code, run)}">Back to the expectations</a>`;

/** problem: what the server said to an action. The page shows it above everything as it is now. */
export const translatePage = (code, run, problem) =>
  loadPage({
    title: TITLE,
    crumbs: crumbs(code, run),
    async load() {
      const answer = await readAll(code, run);
      if (answer.can.translate.ok) {
        const prompt = await readPromptWithWays({ code, run, prompt: PROMPT, address: promptAddress(code, run) });
        return { answer, prompt };
      }
      const isStuck = answer.can.save.ok && answer.data.count.draft > 0;
      return { answer, hasNoFeatures: isStuck && (await isWithoutFeatures(code, run)) };
    },
    page: (loaded) => openedPage(code, run, loaded, problem),
    failed: notFound(code, 'run', problem),
  });

/** RULE-DIS-07. Of 05_vision: what a later stage gets. Without an answer the reason of the server is enough. */
const isWithoutFeatures = (code, run) =>
  ask(`${apiOfRun(code, run)}/vision/context`).then(
    ({ data: { parts } }) =>
      parts.length > 0 && parts.some(({ part, rows }) => ['users', 'features'].includes(part) && rows.length === 0),
    () => false,
  );

function openedPage(code, run, loaded, problem) {
  const { answer, prompt } = loaded;
  const text = textOf(`discovery/${code}/${run}/translation`);
  const state = stateFrom(text.earlier?.value);
  const page = {
    title: TITLE,
    crumbs: crumbs(code, run),
    intro: html`SIA turns everyday words into requirements. Nothing counts before a person confirms it. <span class="mono">${run}</span>`,
  };
  const above = html`<div data-above role="status">${noticesOf(code, answer.data, problem)}</div>`;
  const openText = () => {
    text.open({ isUnsaved: hasText(state) });
    text.mayWait = true; // it is kept, and whoever goes to another program finds everything here again
  };
  if (!prompt || prompt.refused)
    return {
      ...page,
      content: html`${above}${cannot({ code, run }, loaded, prompt?.refused)}${hasText(state) && KEPT}`,
      after: openText,
    };
  return {
    ...page,
    content: html`${above}${hasText(state) && backNote(text.earlier.at)}${namesCard(answer.data, prompt.data)}${promptCard(prompt)}${answerCard(state.pasted, prompt)}
      <div data-found></div>${backTo(code, run)}`,
    after(view, showPage) {
      openText();
      const card = view.querySelector('[data-card=prompt]'); // of this page: the next one has another
      const work = {
        ...{ view, code, run, text, state, answer, prompt },
        madeFrom: prompt.data.made_from,
        isShown: () => card.isConnected,
        reload: (refused) => showPage(translatePage(code, run, refused)),
      };
      work.keep = () => {
        keep(work);
        showWhetherReady(work);
      };
      startPrompt(work, prompt.data);
      startAnswer(work);
      if (state.found) showFound(work);
      const discard = view.querySelector('[data-discard]');
      if (discard)
        discard.onclick = async () => {
          await forgetCall(work); // otherwise it would come back with the page
          if (work.isShown()) startAgain(work);
        };
    },
  };
}
const backNote = (at) =>
  html`<div class="note info" data-back><div><b>What you pasted ${timeOf(at)} is back.</b> Nothing of it was taken over yet.</div><button type="button" data-discard>Discard</button></div>`;

/* ---- When there is no prompt ---- */
function cannot({ code, run }, { answer: { data, can }, hasNoFeatures }, refused) {
  const state = (title, text, more) =>
    html`<div class="state"><h2>${title}</h2><p>${text}</p><div class="row centred">${more}${backTo(code, run)}</div></div>`;
  if (hasNoFeatures)
    return state(
      'The vision has no features yet',
      'SIA needs the users and features of the vision, to say what is new. They are in chunk C.',
      html`<a class="btn primary" href="${visionAddress(code, run)}/C">Open chunk C</a>`,
    );
  const isDone = can.save.ok && data.count.draft === 0 && data.expectations.length > 0;
  if (isDone) return state('Every expectation is translated', 'Add another one, or answer what is still to confirm.');
  const waits = data.expectations.filter(openQuestion).map(({ id }) => id);
  const more = can.save.ok && waits.length > 0 && ' Answer it in the list of the expectations.';
  return state('Nothing can be translated now', html`${refused ?? can.translate.why}${more}`);
}

/* ---- What goes into the prompt ---- */
const namesCard = ({ expectations }, { expectations: ids, waiting }) =>
  html`<section class="card" data-card="names"><h2>What goes into this prompt</h2><ul class="list">${ids.map((id) => {
    const entry = expectations.find((one) => one.id === id);
    return html`<li><span class="mono">${id}</span> <span data-text>${entry?.text}</span></li>`;
  })}</ul>${
    waiting > 0 &&
    html`<p class="small muted under" data-waiting>${waiting} more ${waiting === 1 ? 'waits' : 'wait'} for the next round.</p>`
  }</section>`;

/* ---- What the page keeps ---- */
function keep({ text, state, code, run }) {
  const { isRead: _isRead, ...kept } = state;
  if (!hasText(state) && !state.copied) return text.drop();
  // Marks alone have no name: nobody typed them, so signing out does not ask about them.
  text.keep(hasText(state) ? `${code}, translation of expectations in ${run}` : '', kept);
}
/** The answer of the call is not needed any more (RULE-CFG-34). */
const forgetCall = async ({ state, prompt }) => {
  if (state.from) await prompt.ways?.forget(state.from);
};
function startAgain(work) {
  Object.assign(work.state, emptyState(work.state.copied));
  work.keep();
  work.reload();
}

/* ---- What came back ---- */
function startAnswer(work) {
  const { state, prompt, code, run } = work;
  startReading(work, {
    ...{ address: promptAddress(code, run), more: {}, ways: prompt.ways },
    found(found) {
      Object.assign(state, withFound(state, found));
      work.keep();
      restart(work);
    },
    hasTyped: () => mayLose(state),
    dropped: () => startAgain(work),
  });
}
/** The card of the answer again, because a form sends only once, and below it what was found. */
function restart(work) {
  const { view, state, prompt } = work;
  const card = view.querySelector('[data-card=answer]');
  const next = document.createElement('div');
  show(next, answerCard(state.pasted, prompt));
  card.replaceWith(next.firstElementChild);
  startAnswer(work);
  showFound(work);
  view.querySelector('#check').focus();
}

function showFound(work) {
  const { view, state } = work;
  const place = view.querySelector('[data-found]');
  const { data } = state.found;
  show(
    place,
    html`<section class="card" data-card="check"><h2 id="check" tabindex="-1">3. Check</h2>${checksList(data.checks)}${itemsPart(data.items)}</section>
      ${data.questions.length > 0 && questionsCard(state)}
      <section class="card" data-card="show"><div role="alert" data-refused></div><div class="row"><button type="button" class="primary" data-show aria-describedby="show-why"${!isReady(state) && html` disabled`}>Show them for confirmation</button>
        <span class="small" id="show-why" role="status">${whyShow(state)}</span></div></section>`,
  );
  place.querySelector('[data-show]').onclick = ({ currentTarget }) => takeOver(work, currentTarget);
  if (data.questions.length > 0) startQuestions(work, place);
}
const isReady = (state) => state.found.can.save.ok && isReadAsItIs(state);
/** With every change of the pasted text or of an answer. */
function showWhetherReady({ view, state }) {
  const button = view.querySelector('[data-show]');
  if (!button || !state.found) return;
  button.disabled = !isReady(state);
  const why = view.querySelector('#show-why');
  const words = whyShow(state);
  if (why.textContent !== words) why.textContent = words; // a screen reader reads every change
}
/** RULE-DIS-12: who goes on without an answer accepts what was recommended, because the requirements assume it. */
function whyShow({ found: { data, can }, ...state }) {
  if (!isReadAsItIs({ ...state, found: data })) return 'You changed the answer. Read it again first.';
  if (!can.save.ok) return can.save.why;
  if (hasOtherAnswers({ ...state, found: { data } }))
    return 'These requirements assume the recommended answers, and not yours. Add your answers and ask again first.';
  return data.questions.length > 0
    ? 'The requirements assume the recommended answers.'
    : 'They wait to be confirmed then. Nothing counts yet.';
}

/** What SIA would take over, for each expectation (RULE-DIS-08, RULE-DIS-09). */
const itemsPart = (items) =>
  items.map(
    ({ expectation, understood, requirements }) =>
      html`<div class="under" data-item="${expectation}"><h3><span class="mono">${expectation}</span></h3><p data-text>${understood}</p>${
        requirements.length === 0
          ? html`<p class="muted">Only a question came back. It stays a draft until somebody answers it.</p>`
          : html`<ul class="list">${requirements.map((one) => {
              const place = placeOf(one);
              return html`<li><span class="tag">${KIND[one.kind]}</span>${
                place && html` <span class="tag">${place}</span>`
              }${one.user && html` <span class="tag">${one.user}</span>`} <span class="small muted">${actionText(one)}</span><br><span data-text>${one.text}</span></li>`;
            })}</ul>`
      }</div>`,
  );

/* ---- Questions that came back ---- */
const nameOf = (index) => `answer-${index}`;
const questionsCard = ({
  found,
  answers,
}) => html`<section class="card" data-card="questions"><h2>4. Questions that came back</h2>
  <p class="small muted above">The recommended answer is filled in. Keep it, change it, or empty the field to skip the question.</p>
  <form novalidate>${found.data.questions.map(({ expectation, question, why }, index) =>
    field({
      ...{ name: nameOf(index), label: question, type: 'lines', value: answers[index], autocomplete: 'off' },
      hint: [expectation, why].filter(Boolean).join('. '),
    }),
  )}${noticePlace}<button>Add my answers and ask again</button></form></section>`;

function startQuestions(work, place) {
  const { state, keep: keepState } = work;
  const card = place.querySelector('[data-card=questions]');
  const form = card.querySelector('form'); // of this answer: another one brings another
  card.oninput = ({ target }) => {
    state.answers[Number(target.name.slice(nameOf('').length))] = target.value;
    keepState();
  };
  startForm(card, {
    check: () =>
      Object.fromEntries(
        state.answers.map((answer, index) => [nameOf(index), problemOfAnswer(answer)]).filter(([, wrong]) => wrong),
      ),
    async send() {
      const all = answersToSend(state);
      if (all.length === 0 && state.added.length === 0)
        throw new Error('All fields are empty, so there is nothing to add.');
      const count = all.reduce((sum, { answers }) => sum + answers.length, 0);
      for (const one of all) await sendAnswers(work, one);
      await forgetCall(work); // the next prompt has the answers, so this one is over
      work.text.drop();
      say(`${count} ${count === 1 ? 'answer' : 'answers'} added. The prompt is new.`);
      if (form.isConnected) work.reload();
    },
  });
}

/** One request for each expectation. What is added already is not sent a second time (S03-5). */
async function sendAnswers(work, { id, answers }) {
  const { code, run, state, keep: keepState } = work;
  state.sending[id] ??= crypto.randomUUID();
  keepState(); // the page can be closed before the answer is there
  const versionOf = ({ data }) => data.expectations.find((one) => one.id === id)?.version;
  const body = { version: versionOf(work.answer), explanation: '', answers };
  try {
    await ask(`${apiOf(code, run)}/${id}/answers`, body, 'POST', { 'request-key': state.sending[id] });
    state.added.push(id);
    keepState();
  } catch (error) {
    if (error.status === 401 || error.code === 'other_person' || isUnclear(error)) throw error;
    delete state.sending[id];
    keepState();
    work.answer = await readAll(code, run).catch(() => work.answer); // so the same can be sent for the state of now
    const message = `${textOfRefusal(error)} Your answers are still here, and you can send them again.`;
    throw Object.assign(new Error(message), { status: error.status });
  }
}

/* ---- Taking the requirements over ---- */
const refusedNote = ({ view }, message) => show(view.querySelector('[data-refused]'), noticeOf(message, 'warn'));

async function takeOver(work, button) {
  if (button.getAttribute('aria-disabled')) return;
  button.setAttribute('aria-disabled', 'true');
  const { code, run, state } = work;
  const body = { content: state.readFrom, made_from: state.made_from, ...(state.call ? { call: state.call } : {}) };
  try {
    // The vision or a requirement can be another one since this answer was read, and the person has to see that warning first.
    // Not after a send without an answer: it can have gone well, and the same request then gets its first answer (S03-5).
    if (!state.isSent) {
      const again = await ask(`${promptAddress(code, run)}/check`, body);
      if (!button.isConnected) return;
      if (again.can.save.ok && saysOther(state.found, again)) {
        Object.assign(state, { found: again });
        work.keep();
        restart(work);
        return refusedNote(
          work,
          'Something changed since you read this answer. Look at the check above, and decide again.',
        );
      }
      state.isSent = true;
      work.keep();
    }
    await ask(`${apiOf(code, run)}/translation`, body, 'POST', { 'request-key': state.key });
  } catch (error) {
    if (!button.isConnected) return;
    if (error.status === 401 || error.code === 'other_person' || isUnclear(error)) {
      button.removeAttribute('aria-disabled');
      return refusedNote(work, `${error.message} What you pasted is still here.`);
    }
    askWhatWaits();
    // Something is another one by now, so the same answer has to be read again. The pasted text stays.
    Object.assign(state, withoutFound(state));
    work.keep();
    return work.reload(textOfRefusal(error));
  }
  await forgetCall(work);
  work.text.drop();
  say('Please confirm what SIA understood.');
  askWhatWaits();
  if (button.isConnected) location.hash = expectationsAddress(code, run);
}
