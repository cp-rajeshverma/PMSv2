// The first page of the vision: how far everything is, and the next step.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import {
  askFirst,
  documentAddress,
  notFound,
  openQuestionsPart,
  readOpenQuestions,
  startOpenQuestions,
} from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { allParts, answersText, canvasOf, hasGone, placeOfPart } from './canvas.mjs';
import {
  apiOf,
  CANVAS,
  chunkAddress,
  contextAddress,
  crumbsOf,
  missingAddress,
  noticesOf,
  questionAddress,
  readVision,
} from './places.mjs';

/** problem: what the server said to an action. The page shows it above everything as it is now. */
export const overviewPage = (code, run, problem) =>
  loadPage({
    title: CANVAS,
    crumbs: crumbsOf(code, CANVAS),
    async load() {
      askApproved(); // somebody else can have archived the project
      const answer = await readVision(code, run);
      const { document } = answer.data;
      // Before the first chunk is saved there is no document, and so no question.
      const list = document.revision ? await readOpenQuestions(code, run, document.code) : NO_QUESTIONS;
      return { answer, list };
    },
    page: ({ answer, list }) => openedPage(code, answer, list, problem),
    failed: notFound(code, 'run', problem),
  });

const NO_QUESTIONS = { questions: [], can: { update: { ok: false } }, more: false };
const QUESTIONS_TITLE = '4. ';

function openedPage(code, answer, list, problem) {
  const { data } = answer;
  const { run, steps, revision } = data;
  const text = answersText(code, run);
  const canvas = canvasOf({ code, run, answer, text, typed: text.earlier?.value });
  const place = { code, run };
  return {
    title: CANVAS,
    crumbs: crumbsOf(code, CANVAS),
    intro: `Say in your own words what you want to build. SIA turns it into a vision document of 16 sections. ${run}.`,
    content: html`<div role="status">${noticesOf(code, data, problem)}</div>${unsavedNotice(place, canvas)}${
      steps.length > 0 && (revision === null ? noAnswers(place, answer) : cardsOf(place, answer, list))
    }`,
    after(view, showPage) {
      const reload = (refused) => showPage(overviewPage(code, run, refused));
      // What was typed is not on this page, so leaving it loses nothing.
      text.open({ isUnsaved: allParts(canvas).length > 0 });
      text.mayWait = true;
      if (list.questions.length > 0)
        startOpenQuestions(view, { code, run, document: data.document.code, title: QUESTIONS_TITLE, list, reload });
      const discard = view.querySelector('[data-discard]');
      if (discard)
        discard.onclick = () => {
          text.drop();
          reload();
        };
      const take = view.querySelector('[data-take-over]');
      if (take) take.onclick = () => takeOver(place, data.take_over, reload);
    },
  };
}

/** The place of the first question that is still needed, or of the first one. */
const nextQuestion = ({ steps, progress }) => progress.missing[0] ?? steps[0].questions[0].id;

const unsavedNotice = ({ code, run }, canvas) => {
  const parts = allParts(canvas);
  return (
    parts.length > 0 &&
    html`<div class="note info" data-back><div><b>Some of your text is not saved yet.</b> It is from ${timeOf(canvas.text.earlier.at)}: ${listOf(parts)}.</div>
      <a class="btn" href="${questionAddress(code, run, placeOfPart(parts[0], canvas.data))}">Open the questions</a>
      ${/* a text that can only be copied has to be seen first */ !hasGone(canvas) && html`<button type="button" data-discard>Discard</button>`}</div>`
  );
};
/* ---- Before the first save ---- */
const noAnswers = ({ code, run }, { data, can }) => html`<div class="state"><h2>No answers yet</h2>
  <p>There are ${data.progress.questions} questions in ${data.steps.length} steps. You do not have to answer them all at once, and no technical knowledge is needed.</p>
  <div class="row centred"><a class="btn primary" href="${questionAddress(code, run, nextQuestion(data))}">${
    can.save.ok ? 'Start with the questions' : 'See the questions'
  }</a>${can.take_over.ok && html`<button type="button" data-take-over>Take over the answers of ${data.take_over}</button>`}</div>
  ${!can.save.ok && html`<p class="under" data-why>${can.save.why}</p>`}</div>`;

/** RULE-VIS-06. from: the run that the question names, and that is sent. */
function takeOver({ code, run }, from, reload) {
  const key = crypto.randomUUID(); // one for this question: when only the answer was lost, nothing is copied twice (S03-5)
  return askFirst({
    title: `Take over the answers of ${from}?`,
    confirm: 'Take over',
    content: html`<p>All answers and volumes of ${from} are copied, also what was answered later. You can change them here, and ${from} stays as it is. Its draft is not copied.</p>`,
    said: `Answers of ${from} taken over.`,
    send: () => ask(`${apiOf(code, run)}/answers/take-over`, { from }, 'POST', { 'request-key': key }),
    reload,
  });
}

/* ---- After it ---- */
const cardsOf = (place, answer, list) =>
  html`${answersCard(place, answer)}${missingCard(place, answer)}${visionCard(place, answer)}${openQuestionsPart(QUESTIONS_TITLE, list)}${contextCard(place)}`;

const answersCard = ({ code, run }, { data, can }) => {
  const { answered, questions, missing } = data.progress;
  const words = `${answered} of ${questions} questions answered`;
  const link = (id) => html`<a href="${questionAddress(code, run, id)}">${id}</a>`;
  return html`<section class="card" data-card="answers"><h2>1. Your answers <span class="tag">${data.revision}</span></h2>
    <p class="num">${words}</p><progress class="under" value="${answered}" max="${questions}" aria-label="${words}"></progress>
    <p class="under">${
      missing.length > 0
        ? html`Still needed: ${missing.map((id, index) => html`${index > 0 && ', '}${link(id)}`)}`
        : badge('completed', 'Everything needed is answered')
    }</p>${data.later.length > 0 && laterLine({ code, run }, data.later)}
    <p class="small muted under">Saved ${timeOf(data.saved.at)}, ${data.saved.by}</p>
    <a class="btn under" href="${questionAddress(code, run, nextQuestion(data))}">${
      can.save.ok ? 'Open the questions' : 'See the questions'
    }</a>${!can.save.ok && html`<p class="small muted under" data-why>${can.save.why}</p>`}</section>`;
};
const laterLine = ({ code, run }, later) =>
  html`<p class="under"><a href="${questionAddress(code, run, 'later')}">${later.length} ${
    later.length === 1 ? 'question' : 'questions'
  } answered later</a></p>`;

const missingCard = (
  { code, run },
  { can },
) => html`<section class="card" data-card="missing"><h2>2. Ask me what is missing</h2>
  <p>Up to 4 questions come back, each with a recommended answer. You can ask more than once, or go on without.</p>${
    can.ask.ok
      ? html`<a class="btn" href="${missingAddress(code, run)}">Ask me what is missing</a>`
      : html`<p class="small muted under" data-why>${can.ask.why}</p>`
  }</section>`;

/** Every chunk can be opened, also to read. What comes next is a button. */
const visionCard = (
  { code, run },
  { data: { document }, can },
) => html`<section class="card" data-card="vision"><h2>3. The vision <span class="tag mono">${document.code}</span>${
  document.revision &&
  html` <span class="tag">${document.revision}</span> <a class="small" href="${documentAddress(code, run, document.code)}">Read<span class="sr"> the vision</span></a>`
}</h2>
  <div class="chunks">${document.chunks.map(
    ({ code: chunk, title, name, status }) =>
      html`<a class="chunk" href="${chunkAddress(code, run, chunk)}"><b>${chunk}</b><span class="small muted">${title} ${name}</span>${badge(status)}</a>`,
  )}</div>${can.draft.ok ? nextChunk({ code, run }, document.chunks) : html`<p class="small muted under" data-why>${can.draft.why}</p>`}</section>`;
const NEXT = { not_started: '', needs_regeneration: ' again', rework: ' again' };
const nextChunk = (place, chunks) => {
  const next = chunks.find(({ status }) => status in NEXT);
  return (
    next &&
    html`<div class="row under"><a class="btn" data-next href="${chunkAddress(place.code, place.run, next.code)}">Draft chunk ${next.code}${NEXT[next.status]}</a></div>`
  );
};

const contextCard = ({ code, run }) => html`<section class="card" data-card="context"><h2>5. For the next stage</h2>
  <p>Goals, users, features, volumes and technical givens of the saved vision. The next stage starts with them.</p>
  <a class="btn" href="${contextAddress(code, run)}">See what the next stage gets</a></section>`;
