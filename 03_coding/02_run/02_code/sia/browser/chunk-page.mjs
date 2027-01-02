// The page of one chunk of a document, the same in every stage that drafts with a prompt: the prompt goes to an assistant, its
// answer comes back, SIA checks it, the person decides about the questions, corrects the text and saves it. What a stage says and
// asks in its own way, it hands over.
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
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
import { questionsCard, startQuestions } from './chunk-questions.mjs';
import { isOtherReview, startReview, withReview } from './chunk-review.mjs';
import { conflictCard, startConflict, startText, textCard } from './chunk-text.mjs';
import { emptyState, hasTyped, mayLose, ontoSaved, stateFrom, withAnswer } from './drafted.mjs';
import { notFound } from './places.mjs';

/** The notices about the chunk before that the person has read. They come back when SIA is opened again. */
const continued = new Set();

/**
 * of: what the stage gives for this chunk:
 * - code, run. name, crumbs: also until the chunk is there. item, keptName: of the text in the store, see unsaved.mjs
 * - load(): { answer: of the chunk, prompt: of readPromptWithWays or undefined, ... }. Without "answer" notThere(loaded, problem) is the page
 * - version(loaded): of the saved answers to questions. newSending(): what belongs to one sending of them
 * - title(data), intro(data), label(data): of the text. saved: what was saved, for a message. noRule: when no pack has a rule
 * - saveAddress, checkAddress: of the API. answerTo: what startReading needs. readPrompt(): the prompt again
 * - pairNote: one more sentence of the save pair while the text is not locked, or nothing.
 * - isWrongText(error): the server found a problem in the text that a check can show. after(saved): the next address
 * - notices(loaded, problem, mayAskAgain), before(data): [title, text] about the chunk before, instead(loaded, refused)
 * - look(askAgain): what the server has now, as { answer, ... }. isOther(now, loaded): whether something beside the chunk has
 *   changed. mayPrompt(loaded): whether a prompt can be read then. brought(loaded, now): what was loaded, with what is new of it
 * - addAnswers(work, answers, isShown), failedToAdd(card, error, work)
 * And only when it needs them: whyNotYet(state): why the save pair is off. read(answer, text): what else is kept of a check
 * of this text. note(state, data): above the save pair. beforeSave(work, { answer: of a check right before, next: the state with it,
 * as: the button }): gives false when nothing is to be sent yet, and shows why.
 * above(loaded), belowCheck(state), shown(state, loaded): parts of its own, the last one before the questions, and start(work): makes them work.
 * foldedAs: the words behind which the text is folded, when people seldom look at it.
 * problem: what the server said to an action. The page shows it above everything as it is now. isChanged: it said that something
 * has changed. state: what the page before had, see drafted.mjs. Without it the one of the store counts.
 */
export const chunkPage = (of, { problem, isChanged, state } = {}) =>
  loadPage({
    title: of.name,
    crumbs: of.crumbs,
    load: async () => withReview(of, await of.load()),
    page(loaded) {
      if (!loaded.answer) return of.notThere(loaded, problem);
      const text = textOf(of.item); // read now, because another tab can have changed it
      const version = of.version(loaded);
      const typed = state ? { ...state, version: state.isSent ? state.version : version } : undefined;
      const known = typed ?? stateFrom(text.earlier?.value, version);
      const { state: next, how } = ontoSaved(known, loaded.answer.data);
      const page = { of, text, loaded, problem, isChanged, isConflict: how === 'conflict' };
      if (!state && hasTyped(next)) page.backAt = text.earlier.at;
      if (how === 'saved') say('Your text is saved already.');
      if (how === 'saved_before')
        page.problem =
          'Your text was saved already, before your last changes. What you see here is not saved yet, and can be saved now.';
      return openedPage(page, next);
    },
    failed: notFound(of.code, 'run', problem),
  });

/** The page with this state. Each step shows it again, so all parts always fit together. */
function openedPage(page, state) {
  const { of, loaded, problem, isChanged, isConflict, backAt } = page;
  const { answer, prompt } = loaded;
  const { data, can } = answer;
  const isOpen = can.prompt.ok && prompt !== undefined && !prompt.refused;
  const steps = stepsIn(state, isOpen);
  const conflict = isConflict && conflictCard(page, state);
  return {
    title: of.title(data),
    crumbs: of.crumbs,
    intro: html`${badge(data.status)} ${of.intro(data)}`,
    content: html`<div data-above role="status">${of.notices(loaded, !isConflict && problem, isChanged && isOpen)}</div>${reasonNotice(data)}${
      conflict ||
      html`${backAt && backNotice(backAt)}${beforeNotice(page)}${of.above?.(loaded)}${
        isOpen
          ? html`${promptCard(prompt, packsOf(of, prompt.data))}${answerCard(state.pasted, prompt)}`
          : of.instead(loaded, prompt?.refused)
      }${!isOpen && state.pasted !== '' && KEPT}${state.checks && checkCard(page, state, steps, isOpen)}${of.shown?.(state, loaded)}${questionsCard(state, can, steps)}${textCard(page, state, steps)}`
    }`,
    after(view, showPage) {
      const work = workOf(view, showPage, page, state);
      openText(work);
      if (conflict) return startConflict(work);
      const before = view.querySelector('[data-continue]');
      if (before)
        before.onclick = () => {
          continued.add(of.item);
          before.closest('.note').remove();
          view.querySelector('h1').focus({ preventScroll: true });
        };
      const discard = view.querySelector('[data-discard]');
      if (discard)
        discard.onclick = async () => {
          await work.forgetCall(); // otherwise it would come back with the page
          if (work.isShown()) work.showState({ ...emptyState(state.copied), version: state.version });
        };
      if (isOpen) {
        startPrompt(work, prompt.data);
        startReading(work, {
          ...of.answerTo,
          ways: prompt.ways,
          found: (read) =>
            work.showState(
              { ...withAnswer(state, read, data), ...of.newSending(), ...of.read?.(read, read.data.text) },
              '#check',
            ),
          hasTyped: () => mayLose(state),
          dropped: () => work.showState({ ...emptyState(state.copied), version: state.version }),
        });
      }
      startQuestions(work);
      startReview(work);
      startText(work);
      of.start?.(work);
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
  const { of, text, loaded } = page;
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const work = {
    ...{ view, of, page, code: of.code, run: of.run, state, text },
    ...{ data: loaded.answer.data, can: loaded.answer.can, madeFrom: loaded.prompt?.data?.made_from },
    isShown: () => mark.isConnected,
    /** The answer of the call is in SIA now, or not needed any more (RULE-CFG-34). */
    forgetCall: async () => {
      if (state.from) await loaded.prompt?.ways?.forget(state.from);
    },
    /** Stores the state, with every change. */
    keep(next = state) {
      const isTyped = hasTyped(next);
      if (!isTyped && !next.copied) text.drop();
      else {
        // Marks alone have no name: nobody typed them, so signing out does not ask about them.
        text.keep(isTyped ? of.keptName : '', next);
        text.mayWait = mayWait(work.can, next);
      }
      if (next === state) work.showPair?.(); // what was pasted can decide too whether the text can be saved
    },
    /** The same page with another state. focus: a selector. problem: as for chunkPage. */
    showState(next, focus, problem) {
      work.keep(next);
      showPage(openedPage({ ...page, problem, isChanged: false, backAt: undefined, isConflict: false }, next));
      if (focus) view.querySelector(focus)?.focus();
    },
    /** Asks the server for everything again, and keeps the state. isChanged: as for chunkPage. */
    reload(problem, next = state, isChanged = false) {
      work.keep(next);
      showPage(chunkPage(of, { problem, isChanged, state: next }));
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
const REASONS = {
  needs_regeneration: [
    'This chunk needs regeneration.',
    'Its text stays until you save another one. Draft it again, or save the text as it is when it is still right.',
  ],
  rework: [
    'This chunk was sent back.',
    'Its text stays until you save another one. Correct it, or save it as it is when it is still right.',
  ],
};
const reasonNotice = ({ status, reason }) => {
  const [title, what] = REASONS[status] ?? [];
  return title && html`<div class="note bad" data-reason><div><b>${title}</b> ${reason} ${what}</div></div>`;
};

const backNotice = (
  at,
) => html`<div class="note info" data-back><div><b>What you typed ${timeOf(at)} is back.</b> It is not saved yet.</div>
  <button type="button" data-discard>Discard</button></div>`;

/** Only the validation is missing, so a person can go on (GEN-11). */
const beforeNotice = ({ of, loaded: { answer } }) => {
  const { before, status } = answer.data;
  if (!before || !answer.can.prompt.ok || status === 'validated' || continued.has(of.item)) return undefined;
  const [title, what] = of.before(answer.data);
  return html`<div class="note warn" data-before><div><b>${title}</b> ${what}</div><button type="button" data-continue>Continue anyway</button></div>`;
};

/* ---- Steps ---- */
/** The rules of the packs are a part of what leaves SIA. */
const packsOf = ({ noRule }, { packs }) =>
  html`<span class="tag" data-packs>Compliance packs: ${packs.length > 0 ? packs.join(', ') : noRule}</span>`;

const checkCard = ({ of }, state, step, isOpen) =>
  html`<section class="card" data-card="check"><h2 id="check" tabindex="-1">${step('check')}Check</h2>${checksList(state.checks)}${isOpen && of.belowCheck?.(state)}</section>`;

/* ---- Coming back to the tab ---- */
/** RULE-RUN-08: as on the questions. It asks by itself, and what somebody types stays, also the place of the keyboard. */
function whenLookedAt(work) {
  const { of, view, page, state, isShown, reload } = work;
  const isBusy = () => view.querySelector('form[aria-busy]') !== null;
  const askAgain = (address) => askOnce(address, undefined, 'GET', { unattended: '1' });
  const look = async () => {
    if (!isShown()) return document.removeEventListener('visibilitychange', look);
    if (document.hidden) return;
    const now = await of
      .look(askAgain)
      .then((found) => withReview(of, found, askAgain))
      .catch(() => undefined); // any other problem is said when the person does something
    if (!now || !isShown() || isBusy()) return;
    const { answer } = now;
    const isOther =
      answer.can.save.ok !== work.can.save.ok ||
      JSON.stringify(answer.data.seen) !== JSON.stringify(work.data.seen) ||
      isOtherReview(now, page.loaded) ||
      of.isOther(now, page.loaded);
    if (!isOther) return;
    if (!hasTyped(state)) return reload();
    // The page was opened while nothing could be saved, so it has no prompt yet. Each step shows the page again, with it.
    if (answer.can.prompt.ok && !page.loaded.prompt && of.mayPrompt(page.loaded)) {
      const prompt = await of.readPrompt().catch(() => undefined);
      if (!prompt || !isShown() || isBusy()) return; // the next look asks again
      page.loaded = { ...page.loaded, prompt };
    }
    // What was typed stays on top of the version that it began with. So a save still finds what somebody else saved.
    page.loaded = {
      ...of.brought(page.loaded, now),
      answer: { can: answer.can, data: { ...work.data, notices: answer.data.notices } },
      review: now.review?.problem ? page.loaded.review : now.review,
    };
    work.can = answer.can;
    work.text.mayWait = mayWait(work.can, state);
    show(view.querySelector('[data-above]'), of.notices(page.loaded));
    work.showPair();
  };
  document.addEventListener('visibilitychange', look);
}
