// "Try the draft" (RULE-CFG-50): the prompt of a draft with the saved answers of a run, sent or copied, and its answer checked.
// Nothing is saved in that run, and a call counts for its project.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { choice, field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { approvedProjects } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { answerWays } from './answer-ways.mjs';

const numbers = new Intl.NumberFormat('en-US');
/** What was chosen last, so it is there again after the next change of the draft. */
const last = { project: '', run: '', prompt: '' };
const FIELDS = { project: 'trial-project', run: 'trial-run', prompt: 'trial-prompt' };

/**
 * data: of readTemplate. Without a draft, or with mistakes in it, there is nothing to try. code: of the project whose own template
 * it is. Then only its answers can be used.
 */
export function trialCard({ draft }, code) {
  const why = !draft
    ? 'There is no draft. Change a text first.'
    : draft.mistakes.length > 0 && 'Correct the mistakes in the draft first.';
  return html`<section class="card" data-card="trial"><h2>Try the draft</h2>
    <p class="muted above">Makes the prompt with the saved answers of a run${code && ' of this project'} and checks the answer. Nothing is saved in that run. A call counts for ${code ? 'this' : 'its'} project.</p>${
      why ? html`<p data-no-trial>${why}</p>` : html`<div data-trial-form></div><div data-trial></div>`
    }</section>`;
}

/** The prompts of a template. One without chunks has one prompt, for what comes next. */
const promptsOf = ({ sections, draft }) =>
  sections.length === 0
    ? [{ id: 'next', name: 'What is translated next' }]
    : [
        ...sections.map(({ chunk, title }) => ({ id: chunk, name: `Chunk ${chunk}, ${title}` })),
        ...(draft.content.missing === null ? [] : [{ id: 'missing', name: 'What is missing' }]),
      ];
const formOf = (data, runs, own) =>
  html`${noticePlace}<form novalidate><div class="two">${
    !own &&
    choice({
      ...{ name: FIELDS.project, label: 'Project', none: 'Choose a project', value: last.project },
      options: approvedProjects().map(({ code, title }) => ({ id: code, name: `${title}, ${code}` })),
      hint: 'Only a project of your own company.',
    })
  }${choice({
    ...{ name: FIELDS.run, label: 'Answers of', none: 'Choose a run', value: last.run, hint: runs.hint },
    options: runs.list.map(({ run, purpose, status }) => ({
      ...{ id: run, name: `${run}, ${purpose}${status === 'active' ? ', active' : ''}` },
    })),
  })}${choice({
    ...{ name: FIELDS.prompt, label: 'Prompt', none: 'Choose a prompt', value: last.prompt },
    options: promptsOf(data),
  })}</div><button>Make the prompt</button></form>`;

async function runsOf(code) {
  if (!code) return { list: [], hint: 'First choose a project.' };
  try {
    const { data } = await ask(`/projects/${code}/runs`);
    return { list: data, hint: data.length === 0 ? 'This project has no run yet.' : undefined };
  } catch ({ message }) {
    return { list: [], hint: message };
  }
}

/**
 * page: { code: of the project whose own template it is, or undefined, api: the address of the template, tried(): an answer could
 * be read, changed(message): somebody else changed the draft meanwhile }.
 */
export function startTrial(view, data, page) {
  const { code: own, api } = page;
  const above = view.querySelector('[data-trial-form]');
  if (!above) return;
  const place = view.querySelector('[data-trial]');
  const { version } = data.draft;
  let runs = { list: [], hint: own ? 'The runs are loading.' : 'First choose a project.' };
  if (!promptsOf(data).some(({ id }) => id === last.prompt)) last.prompt = ''; // it was of another template
  if (own && last.project !== own) Object.assign(last, { project: own, run: '' });

  /** Also after it went well, because a form that was sent stays closed. */
  const showForm = () => {
    show(above, formOf(data, runs, own));
    const projects = above.querySelector(`#${FIELDS.project}`); // not there for an own template
    for (const name of ['run', 'prompt'])
      above.querySelector(`#${FIELDS[name]}`).onchange = ({ target }) => {
        last[name] = target.value;
      };
    if (projects)
      projects.onchange = async () => {
        last.project = projects.value;
        await readRuns();
        above.querySelector(`#${FIELDS.project}`)?.focus();
      };
    startForm(above, {
      check: (values) =>
        Object.fromEntries(
          Object.values(FIELDS)
            .filter((name) => !values[name] && !(own && name === FIELDS.project))
            .map((name) => [name, 'Choose one.']),
        ),
      send: make,
    });
  };
  const readRuns = async () => {
    const code = last.project;
    const found = await runsOf(code);
    if (!above.isConnected || last.project !== code) return; // another one was chosen meanwhile
    runs = found;
    showForm();
  };
  const make = async (values) => {
    const given = Object.fromEntries(Object.entries(FIELDS).map(([name, field]) => [name, values[field]]));
    if (own) given.project = own;
    let made;
    try {
      made = (await ask(`${api}/trial`, { version, ...given })).data;
    } catch (error) {
      if (error.status === 409) return page.changed(error.message);
      throw error;
    }
    const ways = await answerWays({ code: given.project, run: given.run, prompt: made.prompt, trial: version });
    if (!above.isConnected) return;
    showForm();
    show(place, answerPart(made, ways));
    startAnswer(place, { made, ways, address: `${api}/trial/check`, body: { version, ...given }, page });
    place.querySelector('h3').focus();
  };
  showForm();
  if (last.project) readRuns();
}

/* ---- Its prompt and its answer ---- */
const answerPart = ({ text, characters }, ways) => html`<h3 tabindex="-1" class="under above">1. Prompt</h3>
  <div class="row above"><span class="tag num">${numbers.format(characters)} characters</span>${ways.suggested()}</div>
  <div class="row"><button type="button" class="${ways.isByHand() && 'primary'}" data-copy>Copy prompt</button><span class="small muted" role="status" data-copied></span></div>
  <p class="small muted under">What you copy leaves SIA, so use only an assistant that your company allows.</p>
  <details class="under"><summary>Read the prompt</summary><textarea id="trial-text" class="tall under" readonly aria-label="Prompt">\n${text}</textarea></details>
  <h3 class="under above">2. Answer</h3><div data-card="answer">${ways.card(html`<div data-pasting></div>`)}</div>
  <div data-checked hidden><h3 tabindex="-1" id="trial-check" class="under above">3. Check</h3><ul class="checks"></ul></div>`;

const pasteForm = (pasted) =>
  html`${noticePlace}<form novalidate>${field({
    ...{ name: 'pasted', label: 'Whole answer', type: 'lines', value: pasted, autocomplete: 'off' },
    hint: 'Use the copy button of the code block, and paste everything from the first line to the last.',
  })}<button>Check the answer</button></form>`;

function startAnswer(place, { made, ways, address, body, page }) {
  const state = { pasted: '', call: undefined }; // call: the one of SIA whose answer was checked last
  const checked = place.querySelector('[data-checked]');

  const check = async (content, made_from) => {
    let answer;
    try {
      answer = (await ask(address, { ...body, content, made_from })).data;
    } catch (error) {
      if (error.status === 409) return page.changed(error.message);
      if (error.fields?.content) error.fields = { pasted: error.fields.content };
      throw error;
    }
    if (!place.isConnected) return;
    show(
      checked.querySelector('ul'),
      html`${answer.checks.map(({ result, text }) => html`<li>${badge(result)}<span>${text}</span></li>`)}`,
    );
    checked.hidden = false;
    if (answer.tried) page.tried();
    checked.querySelector('h3').focus();
  };

  const pasting = place.querySelector('[data-pasting]');
  const showPasting = () => {
    show(pasting, pasteForm(state.pasted));
    pasting.querySelector('textarea').oninput = ({ target }) => {
      state.pasted = target.value;
    };
    startForm(pasting, {
      check: ({ pasted }) => (pasted.trim() === '' ? { pasted: 'Paste the answer first.' } : {}),
      async send({ pasted }) {
        state.call = undefined;
        await check(pasted, made.made_from);
        if (!pasting.isConnected) return;
        showPasting();
        checked.querySelector('h3').focus();
      },
    });
  };
  showPasting();

  /** Again after each answer, because what stands there names the one that was checked last. */
  const startWays = () =>
    ways.start(place, {
      hasTyped: () => false, // a pasted answer stays in its field
      isKnown: (call) => state.call === call,
      isUsed: (call) => state.call === call,
      async take({ call, answer, made_from }) {
        const before = state.call;
        state.call = call;
        try {
          await check(answer, made_from);
        } catch (error) {
          state.call = before; // it was not read, so the page still offers it
          throw error;
        }
        if (!place.isConnected) return;
        startWays();
        checked.querySelector('h3').focus();
      },
      dropped() {
        state.call = undefined;
        checked.hidden = true;
        startWays();
        place.querySelector('[data-way=model]').focus();
      },
    });
  startWays();

  place.querySelector('[data-copy]').onclick = async () => {
    const line = place.querySelector('[data-copied]');
    line.textContent = '';
    try {
      await navigator.clipboard.writeText(made.text); // there is none without HTTPS
      say('Prompt copied.');
    } catch {
      const text = place.querySelector('#trial-text');
      text.closest('details').open = true;
      text.focus();
      text.select();
      line.textContent = 'The browser did not allow copying. The prompt is selected: press Ctrl+C to copy it.';
    }
  };
}
