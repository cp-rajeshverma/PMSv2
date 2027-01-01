// The expectations of one run (DIS-01, DIS-03 to DIS-05): what SIA understood and waits for an answer, and below it what people
// want. All of it is one page, and what is typed is one text in the store.
import { askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { listOf } from '../../../../00_foundation/02_code/packages/browser/words.mjs';
import { notFound } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { startCards, waitingPart } from './cards.mjs';
import { takeOver } from './dialogs.mjs';
import { firstView, listCard, startList } from './list.mjs';
import {
  allOf,
  crumbsOf,
  noticesOf,
  PACKS,
  packsAddress,
  readAll,
  TITLE,
  translateAddress,
  visionAddress,
} from './places.mjs';
import { conflictCard, savePair, sendExpectations, showSavePair, startConflict, wrongFields } from './save.mjs';
import { hasChanges, isTyped, isUnsaved, namesOf, nothingTyped, ontoSaved } from './typed.mjs';
import { isWaiting } from './words.mjs';

/** name: of the person who is signed in, for "Raised by". problem: what the server said to an action. */
export const expectationsPage = (code, run, { name, problem }) =>
  loadPage({
    title: TITLE,
    crumbs: crumbsOf(code, TITLE),
    load: () => readAll(code, run),
    page(answer) {
      const text = textOf(`discovery/${code}/${run}/expectations`); // read now, because another tab can have changed it
      const kept = text.earlier && isTyped(text.earlier.value) ? text.earlier : undefined;
      const { typed, differs } = ontoSaved(answer.data, kept?.value ?? nothingTyped(name));
      if (kept && !isUnsaved(typed)) text.drop();
      return openedPage({
        ...{ code, run, name, text, answer, typed, differs, problem },
        ...{ backAt: kept && isUnsaved(typed) ? kept.at : undefined, ui: firstView() },
      });
    },
    failed: notFound(code, 'run', problem),
  });

/**
 * page: { code, run, name, text: of the store, answer: of readExpectations, typed, differs, ui: of list.mjs, and only once
 * problem: on top, notice: beside the save pair, conflict: who was faster, backAt: when the text was typed, offer: a new feature
 * that was confirmed }.
 */
function openedPage(given) {
  const page = { ...given, isFixed: given.differs.length > 0 };
  const { code, run, answer, typed, ui } = page;
  const { data } = answer;
  const isEmpty = data.expectations.length === 0 && !hasChanges(typed) && !ui.isAdding && !page.isFixed;
  return {
    title: TITLE,
    crumbs: crumbsOf(code, TITLE),
    intro: html`What people want, in their own words, and what SIA understood. <span class="mono">${run}</span>${
      data.revision && html` <span class="tag">${data.revision}</span>`
    }`,
    actions: html`<a class="btn" href="${packsAddress(code, run)}">${PACKS}</a>`,
    content: html`<div data-above role="status">${noticesOf(code, data, page.problem)}</div>${offerNote(page)}${
      page.isFixed ? conflictCard(page) : backNote(page)
    }${
      isEmpty
        ? emptyState(answer)
        : html`${!page.isFixed && translateNote(page)}${!page.isFixed && waitingPart(page)}<form novalidate>${listCard(page)}
          ${noticePlace}<div data-save-pair>${savePair(page)}</div></form>`
    }`,
    after(view, showPage) {
      const work = workOf(view, showPage, page);
      openText(page);
      if (page.isFixed) startConflict(view, work);
      startCards(view, work);
      const on = (selector, act) => {
        const button = view.querySelector(selector);
        if (button) button.onclick = act;
      };
      on('[data-first]', () => {
        ui.isAdding = true;
        work.show({}, '[name=wish]');
      });
      on('[data-take-over]', () => takeOver(work, data.take_over));
      on('[data-discard]', () => {
        page.typed = nothingTyped(page.name);
        work.keep();
        work.show({}, '#list');
      });
      if (!isEmpty) startWriting(view, work);
      whenLookedAt(view, work);
    },
  };
}

function startWriting(view, work) {
  const { page } = work;
  const element = view.querySelector('form');
  const isBusy = () => element.hasAttribute('aria-busy');
  const form = startForm(view, {
    check: () => wrongFields(page),
    send: (_values, button) => sendExpectations(work, button?.dataset.save),
  });
  if (page.notice) show(view.querySelector('[data-notice]'), noticeOf(page.notice));
  startList(view, work, {
    ...{ form, isBusy },
    changed(typed) {
      page.typed = typed;
      work.keep();
      showSavePair(view, page);
    },
  });
}

/** What the parts of the page need. */
function workOf(view, showPage, page) {
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const isShown = () => mark.isConnected;
  const work = {
    page,
    isShown,
    keep: () => keep(page),
    /** The same page with something else. What was said once is not said again. focus: a selector. */
    show(change, focus) {
      const once = { problem: undefined, notice: undefined, conflict: undefined, backAt: undefined, offer: undefined };
      showPage(openedPage({ ...page, ...once, ...change }));
      if (focus) (view.querySelector(focus) ?? view.querySelector('h1')).focus();
    },
    /** What is typed stays on top of it. A list whose filter has nothing any more shows all. */
    showAnswer(answer, { said, focus, offer }) {
      const { typed, differs } = ontoSaved(answer.data, page.typed);
      page.typed = typed;
      keep(page);
      if (said) say(said);
      const waits = answer.data.expectations.some(isWaiting);
      const next = waits ? '[data-waiting] h2' : '#list';
      work.show({ answer, typed, differs, offer }, focus === 'next' ? next : focus);
    },
    /** The server has something else than the page shows. */
    async reload(problem) {
      const answer = await readAll(page.code, page.run).catch(() => undefined);
      if (!isShown()) return;
      if (!answer) return showPage(expectationsPage(page.code, page.run, { name: page.name, problem }));
      work.showAnswer(answer, {});
      if (!problem) return;
      show(view.querySelector('[data-above]'), noticesOf(page.code, answer.data, problem));
      const said = view.querySelector('[data-problem]');
      said.tabIndex = -1;
      said.focus(); // what was pressed is gone with the page before
    },
  };
  return work;
}

/* ---- What was typed ---- */
/** While nobody can save, or only a dialog was open, leaving asks nothing. The text stays in the browser. */
const mayWait = ({ answer, typed }) => !answer.can.save.ok || !hasChanges(typed);
function keep(page) {
  const { text, typed, code, run } = page;
  if (!isUnsaved(typed)) return text.drop();
  text.keep(`${code}, expectations in ${run}`, typed);
  text.mayWait = mayWait(page);
}
function openText(page) {
  page.text.open({ isUnsaved: isUnsaved(page.typed) });
  page.text.mayWait = mayWait(page);
}
const backNote = ({ backAt, typed }) => {
  if (!backAt) return undefined;
  const names = namesOf(typed);
  const what =
    names.length > 0
      ? `It is not saved yet: ${listOf(names)}.`
      : 'You typed it in a dialog. It is there again when you open the same one.';
  return html`<div class="note info" data-back><div><b>Your text from ${timeOf(backAt)} is back.</b> ${what}</div><button type="button" data-discard>Discard</button></div>`;
};

/* ---- What stands above ---- */
const offerNote = ({ offer, code, run }) =>
  offer &&
  html`<div class="note info" data-offer><div><b>${offer} is confirmed as a new feature.</b> The text of the vision does not know it yet. Nothing there changes by itself.</div><a class="btn" href="${visionAddress(code, run)}">Open the vision</a></div>`;

const translateNote = ({ code, run, answer: { data, can } }) => {
  const { draft } = data.count;
  if (draft === 0 || !can.save.ok) return undefined;
  const words = `${draft} ${draft === 1 ? 'expectation is' : 'expectations are'} not translated yet.`;
  // Also when it is not possible now: that page says what is missing, with the way there.
  return html`<div class="note info" data-translate><div><b>${words}</b> ${can.translate.why}</div><a class="btn" href="${translateAddress(code, run)}">Translate</a></div>`;
};

const emptyState = ({ data: { take_over: earlier }, can }) => html`<div class="state"><h2>No expectations yet</h2>
  <p>Write down what people want, one wish in each entry. For example: managers should be able to approve on their phone.</p>${
    can.save.ok
      ? html`<div class="row centred"><button type="button" class="primary" data-first>Add an expectation</button>${
          can.take_over.ok &&
          earlier &&
          html`<button type="button" data-take-over>Take over the expectations of ${earlier.run}</button>`
        }</div>`
      : html`<p class="under" data-why>${can.save.why}</p>`
  }</div>`;

/* ---- Coming back to the tab ---- */
/** The same button or field on the next page, or undefined when the keyboard is somewhere else. */
function selectorOf(view, element) {
  if (!element || !view.contains(element)) return undefined;
  if (element.id) return `#${CSS.escape(element.id)}`;
  const data = [...element.attributes].find(({ name }) => name.startsWith('data-'));
  return data ? `[${data.name}="${CSS.escape(data.value)}"]` : 'h1';
}
/**
 * RULE-RUN-08: the run can have been deactivated, or a colleague can have decided something. The page asks by itself, so it does
 * not keep the session alive. While somebody types or a dialog is open, only what can be done is brought up to date.
 */
function whenLookedAt(view, work) {
  const { page } = work;
  const look = async () => {
    if (!work.isShown()) return document.removeEventListener('visibilitychange', look);
    if (document.hidden || page.isFixed) return;
    const answer = await askOnce(allOf(page.code, page.run), undefined, 'GET', { unattended: '1' }).catch(
      () => undefined, // any other problem is said when the person does something
    );
    if (!answer || !work.isShown() || view.querySelector('[aria-busy]')) return;
    if (JSON.stringify(answer) === JSON.stringify(page.answer)) return;
    if (!isUnsaved(page.typed) && !document.querySelector('dialog'))
      return work.showAnswer(answer, { focus: selectorOf(view, document.activeElement) });
    page.answer = { ...page.answer, can: answer.can };
    page.text.mayWait = mayWait(page);
    show(view.querySelector('[data-above]'), noticesOf(page.code, answer.data));
    const pair = view.querySelector('[data-save-pair]');
    if (pair) show(pair, html`${savePair(page)}`);
  };
  document.addEventListener('visibilitychange', look);
}
