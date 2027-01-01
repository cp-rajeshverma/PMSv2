// One template: its chunks, prompts and questions, and the draft of all of them together (CFG-01). Each dialog saves the whole
// draft at once, because its parts have to fit together. Trying it is in trial.mjs. With a project it is the template that this
// project uses, and its own one can begin and end here (CFG-02).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import {
  alertOf,
  askInDialog,
  askNewer,
  button,
  earlierCard,
  earlierNotice,
  focusOn,
  mistakesCard,
  newerNotice,
  noAccess,
  onceSender,
  reasonField,
  table,
  wrongReason,
} from './draft-parts.mjs';
import { revisionAfter } from './parts.mjs';
import { apiAt, templateAddress, templatesAddress } from './places.mjs';
import { differences, merged, partOf, shortText, withPart } from './template-values.mjs';
import { onlyAdmins, templateCrumbs } from './templates.mjs';
import { startTrial, trialCard } from './trial.mjs';

const waiting = (code) => ({ title: 'Template', crumbs: templateCrumbs(code, 'Template') });
/** What the page shows and changes: the draft, or the text in use. */
const textIn = ({ content, draft }) => draft?.content ?? content;

/** code: of a project, or undefined for the template of the platform. */
export const templatePage = (id, code) =>
  loadPage({
    ...waiting(code),
    load: () => ask(`${apiAt(code)}/templates/${id}`),
    page: (answer) => shownPage({ answer, code }),
    failed({ status, message }) {
      if (status === 403) return { ...waiting(code), content: onlyAdmins(message) };
      if (status !== 404) return undefined;
      const title = 'This template does not exist';
      const content = noAccess(title, 'The address may be old.', templatesAddress(code), 'Open the list');
      return { ...waiting(code), title, content };
    },
  });

/** page: { answer, code, problem, isEarlier: whether it shows a revision that is not in use, and then inUse: the one that is }. */
function shownPage(page) {
  const { code } = page;
  const { data, can } = page.answer;
  const { draft } = data;
  // Without an own one a project reads that of the platform.
  const may = can.change.ok && (!code || data.is_own);
  const text = may ? textOf(itemOf(data, code)) : undefined;
  const kept = keptIn(text, data);
  return {
    title: `Template: ${data.name}`,
    crumbs: templateCrumbs(code, data.name),
    intro: html`<span class="tag mono">${data.revision ?? 'No revision in use'}</span>${draft && html` ${badge('draft', 'Change waiting')}`}${
      code && data.is_own && html` <span class="tag">Only this project</span>`
    }`,
    content: html`${alertOf(page.problem)}${page.isEarlier && earlierNotice(data.revision, 'Show the one in use')}${
      !page.isEarlier && (code ? ownNotice(page.answer) : platformNotice(data, may))
    }${
      kept &&
      html`<div class="note info" data-back><div><b>What you changed in ${partOf(textIn(data), kept.value.key).label} ${timeOf(kept.at)} is back.</b> It is not saved yet.</div><button type="button" data-go-on>Go on</button><button type="button" data-undo>Discard</button></div>`
    }${
      draft && data.revision !== null && draft.begun_from !== data.revision
        ? newerNotice(data)
        : draft &&
          html`<div class="note warn" data-waiting><div><b>A change is waiting.</b> ${draft.saved.by} saved it ${timeOf(draft.saved.at)}. This page shows the draft. Prompts are made with ${
            data.revision ?? `${data.platform_revision} of the platform`
          } until it is put into use.</div></div>`
    }${mistakesCard(draft?.mistakes)}${chunksCard(data, may)}${promptsCard(data, may)}${questionsCard(data, may)}${
      may && trialCard(data, code)
    }${earlierCard(data)}${may && html`<div data-pair>${savePair(page.answer)}</div>`}`,
    after: (view, showPage) => startTemplate(view, showPage, { ...page, text, kept }),
  };
}

/* ---- What stands there ---- */
/** RULE-CFG-52, RULE-CFG-53: whose template this is, and whether that of the platform is another one by now. */
function ownNotice({ data, can }) {
  const { is_own: isOwn, begun_from: from, platform_revision: now, revision } = data;
  if (!isOwn)
    return html`<div class="note info" data-whose><div><b>This project uses the template of the platform.</b> ${
      can.change.ok ? 'Its texts can be changed only for this project.' : can.change.why
    }</div>${can.change.ok && html`<button type="button" data-own>Make an own one</button>`}</div>`;
  const later =
    from === now
      ? 'The platform still has this one.'
      : `The platform has ${now} now. Nothing of it comes here by itself.`;
  return html`<div class="note ${from === now ? 'info' : 'warn'}" data-whose><div><b>This project has its own template.</b> It began with ${from} of the platform. ${later}</div>${
    can.change.ok && revision !== null && html`<button type="button" data-end>Use that of the platform again</button>`
  }</div>`;
}
const platformNotice = ({ id }, may) => {
  const code = projectOfNow();
  return (
    !may &&
    code &&
    html`<div class="note info" data-whose><div><b>This is the template of the platform.</b> A project can have its own, which changes nothing for others.</div><a class="btn" href="${templateAddress(id, code)}">Open that of ${code}</a></div>`
  );
};
const words = (may) => (may ? 'Change' : 'Read');
/** An answer that is a list has no chunks. */
const chunksCard = (data, may) =>
  textIn(data).chunks.length > 0 &&
  html`<section class="card" data-card="chunks"><h2>Chunks</h2>
  <p class="muted above">Headings and tables stay as they are, because SIA reads them. Everything else can be changed.</p>${table(
    'Chunks',
    ['Chunk', 'Sections', 'What is asked in particular', undefined],
    textIn(data).chunks.map(
      ({ code, instructions }) => html`<tr><td><b>${code}</b></td>
        <td class="oneline">${data.sections.find((one) => one.chunk === code)?.title}</td><td class="words">${shortText(instructions)}</td>
        <td class="act">${button('part', `chunk ${code}`, words(may), `chunk ${code}`)}</td></tr>`,
    ),
  )}</section>`;
const promptsCard = (data, may) => {
  const { chunks, missing } = textIn(data);
  const isList = chunks.length === 0;
  return html`<section class="card" data-card="prompts"><h2>Prompts</h2>${table(
    'Prompts',
    ['Prompt', 'Used for', undefined],
    [
      ['draft', 'For a draft', isList ? 'What is translated next' : 'Every chunk'],
      ...(missing === null ? [] : [['missing', 'For what is missing', 'The questions that come back']]),
    ].map(
      ([name, title, use]) =>
        html`<tr><td><b>${title}</b></td><td>${use}</td><td class="act">${button('part', `prompt ${name}`, words(may), `the prompt ${title.toLowerCase()}`)}</td></tr>`,
    ),
  )}</section>`;
};
function questionsCard(data, may) {
  const { questions } = textIn(data);
  if (questions.length === 0) return undefined;
  const usedIn = (id) => data.sections.filter((one) => one.used_by_questions.includes(id)).map(({ chunk }) => chunk);
  return html`<section class="card" data-card="questions"><details><summary><b>Questions</b> <span class="tag num">${questions.length}</span></summary>${table(
    'Questions',
    ['Id', 'Question', 'Used in', undefined],
    questions.map(
      ({ id, text }) =>
        html`<tr><td class="mono">${id}</td><td class="words">${text}</td><td>${usedIn(id).join(', ')}</td><td class="act">${button('part', `question ${id}`, words(may), id)}</td></tr>`,
    ),
  )}</details></section>`;
}

/** RULE-CFG-50: whether it was tried is said before anybody puts it into use. */
function savePair({ data: { draft }, can }) {
  const why = !can.use.ok && can.use.why;
  const tried = draft?.tried
    ? 'The draft was tried. Nobody uses it yet.'
    : 'The draft was not tried yet. Nobody uses it.';
  return html`<div class="save" role="group" aria-label="Save"><div class="why" id="why" role="status">${why || tried}</div>${
    draft && html`<button type="button" class="danger" data-discard>Discard the draft</button>`
  }<button type="button" class="primary" data-use aria-describedby="why"${why && html` disabled`}>Put into use</button></div>`;
}

/* ---- One text in a dialog ---- */
const FIELDS = {
  chunk: [
    {
      ...{ name: 'instructions', label: 'What is asked in particular', longest: 5000 },
      hint: 'At most 2,000 characters, without line breaks. The prompt for this chunk has it.',
    },
    {
      ...{ name: 'text', label: 'Text of the chunk', longest: 20_000, isLong: true },
      hint: 'Headings and tables stay as they are, because SIA reads them. What stands in angle brackets is replaced by the model.',
    },
  ],
  prompt: [
    {
      ...{ name: 'prompt', label: 'Prompt', longest: 20_000, isLong: true },
      hint: 'SIA fills in the names in double braces. They and the dividing lines at the end have to stay.',
    },
  ],
  question: [
    { name: 'text', label: 'Question', longest: 500, hint: 'At most 300 characters.' },
    {
      name: 'example',
      label: 'Example',
      longest: 500,
      hint: 'At most 300 characters. People read it below the question.',
    },
  ],
};
const fieldsOf = (key) => FIELDS[key.split(' ')[0]];
const linesField = (one, value, more) =>
  field({ ...one, type: 'lines', value, autocomplete: 'off', isCode: one.isLong, ...more });
/** The long ones get more room. */
const giveRoom = (place, key) => {
  for (const { name } of fieldsOf(key).filter(({ isLong }) => isLong))
    for (const one of place.querySelectorAll(`[name="${name}"], [name="now-${name}"]`)) one.classList.add('tall');
};

/** What this person typed in a dialog and did not save, after a reload or a crash. Undefined when its text is gone. */
const itemOf = ({ id }, code) => `template/${code ? `${code}/` : ''}${id}`;
function keptIn(text, data) {
  const kept = text?.earlier;
  const isKnown =
    typeof kept?.value?.key === 'string' &&
    typeof kept.value.values === 'object' &&
    typeof kept.value.base === 'object' &&
    partOf(textIn(data), kept.value.key);
  return isKnown ? kept : undefined;
}

/** Only to read: for everybody who may not change it. */
async function readPart(data, key) {
  const { label, value } = partOf(textIn(data), key);
  await openDialog({
    title: label,
    confirm: 'Close',
    content: html`${fieldsOf(key).map((one) => linesField(one, value[one.name], { isFixed: true }))}`,
    start(dialog) {
      dialog.querySelector('[data-cancel]').remove(); // there is nothing that could be cancelled
      giveRoom(dialog, key);
    },
    async send() {},
  });
}

/**
 * Changes one text and saves the draft of the whole template. typed: { values, base: what the person had seen } from before a
 * reload, or undefined. A colleague can have changed the same text since then, so it is shown at once. Gives the answer, or
 * undefined when it was closed. After a conflict the dialog stays, and the next save goes on from what is saved then (AD-9).
 */
async function changePart(first, key, { text, api }, typed) {
  let answer = first;
  let read = first; // what was read last, also when nothing was saved
  const { label, value } = partOf(textIn(first.data), key);
  const names = fieldsOf(key).map(({ name }) => name);
  const address = location.hash;
  let base = typed?.base ?? value; // what the person has seen
  let isSaved = false;
  let place;
  /** What is saved now, beside each text that somebody else has changed. Gives whether there is one. */
  const showNow = (now, own) => {
    const differs = names.filter((name) => now[name] !== own[name] && now[name] !== base[name]);
    show(
      place,
      html`${differs.map((name) => {
        const { label: title } = fieldsOf(key).find((one) => one.name === name);
        return field({
          ...{ name: `now-${name}`, label: `${title}, saved now`, type: 'lines', value: now[name] },
          ...{ isFixed: true, autocomplete: 'off', hint: 'Your text above replaces it when you save.' },
        });
      })}`,
    );
    giveRoom(place, key);
    base = now;
    return differs.length > 0;
  };
  await openDialog({
    title: label,
    confirm: 'Save draft',
    content: html`${fieldsOf(key).map((one) => linesField(one, typed?.values[one.name] ?? value[one.name]))}<div data-now></div>`,
    start(dialog) {
      place = dialog.querySelector('[data-now]');
      giveRoom(dialog, key);
      if (typed) showNow(value, typed.values);
      text.open({ isUnsaved: false });
      dialog.addEventListener('input', () => {
        const values = Object.fromEntries(names.map((name) => [name, dialog.querySelector(`[name="${name}"]`).value]));
        text.keep(`Template ${first.data.name}, ${label}`, { key, values, base });
        text.mayWait = true; // it is kept, so nobody has to decide about it
      });
    },
    async send(values) {
      const { data } = read;
      const own = Object.fromEntries(names.map((name) => [name, values[name].replaceAll('\r\n', '\n')]));
      const body = {
        ...{ seen: data.draft?.version ?? null, begun_from: data.draft?.begun_from ?? data.revision },
        content: withPart(textIn(data), key, own),
      };
      try {
        answer = await ask(`${api}/draft`, body, 'PUT');
        isSaved = true;
      } catch (error) {
        const said = Object.values(error.fields ?? {}).join(' ');
        if (error.status !== 409) throw new Error(`${error.message} ${said} Your text is still here.`);
        read = await ask(api);
        const now = partOf(textIn(read.data), key);
        if (!now)
          throw new Error('This text does not exist any more. Copy yours to another place if you still need it.');
        const what = showNow(now.value, own)
          ? 'This text is different now, see below.'
          : 'This text is still the same.';
        throw new Error(`${error.message} ${what} Yours is still here. Save again to go on from there.`);
      }
    },
  });
  // Another address: it stays in the browser, and the page offers it when the person comes back.
  if (location.hash === address) text.drop();
  return isSaved || read !== first ? { answer: isSaved ? answer : read, isSaved } : undefined;
}

/* ---- What can be done ---- */
function startTemplate(view, showPage, page) {
  const { answer, code, text, kept } = page;
  const { data } = answer;
  const { draft } = data;
  const inUse = page.isEarlier ? page.inUse : data.revision; // null: an own one that waits for its first use, or for the next one
  const api = `${apiAt(code)}/templates/${data.id}`;
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const isShown = () => mark.isConnected;
  const showNext = (next, ...focus) => {
    const questions = () => view.querySelector('[data-card=questions] details'); // not every stage asks some
    const isOpen = questions()?.open;
    showPage(shownPage({ ...next, code }));
    if (isOpen) questions().open = true; // otherwise the place of the keyboard is hidden
    focusOn(view, ...focus);
  };
  const readAgain = async (problem) => {
    const now = await ask(api);
    if (isShown()) showNext({ answer: now, problem }, 'h1');
  };
  const on = (selector, work) => {
    const one = view.querySelector(selector);
    if (one) one.onclick = () => work().catch(({ message }) => say(message));
  };
  const change = async (key, typed) => {
    const done = await changePart(answer, key, { text, api }, typed);
    if (!isShown()) return;
    if (!done) return typed && showNext({ answer }, `[data-part="${key}"]`); // what came back is not wanted any more
    if (done.isSaved) say('Draft saved. Nobody uses it yet.');
    showNext({ answer: done.answer }, `[data-part="${key}"]`);
  };
  for (const one of view.querySelectorAll('[data-part]'))
    one.onclick = () => (text ? change(one.dataset.part) : readPart(data, one.dataset.part));
  on('[data-go-on]', () => change(kept.value.key, kept.value));
  on('[data-undo]', async () => {
    text.drop();
    showNext({ answer }, 'h1');
  });

  for (const one of view.querySelectorAll('[data-revision]'))
    one.onclick = async () => {
      try {
        const earlier = await ask(`${api}?revision=${one.dataset.revision}`);
        const isEarlier = earlier.data.revision !== inUse;
        if (isShown()) showNext({ answer: earlier, isEarlier, inUse }, 'h1');
      } catch ({ message }) {
        say(message);
      }
    };
  on('[data-current]', () => readAgain());
  const beginOwn = onceSender();
  on('[data-own]', async () => {
    const begun = await beginOwn(`${api}/own`);
    if (!isShown()) return;
    say('The project has its own template now, as a draft. Its texts are still the same.');
    showNext({ answer: begun }, '[data-part]', 'h1');
  });
  if (!text) return;

  on('[data-end]', async () => {
    const done = await askInDialog(
      {
        ...{ title: 'Use the template of the platform again?', confirm: 'Use that of the platform', isDanger: true },
        content: html`<p>The next prompt is made with ${data.platform_revision} of the platform. The revisions of the own one stay, and saved texts stay as they are. ${
          draft && html`<b>The change that waits is discarded.</b>`
        }</p>`,
      },
      () => ask(`${api}/own?version=${data.version}${draft ? `&draft=${draft.version}` : ''}`, undefined, 'DELETE'),
    );
    if (!done || !isShown()) return;
    if (done.problem) return readAgain(done.problem);
    text.drop();
    say('This project uses the template of the platform again.');
    showNext({ answer: done.answer }, '[data-own]', 'h1');
  });

  on('[data-both]', async () => {
    const first = (await ask(`${api}?revision=${draft.begun_from}`)).data.content;
    const content = merged({ base: first, mine: draft.content, now: data.content });
    const body = { seen: draft.version, begun_from: data.revision, content };
    const list = differences({ mine: draft.content, now: data.content });
    let result;
    const isDone = await askNewer(list, data, async () => {
      result = await ask(`${api}/draft`, body, 'PUT').catch((error) => {
        if (error.status !== 409) throw error;
        return { problem: error.message };
      });
    });
    if (!isDone || !isShown()) return;
    if (result.problem) return readAgain(result.problem);
    say(`The draft goes on from ${data.revision}.`);
    showNext({ answer: result }, '[data-card=mistakes] h2', 'h1');
  });
  on('[data-discard]', async () => {
    const done = await askInDialog(
      {
        ...{ title: 'Discard the draft?', confirm: 'Discard the draft', isDanger: true },
        content: html`<p>The changes are lost. ${
          data.revision === null
            ? 'The project goes on with the template of the platform.'
            : `${data.revision} stays as it is.`
        }</p>`,
      },
      () => ask(`${api}/draft?version=${draft.version}`, undefined, 'DELETE'),
    );
    if (!done || !isShown()) return;
    if (!done.problem) say('The draft is discarded.');
    await readAgain(done.problem);
  });
  let isTried = Boolean(draft?.tried);
  on('[data-use]', async () => {
    const next = revisionAfter(data.revisions[0]?.revision ?? null); // also after one that ended
    const send = onceSender();
    const done = await askInDialog(
      {
        title: `Put ${data.name} ${next} into use?`,
        confirm: 'Put into use',
        content: html`${
          !isTried &&
          html`<div class="note warn" data-not-tried><div><b>This draft was not tried.</b> A changed prompt can give worse drafts. Try it with the answers of a run first.</div></div>`
        }<p class="above">It counts from the next prompt on, in ${code ? 'this project' : 'every project'}. Saved drafts keep what they were built with.</p>${reasonField}`,
        check: wrongReason,
      },
      ({ reason }) => send(`${api}/use`, { version: draft.version, reason }),
    );
    if (!done || !isShown()) return;
    if (done.problem) return readAgain(done.problem);
    say(`${data.name} ${done.answer.data.revision} is in use.`);
    showNext({ answer: done.answer }, 'h1');
  });
  startTrial(view, data, {
    ...{ code, api },
    tried() {
      isTried = true;
      const why = view.querySelector('#why');
      if (answer.can.use.ok) why.textContent = 'The draft was tried. Nobody uses it yet.';
    },
    changed: (message) => readAgain(message).catch((error) => say(error.message)),
  });
}
