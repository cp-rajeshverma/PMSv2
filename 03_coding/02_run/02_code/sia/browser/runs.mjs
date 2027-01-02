// The page Runs: every run of a project, starting, activating, deactivating and deleting one, and choosing two to compare.
// The server decides who may do what, and gives the reasons (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';
import { askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { deleteButton, startDeleting, takeLeft, whyNoDelete } from './delete.mjs';
import { compareAddress, crumbsOf, noticesAbove, progressText, runAddress, RUNS as TITLE } from './places.mjs';
import { isUnclear, replacing, startSwitches, switchButton, textOf, whyNoButton } from './switch.mjs';

const MOST = 500; // rows of a list, the most that the server gives at once
const LONGEST_PURPOSE = 200; // as in the contract

const listOf = (code) => ask(`/projects/${code}/runs?limit=${MOST}`);

/** problem: what the server said to an action. The page shows it above the runs as they are now. */
export function runsPage(code, problem) {
  const left = takeLeft(code); // of a run that was deleted just now
  return loadPage({
    title: TITLE,
    crumbs: crumbsOf(code, TITLE),
    load() {
      askApproved(); // somebody else can have archived the project
      return listOf(code);
    },
    page: (answer) => listPage(code, answer, { problem, left }),
    failed: ({ status }) => (status === 404 ? projectNotFound : undefined),
  });
}

export const projectNotFound = {
  title: 'Project not found',
  crumbs: ['Work', 'Not found'],
  content: html`<div class="state"><h2>This project does not exist, or you cannot open it</h2>
    <p>Look at the code in the address, or ask a project admin to give you access.</p>
    <a class="btn" href="#/">Go to the first page</a></div>`,
};

const listPage = (code, answer, { problem, left }) => ({
  title: TITLE,
  crumbs: crumbsOf(code, TITLE),
  intro: 'A run is one attempt at turning the idea into documents. A project has one active run at a time.',
  // The empty page has "New run" in the middle.
  actions: answer.data.length > 0 && html`${answer.data.length > 1 && COMPARE}${newRun(answer)}`,
  content: html`${left}${noticesAbove(problem, answer.notices)}${
    answer.data.length === 0 ? noRuns(answer) : tableOf(code, answer)
  }`,
  after(view, showPage) {
    const reload = (refused) => showPage(runsPage(code, refused));
    const actions = { code, answer, reload, update: (now) => showPage(listPage(code, now, { left })) };
    const start = view.querySelector('[data-new]');
    if (start) start.onclick = () => startRun(actions);
    const runOf = (run) => answer.data.find((one) => one.run === run);
    startSwitches(view, { code, active: answer.active, runOf, reload });
    startDeleting(view, { code, runOf, reload });
    startComparing(view, code);
  },
});

/* ---- Compare: for everybody who sees the runs, because it only reads ---- */
const COMPARE = html`<button data-compare disabled aria-describedby="compare-hint">Compare</button>`;
const COMPARE_HINT = html`<p class="small muted" id="compare-hint">Select two runs to compare them.</p>`;
const boxOf = (run) =>
  html`<td><label class="pick"><input type="checkbox" data-pick="${run}"><span class="sr">Select ${run} to compare</span></label></td>`;

/** RULE-RUN-20: exactly two. With two ticked, the other boxes are off. */
function startComparing(view, code) {
  const button = view.querySelector('[data-compare]');
  if (!button) return;
  const boxes = [...view.querySelectorAll('[data-pick]')];
  const picked = () => boxes.filter(({ checked }) => checked).map(({ dataset }) => dataset.pick);
  const update = () => {
    const isFull = picked().length === 2;
    button.disabled = !isFull;
    for (const box of boxes) box.disabled = isFull && !box.checked;
  };
  for (const box of boxes) box.onchange = update;
  update(); // a browser can bring ticks back
  button.onclick = () => {
    const [newer, older] = picked(); // the newest one is above
    location.hash = compareAddress(code, older, newer);
  };
}

const newRun = ({ can }) => can.start.ok && html`<button class="primary" data-new>New run</button>`;
const noRuns = (answer) =>
  html`<div class="state"><h2>No runs yet</h2><p>${
    answer.can.start.ok
      ? 'Start a run and say what it is for. Its documents, reviews and activity are kept together.'
      : answer.can.start.why
  }</p>${newRun(answer)}</div>`;

function tableOf(code, { data, more, can }) {
  const hasActions = data.some(({ can: each }) => whyNoButton(each).length === 0 || each.delete.ok);
  const canCompare = data.length > 1;
  const names = ['Run', 'Purpose', 'Status', 'Started', 'Documents', 'Chunks validated'];
  return html`${
    more &&
    html`<div class="note"><div><b>There are more runs than this page can show.</b> The newest ${data.length} are here.</div></div>`
  }<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Runs"><table>
    <thead><tr>${canCompare && html`<th scope="col"><span class="sr">Select to compare</span></th>`}${names.map((name) => html`<th scope="col">${name}</th>`)}${
      hasActions && html`<th scope="col"><span class="sr">Actions</span></th>`
    }</tr></thead><tbody>${data.map((run) => rowOf(code, run, { canCompare, hasActions }))}</tbody></table></div></div>${canCompare && COMPARE_HINT}${whyNot(can, data, hasActions)}`;
}

/** What nobody can press is not shown. This says who can, or what has to happen first. */
function whyNot({ start }, data, hasActions) {
  const reasons = [
    ...(start.ok ? [] : [start.why]),
    ...(hasActions ? [] : whyNoButton(data[0].can)),
    ...whyNoDelete(data),
  ];
  return reasons.length > 0 && html`<p class="small muted" data-why>${[...new Set(reasons)].join(' ')}</p>`;
}

const QUIET = { activate: 'quiet', deactivate: 'quiet' };
const rowOf = (code, run, { canCompare, hasActions }) => html`<tr>${canCompare && boxOf(run.run)}
  <td><a href="${runAddress(code, run.run)}"><b>${run.run}</b></a></td><td>${run.purpose}</td>
  <td>${badge(run.status)}${run.in_ram && html` <span class="tag">In RAM</span>`}</td>
  <td>${timeOf(run.started_at)}</td><td class="num">${run.progress.documents}</td>
  <td class="num">${progressText(run.progress)}</td>${
    hasActions && html`<td class="act">${switchButton(run, QUIET)}${deleteButton(run, 'quiet danger', 'Delete')}</td>`
  }</tr>`;

/* ---- New run ---- */
const purposes = new Map(); // by the code of the project: what was typed and not sent, until SIA is loaded again

/** update(answer): shows the runs of now behind the question. */
async function startRun({ code, answer, reload, update }) {
  let { active } = answer; // the one that the question names, and that is sent (RULE-RUN-06)
  let key = crypto.randomUUID(); // one for this form: when only the answer was lost, the run is not started twice (S03-5)
  let isOld = false;
  let isShown = false; // the runs of now, behind the question
  let started;
  let place;
  const about = () => html`The run starts empty, with the configuration of now. ${replacing(active)}`;
  const isDone = await openDialog({
    ...{ title: 'New run', confirm: 'Start run' },
    content: html`${field({
      ...{ name: 'purpose', label: 'What is this run for?', value: purposes.get(code), autocomplete: 'off' },
      ...{
        longest: LONGEST_PURPOSE,
        hint: `One line, up to ${LONGEST_PURPOSE} characters. It cannot be changed later.`,
      },
    })}<p class="small muted" role="status" data-about>${about()}</p>`,
    start(dialog) {
      place = dialog.querySelector('[data-about]');
      dialog.addEventListener('input', ({ target }) => purposes.set(code, target.value));
    },
    async send({ purpose }) {
      try {
        const body = { purpose, replaces: active };
        started = (await ask(`/projects/${code}/runs`, body, 'POST', { 'request-key': key })).data.run;
      } catch (error) {
        if (error.fields || error.status === 401) throw error;
        isOld = true;
        if (isUnclear(error)) throw error; // a repeat has to be the same, so nothing changes here
        if (error.code === 'request_key_used') {
          key = crypto.randomUUID();
          error.message =
            'This run was started already, before you changed its purpose. Starting here again makes another run.';
        } else error.message = textOf(error);
        // The purpose stays, and the question says what is true now. So it can be sent again (RULE-RUN-09).
        const now = await listOf(code).catch(() => undefined);
        if (now) {
          active = now.active;
          show(place, about());
          update(now);
          isOld = false;
          isShown = true;
        }
        throw error;
      }
    },
  });
  if (isDone) {
    purposes.delete(code);
    say(`${started} started.`);
    askWhatWaits(); // only the active run counts
  }
  if (isDone || isOld) reload();
  else if (isShown) document.querySelector('#view h1').focus(); // the button that had the focus was replaced
}
