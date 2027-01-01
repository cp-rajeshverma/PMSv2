// One chunk of the draft (VIS-04): the prompt goes to an assistant, its answer comes back, SIA checks it, the person decides
// about the questions, corrects the text and saves it. The steps are those of every chunk page of SIA.
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import {
  answerCard,
  checksList,
  KEPT,
  promptCard,
  startPrompt,
  startReading,
} from '../../../../00_foundation/02_code/packages/browser/prompt.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { notFound } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { unsavedParts } from './canvas.mjs';
import { questionsCard, startQuestions } from './chunk-questions.mjs';
import { conflictCard, startConflict, startText, textCard } from './chunk-text.mjs';
import { emptyState, hasTyped, mayLose, ontoSaved, stateFrom, withAnswer } from './drafted.mjs';
import { newSending } from './later-answers.mjs';
import {
  apiOf,
  backToCanvas,
  chunkAddress,
  crumbsBehindCanvas,
  noticesOf,
  questionAddress,
  readVision,
} from './places.mjs';
import { answerTo, readPromptOf, saveFirst, typedAnswers } from './saved-answers.mjs';

const apiOfChunk = (code, run, chunk) => `${apiOf(code, run)}/chunks/${chunk}`;
/** The notices about the chunk before that the person has read. They come back when SIA is opened again. */
const continued = new Set();

/**
 * problem: what the server said to an action. The page shows it above everything as it is now. state: what the page before
 * had, see drafted.mjs. Without it the one of the store counts.
 */
export const chunkPage = (code, run, chunk, { problem, state } = {}) =>
  loadPage({
    title: `Chunk ${chunk}`,
    crumbs: crumbsBehindCanvas(code, run, `Chunk ${chunk}`),
    async load() {
      const [vision, answer] = await Promise.all([
        readVision(code, run),
        ask(apiOfChunk(code, run, chunk)).catch((error) => ({ error })),
      ]);
      if (vision.data.steps.length === 0) return { vision }; // the library is not loaded, and a notice says so
      if (answer.error) throw answer.error;
      const unsaved = unsavedParts(typedAnswers(code, vision));
      if (!answer.can.prompt.ok || unsaved.length > 0) return { vision, answer, unsaved };
      return { vision, answer, unsaved, prompt: await readPromptOf(code, run, chunk) };
    },
    page(loaded) {
      if (!loaded.answer) return notLoadedYet(code, run, chunk, loaded.vision);
      const text = textOf(`vision/${code}/${run}/${chunk}`); // read now, because another tab can have changed it
      const { version } = loaded.vision.data;
      const typed = state ? { ...state, version: state.isSent ? state.version : version } : undefined;
      const known = typed ?? stateFrom(text.earlier?.value, version);
      const { state: next, how } = ontoSaved(known, loaded.answer.data);
      const page = { code, run, chunk, text, loaded, problem, isConflict: how === 'conflict' };
      if (!state && hasTyped(next)) page.backAt = text.earlier.at;
      if (how === 'saved') say('Your text is saved already.');
      if (how === 'saved_before')
        page.problem =
          'Your text was saved already, before your last changes. What you see here is not saved yet, and can be saved now.';
      return openedPage(page, next);
    },
    failed: notFound(code, 'run', problem),
  });

const notLoadedYet = (code, run, chunk, { data }) => ({
  title: `Chunk ${chunk}`,
  crumbs: crumbsBehindCanvas(code, run, `Chunk ${chunk}`),
  content: html`<div role="status">${noticesOf(code, data)}</div>${backToCanvas(code, run)}`,
});

/** The page with this state. Each step shows it again, so all parts always fit together. */
function openedPage(page, state) {
  const { code, run, chunk, loaded, problem, isConflict, backAt } = page;
  const { answer, unsaved, prompt } = loaded;
  const { data, can } = answer;
  const isOpen = can.prompt.ok && unsaved.length === 0 && prompt !== undefined && !prompt.refused;
  const steps = stepsIn(state, isOpen);
  const conflict = isConflict && conflictCard(page, state);
  return {
    title: `Chunk ${chunk}: ${data.name}`,
    crumbs: crumbsBehindCanvas(code, run, `Chunk ${chunk}`),
    intro: html`${badge(data.status)} <span class="mono">${data.document}</span> ${data.seen?.revision} · ${data.title} · ${run}`,
    content: html`<div data-above role="status">${noticesOfChunk(page, !isConflict && problem)}</div>${reasonNotice(data)}${
      conflict ||
      html`${backAt && backNotice(backAt)}${beforeNotice(page)}${
        isOpen
          ? html`${promptCard(prompt, packsOf(prompt.data))}${answerCard(state.pasted, prompt)}`
          : insteadOf(page, prompt?.refused)
      }${!isOpen && state.pasted !== '' && KEPT}${state.checks && checkCard(state, steps)}${questionsCard(state, can, steps)}${textCard(page, state, steps)}`
    }`,
    after(view, showPage) {
      const work = workOf(view, showPage, page, state);
      openText(work);
      if (conflict) return startConflict(work);
      const before = view.querySelector('[data-continue]');
      if (before)
        before.onclick = () => {
          continued.add(chunkAddress(code, run, chunk));
          before.closest('.note').remove();
          view.querySelector('h1').focus({ preventScroll: true });
        };
      const discard = view.querySelector('[data-discard]');
      if (discard)
        discard.onclick = async () => {
          if (state.from) await prompt?.ways?.forget(state.from); // otherwise it would come back with the page
          if (work.isShown()) work.showState({ ...emptyState(state.copied), version: state.version });
        };
      if (isOpen) {
        startPrompt(work, prompt.data);
        startReading(work, {
          ...answerTo(code, run, chunk),
          ways: prompt.ways,
          found: (read) => work.showState({ ...withAnswer(state, read, data), ...newSending() }, '#check'),
          hasTyped: () => mayLose(state),
          dropped: () => work.showState({ ...emptyState(state.copied), version: state.version }),
        });
      }
      startQuestions(work);
      startText(work);
      whenLookedAt(work);
    },
  };
}

/** Numbers of the cards, because not every one is there each time. */
function stepsIn({ checks, questions }, isOpen) {
  const cards = [
    ...(isOpen ? ['prompt', 'answer'] : []),
    checks && 'check',
    questions.length > 0 && 'questions',
    'text',
  ];
  const there = cards.filter(Boolean);
  return (name) => (there.length > 1 ? `${there.indexOf(name) + 1}. ` : '');
}

/** What the parts of the page need. */
function workOf(view, showPage, page, state) {
  const { code, run, chunk, text, loaded } = page;
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const work = {
    ...{ view, page, code, run, chunk, state, text },
    ...{ data: loaded.answer.data, can: loaded.answer.can, madeFrom: loaded.prompt?.data?.made_from },
    isShown: () => mark.isConnected,
    /** The answer of the call is in SIA now, or not needed any more (RULE-CFG-34). */
    forgetCall: async () => {
      if (state.from) await loaded.prompt?.ways?.forget(state.from);
    },
    /** Stores the state, with every change. */
    keep(next = state) {
      const isTyped = hasTyped(next);
      if (!isTyped && !next.copied) return text.drop();
      // Marks alone have no name: nobody typed them, so signing out does not ask about them.
      text.keep(isTyped ? `${code}, chunk ${chunk} of the vision in ${run}` : '', next);
      text.mayWait = mayWait(work.can, next);
    },
    /** The same page with another state. focus: a selector. problem: as for chunkPage. */
    showState(next, focus, problem) {
      work.keep(next);
      showPage(openedPage({ ...page, problem, backAt: undefined, isConflict: false }, next));
      if (focus) view.querySelector(focus)?.focus();
    },
    /** Asks the server for everything again, and keeps the state. */
    reload(problem, next = state) {
      work.keep(next);
      showPage(chunkPage(code, run, chunk, { problem, state: next }));
    },
  };
  return work;
}
/** Leaving asks only for a text that can be saved. Whatever else is here comes back with the page. */
const mayWait = (can, { draft }) => !can.save.ok || draft === undefined;
function openText({ text, state, can }) {
  const isKept = hasTyped(state) || state.copied !== undefined;
  if (!isKept) text.drop(); // for example after a save whose answer was lost
  text.open({ isUnsaved: isKept });
  text.mayWait = mayWait(can, state);
}

/* ---- Above the steps ---- */
/** What the server says about the run comes with the way to the runs. */
const noticesOfChunk = ({ code, loaded: { vision, answer } }, problem) => {
  const ofRun = vision.data.notices.map(({ text }) => text);
  const own = answer.data.notices.filter(({ text }) => !ofRun.includes(text));
  return html`${noticesOf(code, vision.data, problem)}${own.map(
    ({ kind, text }) => html`<div data-own-notice>${noticeOf(text, kind)}</div>`,
  )}`;
};

const REASONS = {
  needs_regeneration: [
    'This chunk needs regeneration.',
    'Its text stays until you save another one. Draft it again, or save the text as it is when it is still right.',
  ],
  rework: ['This chunk was sent back.', 'Its text stays until you save another one.'],
};
const reasonNotice = ({ status, reason }) => {
  const [title, what] = REASONS[status] ?? [];
  return title && html`<div class="note bad" data-reason><div><b>${title}</b> ${reason} ${what}</div></div>`;
};

const backNotice = (
  at,
) => html`<div class="note info" data-back><div><b>What you typed ${timeOf(at)} is back.</b> It is not saved yet.</div>
  <button type="button" data-discard>Discard</button></div>`;

/** RULE-VIS-13: only the validation is missing, so a person can go on. */
const beforeNotice = ({ code, run, chunk, loaded: { answer } }) => {
  const { before } = answer.data;
  if (
    !before ||
    !answer.can.prompt.ok ||
    answer.data.status === 'validated' ||
    continued.has(chunkAddress(code, run, chunk))
  )
    return undefined;
  const isEmpty = before.status === 'not_started';
  return html`<div class="note warn" data-before><div><b>Chunk ${before.chunk} ${isEmpty ? 'has no text' : 'is not validated'} yet.</b> ${
    isEmpty ? 'You can still draft this one now.' : 'If it changes, this chunk may need regeneration.'
  }</div><button type="button" data-continue>Continue anyway</button></div>`;
};

/** Why there is no prompt, and what comes first. refused: what the server said when it was asked for the prompt. */
function insteadOf({ code, run, chunk, loaded: { vision, answer, unsaved } }, refused) {
  const { data, can } = answer;
  const state = (title, text, action) =>
    html`<div class="state" data-instead><h2>${title}</h2><p>${text}</p><div class="row centred">${action}</div></div>`;
  // The run or the role: the notices and the save pair say it too, so a chunk with a text needs no more words.
  if (!vision.can.save.ok)
    return data.text === null && state('This chunk has no text yet', vision.can.save.why, backToCanvas(code, run));
  const { missing } = vision.data.progress;
  if (missing.length > 0)
    return state(
      'Some answers are still missing',
      html`The draft needs ${missing.map(
        (id, index) => html`${index > 0 && ', '}<a href="${questionAddress(code, run, id)}">${id}</a>`,
      )}.`,
      html`<a class="btn primary" href="${questionAddress(code, run, missing[0])}">Open the questions</a>`,
    );
  if (unsaved.length > 0) return saveFirst({ code, run }, unsaved, vision.data);
  const why = refused ?? can.prompt.why;
  const first = vision.data.document.chunks.find(
    ({ code: one }) => one < chunk && new RegExp(`\\b${one}\\b`).test(why),
  );
  return state(
    first ? 'Another chunk comes first' : 'Nothing can be drafted now',
    why,
    first
      ? html`<a class="btn primary" href="${chunkAddress(code, run, first.code)}">Open chunk ${first.code}</a>`
      : backToCanvas(code, run),
  );
}

/* ---- Steps ---- */
/** RULE-VIS-27: the rules of the packs are a part of what leaves SIA. */
const packsOf = ({ packs }) =>
  html`<span class="tag" data-packs>Compliance packs: ${packs.length > 0 ? packs.join(', ') : 'no rule for the vision'}</span>`;

const checkCard = ({ checks }, step) =>
  html`<section class="card" data-card="check"><h2 id="check" tabindex="-1">${step('check')}Check</h2>${checksList(checks)}</section>`;

/* ---- Coming back to the tab ---- */
/** RULE-RUN-08: as on the questions. It asks by itself, and what somebody types stays, also the place of the keyboard. */
function whenLookedAt(work) {
  const { code, run, chunk, view, page, state, isShown, reload } = work;
  const isBusy = () => view.querySelector('form[aria-busy]') !== null;
  const askAgain = (address) => askOnce(address, undefined, 'GET', { unattended: '1' });
  const look = async () => {
    if (!isShown()) return document.removeEventListener('visibilitychange', look);
    if (document.hidden) return;
    const found = await Promise.all([askAgain(apiOf(code, run)), askAgain(apiOfChunk(code, run, chunk))]).catch(
      () => undefined, // any other problem is said when the person does something
    );
    if (!found || !isShown() || isBusy()) return;
    const [vision, answer] = found;
    const isOther =
      answer.can.save.ok !== work.can.save.ok ||
      JSON.stringify(answer.data.seen) !== JSON.stringify(work.data.seen) ||
      vision.data.version !== page.loaded.vision.data.version;
    if (!isOther) return;
    if (!hasTyped(state)) return reload();
    // The page was opened while nothing could be saved, so it has no prompt yet. Each step shows the page again, with it.
    if (answer.can.prompt.ok && page.loaded.unsaved.length === 0 && !page.loaded.prompt) {
      const prompt = await readPromptWithWays(code, run, chunk).catch(() => undefined);
      if (!prompt || !isShown() || isBusy()) return; // the next look asks again
      page.loaded = { ...page.loaded, prompt };
    }
    // What was typed stays on top of the version that it began with. So a save still finds what somebody else saved.
    page.loaded = {
      ...page.loaded,
      vision: { ...vision, data: { ...page.loaded.vision.data, notices: vision.data.notices } },
    };
    page.loaded.answer = { can: answer.can, data: { ...work.data, notices: answer.data.notices } };
    work.can = answer.can;
    work.text.mayWait = mayWait(work.can, state);
    show(view.querySelector('[data-above]'), noticesOfChunk(page));
    work.showPair();
  };
  document.addEventListener('visibilitychange', look);
}
