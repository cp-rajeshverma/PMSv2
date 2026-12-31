// "Calls by SIA": the limit of the month, and which models a project allows (CFG-10). For platform admins also all projects.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field, noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { projectNotFound, projectOfNow } from '../../../../02_run/02_code/sia/browser/pages.mjs';
import { ALL_CALLS, callsAddress } from './places.mjs';

const TITLE = 'Calls by SIA';
const CONFIGURATION = 'Configuration';
const INTRO = 'SIA can send a prompt to a model itself. Copy and paste always works too.';
const DOLLAR = 1_000_000; // amounts are in millionths
const LIMIT_WORDS = 'Enter a whole number from 1 to 100,000, or leave the field empty.';

const dollars = new Intl.NumberFormat('en-US');
const limitText = (limit) => `$${dollars.format(limit)}`;
const shareOf = ({ limit, spent }) => (spent.amount / (limit * DOLLAR)) * 100;
/** Rounded down, so it never says 80 before the warning, or 100 while something is left. */
const percentOf = (one) => Math.floor(shareOf(one));

const stateOf = (one) => {
  if (one.state === 'off') return badge('inactive', 'Off');
  if (one.state === 'reached') return badge('blocking', 'Limit reached');
  return one.state === 'warning' ? badge('warning', `${percentOf(one)}% used`) : badge('active', 'On');
};
/** 2026-12: December 2026, and the first day of the month after it. */
function monthOf(month) {
  const [year, number] = month.split('-').map(Number);
  const text = (more, options) =>
    new Intl.DateTimeFormat('en-US', options).format(new Date(year, number - 1 + more, 1));
  return {
    name: text(0, { month: 'long', year: 'numeric' }),
    next: `1 ${text(1, { month: 'short' })}`,
  };
}

/** Only for whoever sees all projects. Without an approved project there is no "this project". */
const scopeButtons = (isAllowed, isAll) =>
  isAllowed &&
  html`<div class="row above"><span class="seg" role="group" aria-label="Which projects">${
    (!isAll || projectOfNow()) &&
    html`<button type="button" data-scope="one" aria-pressed="${String(!isAll)}">This project</button>`
  }<button type="button" data-scope="all" aria-pressed="${String(isAll)}">All projects</button></span></div>`;
const startScope = (view) => {
  for (const button of view.querySelectorAll('[data-scope][aria-pressed=false]'))
    button.onclick = () => {
      location.hash = button.dataset.scope === 'all' ? ALL_CALLS : callsAddress(projectOfNow());
    };
};

/* ---- Setting a limit ---- */
const problemOf = (text) => {
  const plain = text.replace(/[\s,$]/g, '');
  return plain === '' || (/^\d{1,6}$/.test(plain) && Number(plain) >= 1 && Number(plain) <= 100_000)
    ? undefined
    : LIMIT_WORDS;
};
/** one: { project, version, limit }. title: of the project. Gives the answer of the server, or undefined when it was closed. */
async function changeLimit({ project, version, limit }, title) {
  let answer;
  let seen = version;
  const isDone = await openDialog({
    title: title ? `Monthly limit of ${title}` : 'Monthly limit',
    confirm: 'Save limit',
    content: html`${field({
      ...{ name: 'limit', label: 'US dollars a month', value: limit ?? '', autocomplete: 'off' },
      hint: 'A whole number from 1 to 100,000. Leave it empty to switch calls off.',
    })}<p class="small muted above">Counts at once. A limit below what was used stops further calls.</p>`,
    check: ({ limit: text }) => (problemOf(text) ? { limit: problemOf(text) } : {}),
    async send({ limit: text }) {
      const plain = text.replace(/[\s,$]/g, '');
      const body = { version: seen, limit: plain === '' ? null : Number(plain) };
      try {
        answer = await ask(`/projects/${project}/calls/limit`, body, 'PUT');
      } catch (error) {
        if (error.status === 409) {
          // AD-9: what is there now stands beside it, and the next save replaces it.
          const { data } = await ask(`/projects/${project}/calls`);
          seen = data.version;
          error.message += ` The limit is ${data.limit === null ? 'none' : limitText(data.limit)} now. Save again to replace it.`;
        }
        throw error;
      }
    },
  });
  if (isDone) say(answer.data.limit === null ? 'Calls are switched off.' : 'Limit saved.');
  return isDone ? answer : undefined;
}

/* ---- One project ---- */
const PAGE = { title: TITLE, crumbs: [CONFIGURATION, TITLE] };
export const callsPage = (code) =>
  loadPage({
    ...PAGE,
    load: () => ask(`/projects/${code}/calls`),
    page: (answer) => openedPage(code, answer),
    failed: ({ status }) => (status === 404 ? projectNotFound : undefined),
  });

function openedPage(code, answer, problem) {
  const { data, can } = answer;
  const isOwn = data.spent !== null; // people of a customer get no amounts (RULE-CFG-43)
  return {
    ...PAGE,
    intro: INTRO,
    content: html`${scopeButtons(can.limit.ok, false)}${problem && html`<div role="alert">${noticeOf(problem, 'warn')}</div>`}${noticeAbove(answer)}${
      isOwn && data.limit !== null && limitCard(answer)
    }${modelsCard(answer)}${isOwn && html`<p class="small"><a href="#/projects/${code}/usage">See every call in Usage</a></p>`}`,
    after(view, showPage) {
      startScope(view);
      for (const button of view.querySelectorAll('[data-limit]'))
        button.onclick = async () => {
          const next = await changeLimit(data);
          if (!next) return;
          showPage(openedPage(code, next));
          view.querySelector('[data-limit]')?.focus();
        };
      startModels(view, { code, answer, showPage });
    },
  };
}

function noticeAbove({ data, can }) {
  const { state, month } = data;
  const setOne = can.limit.ok && html`<button type="button" class="primary" data-limit>Set a limit</button>`;
  const note = (kind, title, text, action) =>
    html`<div class="note ${kind}" data-state="${state}"><div><b>${title}</b> ${text}</div>${action}</div>`;
  if (state === 'off')
    return note(
      'info',
      'SIA makes no calls for this project.',
      can.limit.ok
        ? 'Set a monthly limit to switch them on.'
        : 'A platform admin can switch them on with a monthly limit.',
      setOne,
    );
  if (state === 'reached')
    return note(
      'bad',
      'No more calls fit into the limit of this month.',
      `The next month begins on ${monthOf(month).next}. A platform admin can set a higher limit. Copy and paste works.`,
    );
  return (
    state === 'warning' &&
    note('warn', `${percentOf(data)}% of the limit is used.`, 'At 100% SIA makes no more calls until the next month.')
  );
}

const tile = (label, value, below) =>
  html`<div class="kpi"><div class="l">${label}</div><div class="v num">${value}</div><div class="d">${below}</div></div>`;
const limitCard = ({ data, can }) => html`<section class="card" data-card="limit">
  <div class="row above"><h2>Limit for ${monthOf(data.month).name}</h2>${stateOf(data)}<span class="fill"></span>${
    can.limit.ok && html`<button type="button" data-limit>Change limit</button>`
  }</div>
  <div class="kpis">${tile('Used', data.spent.text, `${percentOf(data)}% of the limit`)}${tile(
    'Set aside',
    data.held.text,
    data.held.amount > 0 ? 'For running calls and broken connections' : 'No call is running',
  )}${tile('Limit', `${limitText(data.limit)}.00`, `Set by ${data.limit_set.by}, ${timeOf(data.limit_set.at)}`)}</div>
  <progress value="${Math.min(100, shareOf(data))}" max="100" aria-label="Used of the limit"></progress>
  <p class="small muted under">At list price, on the clock of the server. Before each call SIA sets aside what it can cost at most, so the limit is never exceeded. It can stop a little below it. Pasted answers do not count.</p></section>`;

/* ---- Models of the project ---- */
const COLUMNS = ['Allowed', 'Model', 'Who receives the prompt', 'What the provider does with the data'];
const modelsCard = ({ data, can }) => html`<section class="card" data-card="models"><h2>Models of this project</h2>
  <p class="muted above">${
    can.models.ok
      ? 'Take the tick away when this project may not send its prompts to a model. It counts from the next call on.'
      : can.models.why
  }</p><div role="alert" data-notice></div>
  <div class="scroll" tabindex="0" role="region" aria-label="Models of this project"><table>
    <thead><tr>${COLUMNS.map((name) => html`<th scope="col">${name}</th>`)}</tr></thead>
    <tbody>${data.models.map(
      ({ model, name, provider, data_note: note, allowed }) =>
        html`<tr><td>${
          can.models.ok
            ? html`<label class="pick"><input type="checkbox" data-allow="${model}"${allowed && html` checked`}><span class="sr">${name} is allowed</span></label>`
            : allowed
              ? 'Yes'
              : 'No'
        }</td><td class="oneline">${name}</td><td>${provider}</td><td class="words">${note || html`<span class="muted">Not stated</span>`}</td></tr>`,
    )}</tbody></table></div></section>`;

/** Each tick is one decision, so there is no save button. */
function startModels(view, { code, answer, showPage }) {
  const { data } = answer;
  const all = [...view.querySelectorAll('[data-allow]')];
  let isBusy = false;
  for (const input of all) {
    input.onclick = (event) => {
      if (isBusy) event.preventDefault();
    };
    input.onchange = async () => {
      const { allow: model } = input.dataset;
      const { name } = data.models.find((one) => one.model === model);
      isBusy = true;
      const excluded = all.filter((one) => !one.checked).map((one) => one.dataset.allow);
      try {
        const next = await ask(`/projects/${code}/calls/models`, { version: data.version, excluded }, 'PUT');
        say(input.checked ? `${name} is allowed.` : `${name} is not used for this project any more.`);
        if (!view.contains(input)) return;
        showPage(openedPage(code, next));
        view.querySelector(`[data-allow="${model}"]`)?.focus();
      } catch (error) {
        if (!view.contains(input)) return;
        isBusy = false;
        input.checked = !input.checked;
        if (error.status !== 409)
          return show(view.querySelector('[data-card=models] [data-notice]'), noticeOf(error.message));
        const now = await ask(`/projects/${code}/calls`).catch(() => answer);
        if (view.contains(input)) showPage(openedPage(code, now, error.message));
      }
    };
  }
}

/* ---- All projects ---- */
const ALL = { title: 'Calls of all projects', crumbs: [CONFIGURATION, TITLE, 'All projects'] };
export const allCallsPage = () =>
  loadPage({
    ...ALL,
    load: () => ask('/calls'),
    page: openedAll,
    failed: ({ status, message }) =>
      status === 403
        ? { ...ALL, content: html`<div class="state"><h2>This area is for platform admins</h2><p>${message}</p></div>` }
        : undefined,
  });

const ALL_COLUMNS = ['Customer', 'Project', 'State', 'Used this month', 'Set aside', 'Limit'];
const openedAll = ({ data }) => ({
  ...ALL,
  intro: 'The monthly limit of every approved project, and what its calls used this month at list price.',
  content: html`${scopeButtons(true, true)}${
    data.length === 0
      ? html`<div class="state"><h2>No approved project yet</h2><p>A project appears here once it is approved.</p></div>`
      : html`<section class="card"><div class="scroll" tabindex="0" role="region" aria-label="Limits of all projects"><table>
          <thead><tr>${ALL_COLUMNS.map((name) => html`<th scope="col">${name}</th>`)}<th scope="col"><span class="sr">Actions</span></th></tr></thead>
          <tbody>${data.map(lineOf)}</tbody></table></div></section>`
  }`,
  after(view, showPage) {
    startScope(view);
    for (const button of view.querySelectorAll('[data-limit-of]'))
      button.onclick = async () => {
        const { limitOf: code } = button.dataset;
        const one = data.find(({ project }) => project === code);
        if (!(await changeLimit(one, one.title))) return;
        const next = await ask('/calls').catch(() => undefined);
        if (!view.contains(button)) return;
        showPage(next ? openedAll(next) : allCallsPage());
        view.querySelector(`[data-limit-of="${code}"]`)?.focus();
      };
  },
});
const lineOf = (one) => html`<tr data-project="${one.project}">
  <td>${one.customer ?? html`<span class="muted">Not entered yet</span>`}</td>
  <td><a href="${callsAddress(one.project)}">${one.title}</a> <span class="tag mono">${one.project}</span></td>
  <td>${stateOf(one)}</td><td class="num oneline">${one.spent.text}</td><td class="num oneline">${one.held.text}</td>
  <td class="num oneline">${one.limit === null ? html`<span class="muted">None</span>` : limitText(one.limit)}</td>
  <td class="act"><button type="button" class="quiet" data-limit-of="${one.project}">${
    one.limit === null
      ? html`Set a limit<span class="sr"> for ${one.title}</span>`
      : html`Change limit<span class="sr"> of ${one.title}</span>`
  }</button></td></tr>`;
