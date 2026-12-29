// The page Runs: every run of a project, and starting, activating and deactivating one. The server decides who may do
// what, and gives the reasons (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field, noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { approvedProjects, askApproved } from '../../../../01_project/02_code/sia/browser/pages.mjs';

const TITLE = 'Runs';
const MOST = 500; // rows of a list, the most that the server gives at once
const LONGEST_PURPOSE = 200; // as in the contract

const listOf = (code) => ask(`/projects/${code}/runs?limit=${MOST}`);
/** An archived project is not in the list of approved ones, so it has only its code here. */
const crumbsOf = (code) => ['Work', approvedProjects().find((one) => one.code === code)?.title ?? code, TITLE];

/** problem: what the server said to an action. The page shows it above the runs as they are now. */
export const runsPage = (code, problem) =>
  loadPage({
    title: TITLE,
    crumbs: crumbsOf(code),
    load() {
      askApproved(); // somebody else can have archived the project
      return listOf(code);
    },
    page: (answer) => listPage(code, answer, problem),
    failed: ({ status }) => (status === 404 ? NOT_FOUND : undefined),
  });

const NOT_FOUND = {
  title: 'Project not found',
  crumbs: ['Work', 'Not found'],
  content: html`<div class="state"><h2>This project does not exist, or you cannot open it</h2>
    <p>Look at the code in the address, or ask a project admin to give you access.</p>
    <a class="btn" href="#/">Go to the first page</a></div>`,
};

const listPage = (code, answer, problem) => ({
  title: TITLE,
  crumbs: crumbsOf(code),
  intro: 'A run is one attempt at turning the idea into documents. A project has one active run at a time.',
  actions: answer.data.length > 0 && newRun(answer), // the empty page has it in the middle
  content: html`${problem && html`<div role="alert" data-problem>${noticeOf(problem)}</div>`}${answer.notices.map(
    ({ kind, text }) => html`<div data-notices>${noticeOf(text, kind)}</div>`,
  )}${answer.data.length === 0 ? noRuns(answer) : tableOf(answer)}`,
  after(view, showPage) {
    const reload = (refused) => showPage(runsPage(code, refused));
    const actions = { code, answer, reload, update: (now) => showPage(listPage(code, now)) };
    const start = view.querySelector('[data-new]');
    if (start) start.onclick = () => startRun(actions);
    for (const button of view.querySelectorAll('[data-switch]'))
      button.onclick = () => switchRun(button.dataset.switch, button.dataset.run, actions);
  },
});

const newRun = ({ can }) => can.start.ok && html`<button class="primary" data-new>New run</button>`;
const noRuns = (answer) =>
  html`<div class="state"><h2>No runs yet</h2><p>${
    answer.can.start.ok
      ? 'Start a run and say what it is for. Its documents, reviews and activity are kept together.'
      : answer.can.start.why
  }</p>${newRun(answer)}</div>`;

const canSwitch = ({ can }) => can.activate.ok || can.deactivate.ok;
function tableOf(answer) {
  const { data, more, can } = answer;
  const hasActions = data.some(canSwitch);
  const names = ['Run', 'Purpose', 'Status', 'Started', 'Documents', 'Chunks validated'];
  return html`${
    more &&
    html`<div class="note"><div><b>There are more runs than this page can show.</b> The newest ${data.length} are here.</div></div>`
  }<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Runs"><table>
    <thead><tr>${names.map((name) => html`<th scope="col">${name}</th>`)}${
      hasActions && html`<th scope="col"><span class="sr">Actions</span></th>`
    }</tr></thead><tbody>${data.map((run) => rowOf(run, hasActions))}</tbody></table></div></div>${whyNot(can, data, hasActions)}`;
}

/** What nobody can press is not shown. This says who can, or what has to happen first. */
function whyNot({ start }, [{ can }], hasActions) {
  const reasons = [...(start.ok ? [] : [start.why]), ...(hasActions ? [] : [can.activate.why, can.deactivate.why])];
  return reasons.length > 0 && html`<p class="small muted" data-why>${[...new Set(reasons)].join(' ')}</p>`;
}

/** The run is no link before it has a page. */
const rowOf = ({ run, purpose, status, in_ram, started_at, progress, can }, hasActions) => html`<tr>
  <td><b>${run}</b></td><td>${purpose}</td><td>${badge(status)}${in_ram && html` <span class="tag">In RAM</span>`}</td>
  <td>${timeOf(started_at)}</td><td class="num">${progress.documents}</td>
  <td class="num">${progress.chunks > 0 ? `${progress.validated} of ${progress.chunks}` : 'None yet'}</td>${
    hasActions &&
    html`<td class="act">${can.deactivate.ok && switchButton('deactivate', run)}${can.activate.ok && switchButton('activate', run)}</td>`
  }</tr>`;
const switchButton = (name, run) =>
  html`<button class="quiet" data-switch="${name}" data-run="${run}">${SWITCHES[name].confirm}<span class="sr"> ${run}</span></button>`;

/** AD-9: the server says who was faster. When is added here, in the time zone of the browser. */
const textOf = ({ message, changed }) => (changed ? `${message} That was ${timeOf(changed.at)}.` : message);
/** Nobody knows whether it was taken. Sending the same again is safe. */
const isUnclear = ({ status }) => status === 0 || status >= 500;

const replacing = (active) => (active ? `${active} is active and will be deactivated. Nothing in it is lost.` : '');

/* ---- Activate and deactivate ---- */
const SWITCHES = {
  activate: {
    confirm: 'Activate',
    text: (run, active) => `${replacing(active)} The team then saves into ${run}.`.trim(),
    said: (run) => `${run} activated.`,
  },
  deactivate: {
    confirm: 'Deactivate',
    text: () =>
      'The project then has no active run. Documents can be read, but nothing can be saved until a run is active again.',
    said: (run) => `${run} deactivated.`,
  },
};

/** RULE-RUN-09: what was refused closes the question, because the page shows something else than the server has. */
async function switchRun(name, run, { code, answer: { data, active }, reload }) {
  const { confirm, text, said } = SWITCHES[name];
  const { version } = data.find((one) => one.run === run);
  const refused = new AbortController();
  let problem;
  let isOld = false;
  const isDone = await openDialog({
    ...{ title: `${confirm} ${run}?`, confirm, content: html`<p>${text(run, active)}</p>`, signal: refused.signal },
    async send() {
      try {
        await ask(`/projects/${code}/runs/${run}/${name}`, {
          version,
          ...(name === 'activate' ? { replaces: active } : {}),
        });
      } catch (error) {
        if (error.status === 401) throw error; // the person did not sign in again, so nothing was done
        isOld = true;
        if (!isUnclear(error)) {
          problem = textOf(error);
          refused.abort();
        }
        throw error;
      }
    },
  });
  if (isDone) say(said(run));
  if (isDone || isOld) reload(problem);
}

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
  }
  if (isDone || isOld) reload();
  else if (isShown) document.querySelector('#view h1').focus(); // the button that had the focus was replaced
}
