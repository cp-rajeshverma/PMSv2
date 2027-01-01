// One chunk of the draft (VIS-04). The steps are those of every chunk page of SIA, see chunk-page.mjs of 02_run. Here is what only
// the vision has: the answers that a draft needs first, and questions whose answers become a part of them.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { chunkPage as pageOfChunk } from '../../../../02_run/02_code/sia/browser/later.mjs';
import { unsavedParts } from './canvas.mjs';
import { addAnswers, afterFailure, newSending } from './later-answers.mjs';
import {
  apiOf,
  backToCanvas,
  chunkAddress,
  crumbsBehindCanvas,
  noticesOf,
  questionAddress,
  readVision,
  visionAddress,
} from './places.mjs';
import { answerTo, readPromptOf, saveFirst, typedAnswers } from './saved-answers.mjs';

const WRONG_TEXT = 'RULE-VIS-19'; // the code of the server for a text with a blocking problem

export function chunkPage(code, run, chunk) {
  const name = `Chunk ${chunk}`;
  const api = `${apiOf(code, run)}/chunks/${chunk}`;
  const crumbs = crumbsBehindCanvas(code, run, name);
  const place = { code, run, chunk };
  return pageOfChunk({
    ...{ code, run, name, crumbs, saved: name, noRule: 'no rule for the vision' },
    ...{ item: `vision/${code}/${run}/${chunk}`, keptName: `${code}, chunk ${chunk} of the vision in ${run}` },
    async load() {
      const [vision, answer] = await Promise.all([readVision(code, run), ask(api).catch((error) => ({ error }))]);
      if (vision.data.steps.length === 0) return { vision }; // the library is not loaded, and a notice says so
      if (answer.error) throw answer.error;
      const unsaved = unsavedParts(typedAnswers(code, vision));
      if (!answer.can.prompt.ok || unsaved.length > 0) return { vision, answer, unsaved };
      return { vision, answer, unsaved, prompt: await readPromptOf(code, run, chunk) };
    },
    notThere: ({ vision }) => ({
      ...{ title: name, crumbs },
      content: html`<div role="status">${noticesOf(code, vision.data)}</div>${backToCanvas(code, run)}`,
    }),
    version: ({ vision }) => vision.data.version,
    newSending,
    title: (data) => `${name}: ${data.name}`,
    intro: ({ document, seen, title }) =>
      html`<span class="mono">${document}</span> ${seen?.revision} · ${title} · ${run}`,
    label: ({ title }) => `Text of ${title}`,
    saveAddress: api,
    checkAddress: `${apiOf(code, run)}/prompts/${chunk}/check`,
    answerTo: answerTo(code, run, chunk),
    readPrompt: () => readPromptOf(code, run, chunk),
    isWrongText: (error) => error.code === WRONG_TEXT,
    after: ({ next }) => (next ? chunkAddress(code, run, next) : visionAddress(code, run)),
    notices: (loaded, problem) => noticesOfChunk(code, loaded, problem),
    before: wordsBefore,
    instead: (loaded, refused) => insteadOf(place, loaded, refused),
    look: (askAgain) =>
      Promise.all([askAgain(apiOf(code, run)), askAgain(api)]).then(([vision, answer]) => ({ vision, answer })),
    isOther: (now, { vision }) => now.vision.data.version !== vision.data.version,
    mayPrompt: ({ unsaved }) => unsaved.length === 0,
    brought: (loaded, { vision }) => ({
      ...loaded,
      vision: { ...vision, data: { ...loaded.vision.data, notices: vision.data.notices } },
    }),
    addAnswers,
    failedToAdd: afterFailure,
  });
}

/* ---- Above the steps ---- */
/** What the server says about the run comes with the way to the runs. */
const noticesOfChunk = (code, { vision, answer }, problem) => {
  const ofRun = vision.data.notices.map(({ text }) => text);
  const own = answer.data.notices.filter(({ text }) => !ofRun.includes(text));
  return html`${noticesOf(code, vision.data, problem)}${own.map(
    ({ kind, text }) => html`<div data-own-notice>${noticeOf(text, kind)}</div>`,
  )}`;
};

/** RULE-VIS-13: only the validation is missing, so a person can go on. */
const wordsBefore = ({ before: { chunk, status } }) =>
  status === 'not_started'
    ? [`Chunk ${chunk} has no text yet.`, 'You can still draft this one now.']
    : [`Chunk ${chunk} is not validated yet.`, 'If it changes, this chunk may need regeneration.'];

/** Why there is no prompt, and what comes first. refused: what the server said when it was asked for the prompt. */
function insteadOf({ code, run, chunk }, { vision, answer, unsaved }, refused) {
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
