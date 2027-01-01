// "Models and routing": which model SIA uses for what, the rules, checking a key, and trying a prompt (CFG-07 to CFG-09).
// Models and rules are changed on the page and saved together. What is not saved yet stays in the browser.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { choice, field, noticeOf, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { approvedProjects } from '../../../../01_project/02_code/sia/browser/pages.mjs';
import { callsHome } from './places.mjs';
import {
  differences,
  hasChanged,
  isKept,
  isUsed,
  MOST_MODELS,
  merged,
  mistakesOf,
  modelFrom,
  nameIn,
  numberFrom,
  ruleFrom,
  useField,
  withModel,
  withoutModel,
  withoutRule,
  withRule,
  withRuleUp,
  wrongInModel,
  wrongInRule,
} from './routing.mjs';

const TITLE = 'Models and routing';
const PAGE = { title: TITLE, crumbs: ['Configuration', TITLE] };
const ADDRESS = '/model-configuration';
const ITEM = 'model-configuration'; // what the browser keeps
const KINDS = { questions: 'Questions', draft: 'Draft' };
const EFFORTS = { low: 'Low', medium: 'Medium', high: 'High' };
const listOf = (names) => Object.entries(names).map(([id, name]) => ({ id, name }));
const numbers = new Intl.NumberFormat('en-US');

export const modelsPage = () =>
  loadPage({
    ...PAGE,
    load: () => ask(ADDRESS),
    page: (answer) => firstPage(answer),
    failed: ({ status, message }) => (status === 403 ? onlyAdmins(message) : undefined),
  });
const onlyAdmins = (message) => ({
  ...PAGE,
  content: html`<div class="state"><h2>This area is for platform admins</h2>
    <p>${message} Which models your project allows is on the page Calls by SIA.</p>${
      callsHome() && html`<a class="btn" href="${callsHome()}">Open calls by SIA</a>`
    }</div>`,
});

/** With what this person typed before, also when somebody else has saved meanwhile. */
function firstPage(answer, problem) {
  const text = textOf(ITEM);
  const { version, content } = answer.data;
  const kept = isKept(text.earlier?.value) ? text.earlier.value : undefined;
  const state = kept ?? { version, base: content, content };
  const isConflict = kept !== undefined && kept.version !== version;
  if (kept && !isConflict && !hasChanged(kept)) text.drop();
  return openedPage(
    { answer, text, problem, isConflict, backAt: !problem && !isConflict && kept && text.earlier?.at },
    state,
  );
}

/** page: { answer, text, problem, isConflict, backAt, tried }. state: { version, base, content }. */
function openedPage(page, state) {
  const { answer, problem, isConflict, backAt } = page;
  const { data, can } = answer;
  const isUnsaved = hasChanged(state);
  return {
    ...PAGE,
    intro: html`<span class="tag mono">${data.revision}</span> Which model SIA uses for what. The rules are read from top to bottom, and the first one that fits counts.`,
    content: html`${problem && html`<div role="alert">${noticeOf(problem)}</div>`}${isConflict && conflictNotice(data)}${
      backAt &&
      html`<div class="note info" data-back><div><b>What you changed ${timeOf(backAt)} is back.</b> It is not saved yet.</div><button type="button" data-discard>Discard</button></div>`
    }${keyNotices(data)}${modelsCard(state.content, data)}${rulesCard(state.content, data)}${tryCard(page.tried, data)}${
      !isUnsaved && data.warnings.map((one) => html`<div data-warning>${noticeOf(one, 'warn')}</div>`)
    }<div data-saving><div role="alert" data-notice></div>${savePair(page, can, isUnsaved)}</div>`,
    after(view, showPage) {
      const work = workOf(view, showPage, page, state);
      page.text.open({ isUnsaved });
      startEditing(work);
      startKeys(work);
      startTrying(work);
      startSaving(work);
    },
  };
}

function workOf(view, showPage, page, state) {
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const again = (more, next = state, focus = undefined) => {
    showPage(openedPage({ ...page, ...more }, next));
    if (focus) view.querySelector(focus)?.focus();
  };
  return {
    ...{ view, page, state, data: page.answer.data, showPage },
    isShown: () => mark.isConnected,
    /** The same page with another part of it, or another state. focus: a selector. */
    again,
    /** The same page with other content, which is kept in the browser until it is saved. */
    change(content, focus) {
      const next = { ...state, content };
      if (hasChanged(next)) page.text.keep(TITLE, next);
      else page.text.drop();
      again({ backAt: undefined, problem: undefined }, next, focus);
    },
  };
}

/* ---- Notices ---- */
const conflictNotice = ({ saved }) =>
  html`<div class="note warn" role="alert" data-conflict><div><b>${saved.by ?? 'SIA'} saved this ${timeOf(saved.at)}.</b> Nothing of yours was saved. Your changes stay on this page. See what differs before you save again.</div>
    <button type="button" data-differs>See what differs</button></div>`;

function keyNotices({ content, states }) {
  const namesWith = (wanted) => [
    ...new Set(content.models.filter((_one, index) => states[index].key === wanted).map(({ key_name: name }) => name)),
  ];
  const missing = namesWith('not_set');
  return html`${
    missing.length > 0 &&
    states.every(({ key }) => key === 'not_set') &&
    html`<div class="note warn" data-no-key><div><b>No key is set, so SIA cannot call a model.</b> Whoever runs the server enters it there, as ${missing.join(', ')}, and starts SIA again. Copy and paste works meanwhile.</div></div>`
  }${namesWith('not_accepted').map(
    (name) =>
      html`<div class="note bad" data-not-accepted><div><b>The provider does not accept ${name}.</b> It may have been replaced or withdrawn. Whoever runs the server can enter another one.</div></div>`,
  )}`;
}

/* ---- Models ---- */
const table = (label, columns, rows) =>
  html`<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table>
    <thead><tr>${columns.map((name) => html`<th scope="col">${name}</th>`)}<th scope="col"><span class="sr">Actions</span></th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
const button = (name, value, label, about, more) =>
  html`<button type="button" class="quiet" data-${name}="${value}"${more}>${label}<span class="sr"> ${about}</span></button>`;

const KEYS = {
  set: ['passed', 'Set'],
  not_set: ['blocking', 'Not set'],
  not_accepted: ['blocking', 'Not accepted'],
};
/** What the server knows about the key with this name. A name that was typed just now is known after saving. */
function keyOf(name, { content, states }) {
  const index = content.models.findIndex((one) => one.key_name === name);
  return index < 0 ? html`<span class="muted">Known after saving</span>` : badge(...KEYS[states[index].key]);
}
const modelsCard = (content, data) => html`<section class="card" data-card="models">
  <div class="row above"><h2>Models</h2><button type="button" data-add-model>Add a model with a use</button></div>
  ${table(
    'Models with their use',
    ['Name and use', 'Model', 'Largest prompt', 'Longest answer', 'Key'],
    content.models.map((one, index) => {
      const known = data.choices.models.find(({ model }) => model === one.model);
      return html`<tr><td class="words"><b>${one.name}</b>${!one.offered && html` <span class="tag">Not offered</span>`}${
        one.id === null && html` <span class="tag">New</span>`
      }<br><span class="muted">${one.use}</span></td>
        <td class="words">${known?.name ?? one.model}<br><span class="muted">${known?.provider}${one.data_note && `. ${one.data_note}`}</span></td>
        <td class="num oneline">${numbers.format(one.largest_prompt)} characters</td>
        <td class="num oneline">${numbers.format(one.longest_answer)} tokens</td>
        <td>${keyOf(one.key_name, data)}<br><span class="mono small muted">${one.key_name}</span></td>
        <td class="act">${button('model', index, 'Change', one.name)}${
          one.id === null && !isUsed(content, one) && button('remove-model', index, 'Remove', one.name)
        }${one.id !== null && button('check', index, 'Check key', `of ${one.name}`)}</td></tr>`;
    }),
  )}<p class="small muted under">SIA never shows a key. It is entered only on the server.</p></section>`;

const plainField = (name, label, value, hint) => field({ name, label, value, hint, autocomplete: 'off' });
/** index: the place of the model, or undefined for a new one. Gives the model, or undefined when it was closed. */
async function askModel({ content }, { choices }, index) {
  const before = content.models[index];
  let given;
  const isDone = await openDialog({
    title: before ? `Change ${before.name}` : 'Add a model with a use',
    confirm: before ? 'Take over' : 'Add',
    content: html`${plainField('name', 'Name', before?.name ?? '')}${choice({
      ...{ name: 'model', label: 'Model', none: 'Choose a model', value: before?.model },
      options: choices.models.map(({ model, name, provider, has_price: hasPrice }) => ({
        ...{ id: model, name: `${name}, ${provider}${hasPrice ? '' : ', without a price'}` },
      })),
    })}${plainField('use', 'What it is for (optional)', before?.use ?? '')}<div class="two">${choice({
      ...{ name: 'effort', label: 'How thorough', none: 'Choose one', value: before?.effort ?? 'medium' },
      options: listOf(EFFORTS),
    })}${plainField('largest_prompt', 'Largest prompt, in characters', before?.largest_prompt ?? 400_000)}${plainField(
      'longest_answer',
      'Longest answer, in tokens',
      before?.longest_answer ?? 32_000,
      'From 1,000 to 64,000. What the model thinks counts too. The more, the more is set aside.',
    )}${plainField(
      'key_name',
      'Name of the key',
      before?.key_name ?? 'SIA_KEY_ANTHROPIC',
      'Only the name of the variable on the server, never the key.',
    )}</div>${plainField(
      'data_note',
      'What the provider does with the data (optional)',
      before?.data_note ?? '',
      'People read it before a call.',
    )}${
      before &&
      html`<label class="pick"><input type="checkbox" name="offered"${before.offered && html` checked`}><span>Can be used</span></label>`
    }`,
    check: (values) =>
      wrongInModel(
        values,
        content.models.filter((_one, at) => at !== index).map(({ name }) => name),
      ),
    async send(values) {
      given = modelFrom(values, before);
    },
  });
  return isDone ? given : undefined;
}

/* ---- Rules ---- */
const sizeText = ({ smallest, largest }) => {
  if (smallest !== null && largest !== null) return `${numbers.format(smallest)} to ${numbers.format(largest)}`;
  if (largest !== null) return `up to ${numbers.format(largest)}`;
  return smallest === null ? 'Any' : `from ${numbers.format(smallest)}`;
};
const rulesCard = (content, { choices }) => html`<section class="card" data-card="rules">
  <div class="row above"><h2>Rules</h2><button type="button" data-add-rule>Add a rule</button></div>
  ${table(
    'Rules',
    ['No.', 'Kind of prompt', 'Stage', 'Chunk', 'Size in characters', 'Models, in this order'],
    content.rules.map((rule, index) => {
      const about = `, rule ${index + 1}`;
      const stage = choices.stages.find((one) => one.stage === rule.stage);
      return html`<tr data-rule-line><td class="num">${index + 1}</td><td>${KINDS[rule.kind] ?? 'Any'}</td>
        <td>${rule.stage === null ? 'Any' : `${rule.stage} ${stage?.name ?? ''}`}</td><td>${rule.chunk ?? 'Any'}</td>
        <td class="num oneline">${sizeText(rule)}</td>
        <td class="words">${rule.use.map((name, at) => html`${at > 0 && html`<br>`}${at + 1}. ${nameIn(content, name)}`)}</td>
        <td class="act">${button('up', index, 'Up', about, index === 0 && html` disabled`)}${button('rule', index, 'Change', about)}${button('remove-rule', index, 'Remove', about)}</td></tr>`;
    }),
  )}<p class="small muted under">Copy and paste is always possible, also when no rule fits.</p></section>`;

async function askRule({ content }, { choices }, index) {
  const before = content.rules[index];
  let given;
  const any = (name, label, options, value) => choice({ name, label, options, value, none: 'Any' });
  const models = content.models.map(({ id, name }) => ({ id: id ?? name, name }));
  const isDone = await openDialog({
    title: before ? `Change rule ${index + 1}` : 'Add a rule',
    confirm: before ? 'Take over' : 'Add',
    content: html`<div class="two">${any('kind', 'Kind of prompt', listOf(KINDS), before?.kind)}${any(
      'stage',
      'Stage',
      stagesOf(choices),
      before?.stage === null || before === undefined ? undefined : String(before.stage),
    )}${any('chunk', 'Chunk', chunksOf(choices), before?.chunk)}${plainField(
      'smallest',
      'Smallest size (optional)',
      before?.smallest ?? '',
      'In characters',
    )}${plainField('largest', 'Largest size (optional)', before?.largest ?? '', 'In characters')}</div>${Array.from(
      { length: Math.min(MOST_MODELS, models.length) },
      (_one, at) =>
        choice({
          ...{ name: useField(at), label: at === 0 ? 'First' : `Then, place ${at + 1} (optional)` },
          ...{ options: models, value: before?.use[at], none: at === 0 ? 'Choose a model' : 'None' },
        }),
    )}`,
    check: wrongInRule,
    async send(values) {
      given = ruleFrom(values);
    },
  });
  return isDone ? given : undefined;
}
const stagesOf = ({ stages }) => stages.map(({ stage, name }) => ({ id: String(stage), name: `${stage} ${name}` }));
const chunksOf = ({ stages }) =>
  [...new Set(stages.flatMap(({ chunks }) => chunks))].map((code) => ({ id: code, name: code }));

/* ---- Changing ---- */
function startEditing({ view, state, data, page, change, isShown, showPage }) {
  const { content } = state;
  const each = (name, work) => {
    for (const one of view.querySelectorAll(`[data-${name}]`))
      one.onclick = () => work(Number(one.getAttribute(`data-${name}`)));
  };
  const edit = async (dialog, put, index, focus) => {
    const given = await dialog(state, data, index);
    if (given && isShown()) change(put(content, index, given), focus);
  };
  view.querySelector('[data-add-model]').onclick = () => edit(askModel, withModel, undefined, '[data-add-model]');
  view.querySelector('[data-add-rule]').onclick = () => edit(askRule, withRule, undefined, '[data-add-rule]');
  each('model', (index) => edit(askModel, withModel, index, `[data-model="${index}"]`));
  each('rule', (index) => edit(askRule, withRule, index, `[data-rule="${index}"]`));
  each('remove-model', (index) => change(withoutModel(content, index), '[data-add-model]'));
  each('remove-rule', (index) => change(withoutRule(content, index), '[data-add-rule]'));
  // The keyboard goes with the rule.
  each('up', (index) => change(withRuleUp(content, index), index > 1 ? `[data-up="${index - 1}"]` : '[data-rule="0"]'));

  const discard = view.querySelector('[data-discard]');
  if (discard)
    discard.onclick = () => {
      page.text.drop();
      showPage(firstPage(page.answer));
    };
  const differs = view.querySelector('[data-differs]');
  if (differs) differs.onclick = () => showDifferences({ state, data, page, showPage });
}

/** AD-9: what the person did not change is taken over from what is saved now. */
async function showDifferences({ state, data, page, showPage }) {
  const found = differences(state, data.content);
  const isDone = await openDialog({
    title: 'What differs',
    confirm: 'Keep my changes',
    content: html`${
      found.length > 0
        ? html`<dl class="kv">${found.map(({ label, mine, now }) => html`<dt>${label}</dt><dd>Yours: ${mine}. Saved now: ${now}</dd>`)}</dl>`
        : html`<p>Both changed different things.</p>`
    }<p class="small muted under">Everything that you did not change is taken over.</p>`,
    async send() {},
  });
  if (!isDone) return;
  const next = { version: data.version, base: data.content, content: merged(state, data.content) };
  if (hasChanged(next)) page.text.keep(TITLE, next);
  else page.text.drop();
  showPage(openedPage({ ...page, isConflict: false, problem: undefined, backAt: undefined }, next));
  say('Your changes are on the page. They are not saved yet.');
}

/* ---- Keys ---- */
function startKeys({ view, state, data, page, again, isShown }) {
  let isBusy = false;
  for (const one of view.querySelectorAll('[data-check]'))
    one.onclick = async () => {
      if (isBusy) return;
      isBusy = true;
      const index = Number(one.dataset.check);
      const { key_name, model } = state.content.models[index];
      say('Asking the provider …');
      try {
        const { result, text } = (await ask(`${ADDRESS}/check-key`, { key_name, model })).data;
        say(text);
        if (!isShown()) return;
        const key = { works: 'set', no_model: 'set', not_set: 'not_set', not_accepted: 'not_accepted' }[result];
        const states = data.states.map((known, at) =>
          key && data.content.models[at].key_name === key_name ? { ...known, key } : known,
        );
        again({ answer: { ...page.answer, data: { ...data, states } } }, state, `[data-check="${index}"]`);
      } catch ({ message }) {
        say(message);
      }
      isBusy = false;
    };
}

/* ---- Trying a prompt ---- */
/** The fields have names of their own, because a dialog above the page has a "kind" too, and an id is there only once. */
const ofTry = (name) => `try-${name}`;
const tryCard = (tried, { choices }) => {
  const { values, answer } = tried ?? { values: { kind: 'draft', stage: '0', chunk: 'B', characters: '9400' } };
  const one = (name, label, options, none) => choice({ name: ofTry(name), label, options, none, value: values[name] });
  return html`<section class="card" data-card="try"><h2>Try a prompt</h2>
    <p class="muted above">Uses the rules as they are on this page, also when they are not saved. Nothing is sent.</p>
    <div role="alert" data-notice></div>
    <form novalidate><div class="two">${one('kind', 'Kind of prompt', listOf(KINDS), 'Choose one')}${one(
      'stage',
      'Stage',
      stagesOf(choices),
      'Choose one',
    )}${one('chunk', 'Chunk', chunksOf(choices), 'None')}${plainField(ofTry('characters'), 'Size in characters', values.characters)}${one(
      'project',
      'Project (optional)',
      approvedProjects().map(({ code, title }) => ({ id: code, name: title })),
      'Any',
    )}</div><button>Try</button></form>
    <div role="status" data-tried tabindex="-1">${answer && resultOf(answer)}</div></section>`;
};
function resultOf({ rule, order }) {
  if (rule === null) return html`<p class="under"><b>No rule fits.</b> Copy and paste.</p>`;
  const first = order.find(({ state }) => state === 'use');
  const words = ({ state, why }) =>
    ({ use: 'is used', next: 'comes next when it fails', skipped: `is skipped. ${why}` })[state];
  return html`<p class="under"><b>Rule ${rule}: ${first ? `${first.name}, ${first.model_name}` : 'no model can be called, so copy and paste'}</b></p>
    <ol class="list">${order.map((one) => html`<li>${one.name} ${words(one)}</li>`)}<li>Copy and paste</li></ol>`;
}
const valuesIn = (typed) =>
  Object.fromEntries(Object.entries(typed).map(([name, value]) => [name.slice(ofTry('').length), value]));
function startTrying({ view, state, page, again }) {
  const card = view.querySelector('[data-card=try]');
  startForm(card, {
    check(typed) {
      const { kind, stage, characters } = valuesIn(typed);
      const size = numberFrom(characters);
      return {
        ...(kind ? {} : { [ofTry('kind')]: 'Choose one.' }),
        ...(stage ? {} : { [ofTry('stage')]: 'Choose one.' }),
        ...(size ? {} : { [ofTry('characters')]: 'Enter a whole number of characters, for example 9400.' }),
      };
    },
    async send(typed) {
      const values = valuesIn(typed);
      const { kind, stage, chunk, characters, project } = values;
      const body = { kind, stage: Number(stage), chunk: chunk || null, characters: numberFrom(characters) };
      let answer;
      try {
        answer = await ask(`${ADDRESS}/try`, { ...body, content: state.content, project: project || null });
      } catch (error) {
        const { project: ofProject, characters: ofSize, ...others } = error.fields ?? {};
        const list = mistakesOf(others, state.content);
        if (list.length > 0) error.message = `The rules on this page have a mistake. ${list.join(' ')}`;
        error.fields = {
          ...(ofProject && { [ofTry('project')]: ofProject }),
          ...(ofSize && { [ofTry('characters')]: ofSize }),
        };
        throw error;
      }
      if (card.isConnected) again({ ...page, tried: { values, answer: answer.data } }, state, '[data-tried]');
    },
  });
}

/* ---- Saving ---- */
function savePair({ answer, isConflict }, can, isUnsaved) {
  const { revision, locked } = answer.data;
  const next = `r0.${Number(revision.slice('r0.'.length)) + 1}`;
  const why = can.save.ok
    ? isConflict
      ? 'See what differs first.'
      : !isUnsaved && 'Nothing has changed.'
    : can.save.why;
  const what = locked
    ? `${revision} was used for a call and is locked, so both buttons start ${next}.`
    : `Save updates ${revision}. Save as revision keeps ${revision} and starts ${next}.`;
  const one = (as, words, look) =>
    html`<button type="button" class="${look}" data-save="${as}" aria-describedby="why"${why && html` disabled`}>${words}</button>`;
  return html`<div class="save" role="group" aria-label="Save"><div class="why" id="why" role="status">${why || what}</div>${one(
    'update',
    'Save',
    'primary',
  )}${one('revision', 'Save as revision', '')}</div>`;
}

function startSaving({ view, state, page, isShown, showPage }) {
  const place = view.querySelector('[data-saving]');
  const notice = place.querySelector('[data-notice]');
  let isBusy = false;
  for (const one of place.querySelectorAll('[data-save]'))
    one.onclick = async () => {
      if (isBusy) return;
      isBusy = true;
      place.setAttribute('aria-busy', 'true');
      show(notice, html``);
      const body = { version: state.version, as_revision: one.dataset.save === 'revision', content: state.content };
      try {
        const answer = await ask(ADDRESS, body, 'PUT');
        say(`${TITLE} saved in ${answer.data.revision}.`);
        // Otherwise the person changed something meanwhile. It stays, and comes together with what was saved (AD-9).
        if (!isShown()) return;
        page.text.drop();
        showPage(firstPage(answer));
      } catch (error) {
        if (!isShown()) return;
        isBusy = false;
        place.removeAttribute('aria-busy');
        if (error.status === 409) {
          const now = await ask(ADDRESS).catch(() => undefined);
          if (now && isShown()) return showPage(firstPage(now));
        }
        const list = mistakesOf(error.fields ?? {}, state.content);
        show(
          notice,
          list.length > 0
            ? html`<div class="note bad"><div><b>Nothing was saved.</b> <ul class="list">${list.map((text) => html`<li>${text}</li>`)}</ul></div></div>`
            : noticeOf(`${error.message} Your changes are still on this page.`),
        );
        notice.scrollIntoView({ block: 'nearest' });
      }
    };
}
