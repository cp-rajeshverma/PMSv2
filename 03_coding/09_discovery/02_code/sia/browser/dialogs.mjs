// The dialogs of the expectations. Each asks for one decision and sends it with the version that the person saw, so nobody
// decides about something that they did not see (RULE-DIS-05).
// work: of expectations.mjs, { page: { code, run, answer, typed }, keep(), isShown(), showAnswer(answer, { said, focus, offer }),
// reload(problem) }.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { isUnclear, textOfRefusal } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { apiOf, apiOfRun, readAll, whole } from './places.mjs';
import { problemsOf, withDialog } from './typed.mjs';
import { affectedText, earlierOf, openQuestion, toConfirm } from './words.mjs';

const LONGEST = 2000;
const NEXT = 'next'; // the card after this one, or the list
const entryIn = (answer, id) => answer.data.expectations.find((one) => one.id === id);
const linkIn = (answer, id) =>
  answer.data.expectations.flatMap(({ requirements }) => requirements).find((one) => one.requirement.id === id);
const areaField = (one) => field({ type: 'lines', autocomplete: 'off', value: '', ...one });
const tooLong = (text, most) => [...text.replace(/\r\n?/g, '\n')].length > most;

/**
 * send(values, answer, key): answer is what is known now, and key the one of this sending. kept: the name of the field whose text
 * is kept in the browser, and then the dialog never closes by itself. isOpen(answer): whether the same can still be done.
 * fields: how the server calls a field, { explanation: 'words' }.
 * shown(answer): what the person looks at while deciding. After somebody else was faster the dialog shows that of now.
 */
async function decide(
  work,
  { name, kept, fields = {}, isOpen = () => false, shown = () => '', send, done, content, ...given },
) {
  const { code, run } = work.page;
  const address = location.hash;
  const refused = new AbortController();
  let known = work.page.answer;
  let key = crypto.randomUUID();
  let result;
  let problem;
  let isOld = false; // the server has something else than the page shows
  const remember = (text) => {
    work.page.typed = withDialog(work.page.typed, name, text);
    work.keep();
  };
  let place; // of what is saved now
  const isDone = await openDialog({
    ...given,
    content: html`${content}<div data-now></div>`,
    signal: refused.signal,
    start(dialog) {
      place = dialog.querySelector('[data-now]');
      if (!kept) return;
      const input = dialog.querySelector(`[name="${kept}"]`);
      if (work.page.typed.dialogs[name]) input.value = work.page.typed.dialogs[name];
      input.addEventListener('input', () => remember(input.value));
    },
    async send(values) {
      try {
        result = await send(values, known, key);
      } catch (error) {
        if (error.status === 401 || error.code === 'other_person') throw error;
        isOld = true;
        if (isUnclear(error)) throw error; // nobody knows whether it was done, and the same can be sent again
        key = crypto.randomUUID();
        if (error.fields)
          error.fields = Object.fromEntries(
            Object.entries(error.fields).map(([one, text]) => [fields[one] ?? one, text]),
          );
        if (error.status === 400) throw error;
        problem = textOfRefusal(error);
        if (!kept) {
          refused.abort();
          throw error;
        }
        const before = shown(known);
        known = await readAll(code, run).catch(() => known);
        const now = shown(known);
        // Nobody decides about something that they did not see.
        if (now && now !== before)
          show(place, html`<div class="note warn"><div><b>Saved now:</b> <span data-text>${now}</span></div></div>`);
        error.message = `${problem} ${
          isOpen(known)
            ? 'Your text is still here. Send it again if it still fits.'
            : 'This is not possible any more. Copy your text if you still need it.'
        }`;
        throw error;
      }
    },
  });
  // Another address: the text stays in the browser, and is there again in the same dialog.
  if (kept && (isDone || location.hash === address)) remember('');
  if (isDone || isOld) askWhatWaits();
  if (!work.isShown()) return;
  if (!isDone) return isOld && work.reload(problem);
  return work.showAnswer(await whole(code, run, result).catch(() => result), done);
}

const headers = (key) => ({ 'request-key': key });
const marked = (requirement) =>
  html`<p class="above"><span class="mono">${requirement.id}</span> <span data-text>${requirement.text}</span></p>`;
/** What each requirement means once it is confirmed. */
function effectOf(link) {
  const { relation, requirement, today, affects } = link;
  const what = {
    covers: `It is there already. ${requirement.id} is only connected with this expectation.`,
    ends: `${requirement.id} does not count any more. It stays readable.`,
    brings: today && `It replaces ${today.id}, which stays readable.`,
  }[relation];
  const text = [what, affectedText(affects, earlierOf(link))].filter(Boolean).join(' ');
  return html`${marked(requirement)}${text && html`<p class="small muted">${text}</p>`}`;
}

/** RULE-DIS-15: for oneself, or on behalf of the person who asked. Both names are kept. */
export function confirmAll(work, id) {
  const { raised_by: raised } = entryIn(work.page.answer, id);
  const links = toConfirm(entryIn(work.page.answer, id));
  return decide(work, {
    title: `Confirm ${id}?`,
    confirm: 'Yes, confirm',
    content: html`${links.map(effectOf)}${field({
      ...{ name: 'behalf', label: 'On whose behalf?', value: raised, autocomplete: 'off', longest: 80 },
      hint: 'Your own name is kept too. Empty the field when you confirm it for yourself.',
    })}`,
    fields: { on_behalf_of: 'behalf' },
    send: ({ behalf }, answer) =>
      ask(`${apiOf(work.page.code, work.page.run)}/${id}/confirm`, {
        version: entryIn(answer, id).version,
        requirements: links.map(({ requirement }) => ({ id: requirement.id, version: requirement.version })),
        on_behalf_of: behalf.trim(),
      }),
    done: { said: `${id} confirmed.`, focus: NEXT },
  });
}

const decideAbout = (work, id, decision, reason) =>
  ask(`${apiOfRun(work.page.code, work.page.run)}/requirements/${id}/decide`, {
    ...{ version: linkIn(work.page.answer, id).requirement.version, decision, reason },
  });

/** RULE-DIS-16: for oneself, so nobody is asked on whose behalf. */
export function confirmFeature(work, id) {
  const link = linkIn(work.page.answer, id);
  return decide(work, {
    title: `Confirm the new feature ${id}?`,
    confirm: 'Confirm the new feature',
    content: html`${effectOf(link)}<p class="above">You confirm this as product owner. The vision does not know the feature yet, and nothing there changes by itself.</p>`,
    send: () => decideAbout(work, id, 'confirm', ''),
    done: { said: `${id} confirmed.`, focus: NEXT, offer: id },
  });
}
export function declineFeature(work, id) {
  return decide(work, {
    title: `Decline ${id}?`,
    confirm: 'Decline',
    content: html`${marked(linkIn(work.page.answer, id).requirement)}${areaField({
      ...{ name: 'why', label: 'Why not?', hint: 'The person who asked reads it. Up to 500 characters.' },
    })}`,
    check: ({ why }) =>
      why.trim() === '' || tooLong(why, 500) ? { why: 'Say why it is declined, in up to 500 characters.' } : {},
    ...{ name: `decline ${id}`, kept: 'why', fields: { reason: 'why' } },
    isOpen: (answer) => linkIn(answer, id)?.can.decide.ok === true,
    shown: (answer) => linkIn(answer, id)?.requirement.text,
    send: ({ why }, answer) =>
      ask(`${apiOfRun(work.page.code, work.page.run)}/requirements/${id}/decide`, {
        ...{ version: linkIn(answer, id).requirement.version, decision: 'decline', reason: why.trim() },
      }),
    done: { said: `${id} declined.`, focus: NEXT },
  });
}

/** RULE-DIS-17: another wording, before it is confirmed. */
export function changeWording(work, id) {
  const { text } = linkIn(work.page.answer, id).requirement;
  return decide(work, {
    title: `Wording of ${id}`,
    confirm: 'Save the wording',
    content: areaField({ name: 'wording', label: 'Requirement', value: text, hint: 'It still has to be confirmed.' }),
    check: ({ wording }) =>
      wording.trim() === '' || tooLong(wording, 500)
        ? { wording: 'Write what is required, in up to 500 characters.' }
        : {},
    ...{ name: `wording ${id}`, kept: 'wording', fields: { text: 'wording' } },
    isOpen: (answer) => linkIn(answer, id)?.can.change.ok === true,
    shown: (answer) => linkIn(answer, id)?.requirement.text,
    send: ({ wording }, answer) =>
      ask(
        `${apiOfRun(work.page.code, work.page.run)}/requirements/${id}`,
        { version: linkIn(answer, id).requirement.version, text: wording.trim() },
        'PUT',
      ),
    done: { said: `${id} changed. It still has to be confirmed.`, focus: `[data-word="${id}"]` },
  });
}

/** What an explanation drops. */
const waitingText = (entry) =>
  entry?.requirements
    .filter((link) => link.waits)
    .map(({ requirement }) => `${requirement.id} ${requirement.text}`)
    .join('\n');
/** RULE-DIS-17: in own words. What waits to be confirmed is dropped. */
export function explainAgain(work, id) {
  const entry = entryIn(work.page.answer, id);
  const waits = entry.requirements.filter((link) => link.waits).map(({ requirement }) => requirement.id);
  return decide(work, {
    title: 'What did you mean?',
    confirm: 'Translate again',
    content: html`<p class="muted above" data-text>${entry.text}</p>${areaField({
      ...{ name: 'explanation', label: 'In your own words' },
      hint: `${waits.length > 0 ? `What waits to be confirmed is dropped: ${waits.join(', ')}. ` : ''}The next prompt has your explanation.`,
    })}`,
    check: ({ explanation }) =>
      explanation.trim() === '' || tooLong(explanation, LONGEST)
        ? { explanation: 'Write what you meant, in up to 2,000 characters.' }
        : {},
    ...{ name: `explain ${id}`, kept: 'explanation' },
    isOpen: (answer) => entryIn(answer, id)?.can.explain.ok === true,
    shown: (answer) => waitingText(entryIn(answer, id)),
    send: ({ explanation }, answer, key) =>
      ask(
        `${apiOf(work.page.code, work.page.run)}/${id}/answers`,
        { version: entryIn(answer, id).version, explanation: explanation.trim(), answers: [] },
        'POST',
        headers(key),
      ),
    done: { said: `${id} is a draft again.`, focus: NEXT },
  });
}

/** RULE-DIS-12: a question that came back without a requirement. */
export function answerQuestion(work, id) {
  const entry = entryIn(work.page.answer, id);
  const { question } = openQuestion(entry);
  return decide(work, {
    title: `A question about ${id}`,
    confirm: 'Save the answer',
    content: html`<p class="muted above" data-text>${entry.text}</p>${areaField({
      ...{ name: 'reply', label: question, hint: 'The next prompt has your answer.' },
    })}`,
    check: ({ reply }) =>
      reply.trim() === '' || tooLong(reply, LONGEST) ? { reply: 'Write an answer of up to 2,000 characters.' } : {},
    ...{ name: `answer ${id}`, kept: 'reply', fields: { 'answers.0.answer': 'reply' } },
    isOpen: (answer) => entryIn(answer, id)?.answers.some((one) => one.question === question && one.answer === ''),
    send: ({ reply }, answer, key) =>
      ask(
        `${apiOf(work.page.code, work.page.run)}/${id}/answers`,
        { version: entryIn(answer, id).version, explanation: '', answers: [{ question, answer: reply.trim() }] },
        'POST',
        headers(key),
      ),
    done: { said: 'Your answer is saved.', focus: NEXT },
  });
}

/** RULE-DIS-06. offer: the run that the question names, and that is sent. */
export function takeOver(work, { run: from, expectations, requirements }) {
  const count = (number, one) => `${number} ${one}${number === 1 ? '' : 's'}`;
  return decide(work, {
    title: `Take over the expectations of ${from}?`,
    confirm: 'Take over',
    content: html`<p>${count(expectations, 'expectation')} and ${count(requirements, 'requirement')} are copied, with who confirmed them. Nobody has to confirm them again. Journeys and mockups are not copied, and ${from} stays as it is.</p>`,
    send: (_values, _answer, key) =>
      ask(`${apiOf(work.page.code, work.page.run)}/take-over`, { from }, 'POST', headers(key)),
    done: { said: `Expectations of ${from} taken over.`, focus: 'h1' },
  });
}

/** What was typed in the dialog of askWords before a reload, or undefined. It is one text, as for every dialog. */
function keptWords(kept) {
  if (!kept) return undefined;
  const [text, raised_by] = kept.split(BETWEEN);
  return { text, raised_by: raised_by ?? '' };
}
const BETWEEN = '\u0000'; // nobody can type it

/**
 * The words of an expectation that can still change. Nothing is sent: they belong to the next save. Gives { text, raised_by }, or
 * undefined. id: of the entry or the key of a new one. name: for the title. before: its words.
 */
export async function askWords(work, id, name, before) {
  const address = location.hash;
  const dialogName = `words ${id}`;
  const { text, raised_by } = keptWords(work.page.typed.dialogs[dialogName]) ?? before;
  const remember = (kept) => {
    work.page.typed = withDialog(work.page.typed, dialogName, kept);
    work.keep();
  };
  let words;
  await openDialog({
    title: `Change ${name}`,
    confirm: 'Change',
    content: html`${areaField({
      ...{
        name: 'words',
        label: 'What is wanted',
        value: text,
        hint: 'In the words of the person. One wish in each entry.',
      },
    })}${field({
      ...{ name: 'by', label: 'Raised by', value: raised_by, autocomplete: 'off' },
      hint: 'A name. This person does not need an account.',
    })}`,
    check({ words: typed, by }) {
      const { text: wrong, raised_by: nobody } = problemsOf({ text: typed, raised_by: by });
      return { ...(wrong && { words: wrong }), ...(nobody && { by: nobody }) };
    },
    start(dialog) {
      const [wish, by] = ['words', 'by'].map((one) => dialog.querySelector(`[name="${one}"]`));
      dialog.addEventListener('input', () => remember([wish.value, by.value].join(BETWEEN)));
    },
    async send({ words: typed, by }) {
      words = { text: typed.replaceAll('\r\n', '\n'), raised_by: by };
    },
  });
  // Another address: the text stays in the browser, and is there again in the same dialog.
  if (words || location.hash === address) remember('');
  return words;
}
