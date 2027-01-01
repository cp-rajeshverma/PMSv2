// Changing a pack (RULE-CFG-44, RULE-CFG-45): the page edits a draft that nobody uses. What is not saved yet stays in the browser.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field, hintPlace, noticeOf, ticks } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import {
  alertOf,
  askAfterConflict,
  askInDialog,
  askNewer,
  button,
  focusOn,
  mistakesCard,
  newerNotice,
  noAccess,
  onceSender,
  reasonField,
  table,
  wrongReason,
} from './draft-parts.mjs';
import { failedPack, ruleCell } from './pack.mjs';
import {
  artifactsText,
  CONDITIONS,
  continued,
  differences,
  goOn,
  hasChanged,
  isKept,
  isNewer,
  isOutdated,
  ruleFrom,
  stagesText,
  stateOf,
  withoutRule,
  withRule,
  wrongInRule,
} from './pack-values.mjs';
import { packCrumbs } from './packs.mjs';
import { isSame, revisionAfter } from './parts.mjs';
import { PACKS, packAddress } from './places.mjs';
import { ARTIFACTS, STAGES, stageName } from './stage-names.mjs';

const WAITING = { title: 'Change a pack', crumbs: packCrumbs('Change') };
const SUGGESTION = 'suggestion'; // not "reason": the dialog above this page has a field with that name
const LONGEST_TEXT = 500; // as in the contract. What is too long for a pack is named as a mistake
const apiOf = (id) => `/packs/${id}`;

export const packEditPage = (id) =>
  loadPage({ ...WAITING, load: () => ask(apiOf(id)), page: (answer) => firstPage(answer), failed: failedPack });

const headOf = ({ id, content, draft }) => {
  const name = (content ?? draft.content).short_name;
  return {
    ...{ title: `Change ${name}`, crumbs: packCrumbs({ href: packAddress(id), label: name }, 'Change') },
    intro: content
      ? 'Projects use the earlier text until you put this one into use.'
      : 'Nobody can choose this pack before you put it into use.',
  };
};

/** With what this person typed before, also when somebody else has saved meanwhile. */
function firstPage(answer, problem) {
  const { data, can } = answer;
  if (!can.change.ok)
    return {
      ...headOf(data),
      intro: undefined,
      content: noAccess(
        'This area is for platform admins',
        'A pack for all projects is changed by them.',
        packAddress(data.id),
        'Back to the pack',
      ),
    };
  const text = textOf(`pack/${data.id}`);
  const kept = isKept(text.earlier?.value) ? text.earlier.value : undefined;
  const isConflict = kept !== undefined && isOutdated(kept, data);
  const isBack = kept && (isConflict || hasChanged(kept));
  if (kept && !isBack) text.drop();
  const backAt = !problem && !isConflict && isBack ? text.earlier.at : undefined;
  return openedPage({ answer, text, problem, isConflict, backAt }, isBack ? kept : stateOf(data));
}

/** page: { answer, text, problem, isConflict, backAt }. state: of stateOf. */
function openedPage(page, state) {
  const { answer, problem, isConflict, backAt } = page;
  const { data } = answer;
  return {
    ...headOf(data),
    content: html`${alertOf(problem)}${isConflict && conflictNotice(data)}${
      backAt &&
      html`<div class="note info" data-back><div><b>What you changed ${timeOf(backAt)} is back.</b> It is not saved yet.</div><button type="button" data-undo>Discard</button></div>`
    }${!isConflict && !state.goesOn && isNewer(data) && newerNotice(data)}${confirmationNotice(data)}${mistakesCard(data.draft?.mistakes)}
      ${aboutCard(state.content, data.choices)}${rulesCard(state.content)}
      <div data-saving><div role="alert" data-notice></div><div data-pair>${savePair(page, state)}</div></div>`,
    after(view, showPage) {
      page.text.open({ isUnsaved: hasChanged(state) });
      startEditing(workOf(view, showPage, page, state));
    },
  };
}

/* ---- What stands there ---- */
const conflictNotice = ({ draft, saved }) => {
  const { by, at } = draft?.saved ?? saved;
  return html`<div class="note warn" role="alert" data-conflict><div><b>${by ?? 'SIA'} saved this ${timeOf(at)}.</b> Nothing of yours was saved. Your changes stay on this page. See what differs before you save again.</div>
    <button type="button" data-differs>See what differs</button></div>`;
};
/** RULE-CFG-46. */
const confirmationNotice = ({ confirmed }) =>
  confirmed &&
  html`<div class="note warn" data-confirmation><div><b>The confirmation ends with a changed text.</b> It was given by the ${confirmed.by}. After that the pack is a starter again.</div></div>`;

const plainField = (name, label, value, longest, hint) =>
  field({ name, label, value, longest, hint, autocomplete: 'off' });
const linesField = (name, label, value, hint) =>
  field({ name, label, value, hint, type: 'lines', longest: LONGEST_TEXT, autocomplete: 'off' });
const ANY = 'for_any_project';
const aboutCard = (content, choices) => html`<section class="card" data-card="about"><h2>About the pack</h2>
  <div class="two">${plainField('short_name', 'Short name', content.short_name, 20, 'Prompts and runs name the pack with it.')}${plainField('name', 'Name', content.name, 80)}</div>
  ${linesField('standard', 'Standard', content.standard, 'What it is about, with edition or year. At most 300 characters, as in the next two.')}${linesField('scope', 'For whom', content.scope)}
  <label class="pick"><input type="checkbox" name="${ANY}"${content[ANY] && html` checked`}><span>For any project. Then it is never suggested.</span></label>
  <div data-conditions${content[ANY] && html` hidden`}>${Object.entries(CONDITIONS).map(
    ([name, label]) =>
      html`${ticks({
        ...{ name, legend: `Suggested for these ${label.toLowerCase()}`, chosen: content[name] },
        options: [
          ...choices[name],
          // Something that is there already is never lost without a word.
          ...content[name].filter((id) => !choices[name].some((one) => one.id === id)).map((id) => ({ id, name: id })),
        ],
      })}${hintPlace(name)}`,
  )}</div>
  ${linesField(SUGGESTION, 'Reason of a suggestion', content.reason, 'Project setup shows it beside the pack.')}</section>`;

const rulesCard = ({ rules }) => html`<section class="card" data-card="rules">
  <div class="row above"><h2>Rules</h2><span class="tag num">${rules.length}</span><button type="button" data-add-rule>Add a rule</button></div>
  ${
    rules.length === 0
      ? html`<p class="muted">None yet. A pack needs at least one.</p>`
      : table(
          'Rules',
          ['Id', 'Rule', 'Stages', 'Documents', undefined],
          rules.map(
            (rule, index) => html`<tr data-rule-line><td class="mono oneline">${rule.id}</td>${ruleCell(rule)}
              <td>${stagesText(rule)}</td><td>${artifactsText(rule)}</td>
              <td class="act">${button('rule', index, 'Change', rule.id)}${button('remove-rule', index, 'Remove', rule.id, 'danger')}</td></tr>`,
          ),
        )
  }</section>`;

function savePair({ answer, isConflict }, state) {
  const { data, can } = answer;
  const why = isConflict
    ? 'See what differs first.'
    : hasChanged(state)
      ? 'Save the draft before you put it into use.'
      : !can.use.ok && can.use.why;
  return html`<div class="save" role="group" aria-label="Save"><div class="why" id="why" role="status">${
    why || 'The draft is saved. Nobody uses it yet.'
  }</div>${
    data.draft && html`<button type="button" class="danger" data-discard>Discard the draft</button>`
  }<button type="button" data-save="draft"${isConflict && html` disabled`}>Save draft</button>
    <button type="button" class="primary" data-use aria-describedby="why"${why && html` disabled`}>Put into use</button></div>`;
}

/* ---- Rules ---- */
/** index: the place of the rule, or undefined for a new one. Gives the rule, or undefined when it was closed. */
async function askRule({ content }, { content: inUse }, index) {
  const before = content.rules[index];
  const others = content.rules.filter((_one, at) => at !== index).map(({ id }) => id);
  const isFixed = before !== undefined && (inUse?.rules.some(({ id }) => id === before.id) ?? false); // RULE-CFG-01
  let element;
  /** Ticks with the same name are several values, and the form gives only one of them. */
  const ticked = (name) => [...element.querySelectorAll(`[name="${name}"]:checked`)].map(({ value }) => value);
  const given = (values) => ({
    ...{ id: values['rule-id'], title: values['rule-title'], text: values['rule-text'] },
    ...{ stages: ticked('rule-stages'), artifacts: ticked('rule-artifacts') },
  });
  let rule;
  const isDone = await openDialog({
    title: before ? `Change ${before.id}` : 'Add a rule',
    confirm: before ? 'Take over' : 'Add',
    content: html`${field({
      ...{
        name: 'rule-id',
        label: 'Id',
        value: before?.id ?? '',
        autocomplete: 'off',
        longest: 30,
        isCode: true,
        isFixed,
      },
      hint: isFixed ? 'It never changes.' : 'Capital letters, a hyphen and two digits, for example DPDP-07.',
    })}${plainField('rule-title', 'Title', before?.title ?? '', 80)}${linesField(
      'rule-text',
      'What has to be true',
      before?.text ?? '',
      'In your own words, with at most 300 characters. Do not copy the text of a standard.',
    )}${ticks({
      ...{ name: 'rule-stages', legend: 'Stages', chosen: (before?.stages ?? []).map(String) },
      options: STAGES.map((_name, stage) => ({ id: String(stage), name: stageName(stage) })),
    })}${hintPlace('rule-stages')}${ticks({
      ...{ name: 'rule-artifacts', legend: 'Documents', chosen: before?.artifacts ?? [] },
      options: Object.entries(ARTIFACTS).map(([id, name]) => ({ id, name })),
    })}${hintPlace('rule-artifacts')}`,
    start(dialog) {
      element = dialog;
    },
    check: (values) => wrongInRule(given(values), others),
    async send(values) {
      rule = ruleFrom(given(values));
    },
  });
  return isDone ? rule : undefined;
}

/* ---- Changing ---- */
function workOf(view, showPage, page, state) {
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const keep = (next) => {
    const { short_name: name } = next.content;
    if (hasChanged(next)) page.text.keep(`Pack ${name}`, next);
    else page.text.drop();
  };
  return {
    ...{ view, page, showPage, keep, data: page.answer.data },
    isShown: () => mark.isConnected,
    now: state, // with what is typed, see startFields
    /** The same page with another state. focus: a selector. */
    again(next, focus, more = {}) {
      keep(next);
      showPage(openedPage({ ...page, backAt: undefined, problem: undefined, ...more }, next));
      if (focus) focusOn(view, focus);
    },
  };
}

/** What is typed in the fields of the page is kept with every letter, without showing the page again. */
function startFields(work) {
  const { view, page, keep } = work;
  const card = view.querySelector('[data-card=about]');
  const typedIn = (name) => card.querySelector(`[name="${name}"]`).value;
  const read = () => {
    const isForAny = card.querySelector(`[name="${ANY}"]`).checked;
    card.querySelector('[data-conditions]').hidden = isForAny;
    // In the order that is saved already, so a tick that comes back is no change.
    const chosen = (name) => {
      const all = [...card.querySelectorAll(`[name="${name}"]:checked`)].map(({ value }) => value);
      const before = work.now.base[name];
      return [...before.filter((id) => all.includes(id)), ...all.filter((id) => !before.includes(id))];
    };
    const content = {
      ...work.now.content,
      ...Object.fromEntries(['short_name', 'name', 'standard', 'scope'].map((name) => [name, typedIn(name)])),
      reason: typedIn(SUGGESTION),
      [ANY]: isForAny,
      ...Object.fromEntries(Object.keys(CONDITIONS).map((name) => [name, isForAny ? [] : chosen(name)])),
    };
    work.now = { ...work.now, content };
    keep(work.now);
    show(view.querySelector('[data-pair]'), savePair(page, work.now));
    startPair(work);
  };
  card.addEventListener('input', read);
}

function startEditing(work) {
  const { view, page, data, showPage } = work;
  startFields(work);
  startPair(work);
  const on = (selector, act) => {
    const one = view.querySelector(selector);
    if (one) one.onclick = act;
  };
  const each = (name, act) => {
    for (const one of view.querySelectorAll(`[data-${name}]`))
      one.onclick = () => act(Number(one.getAttribute(`data-${name}`)));
  };
  const edit = async (index, focus) => {
    const rule = await askRule(work.now, data, index);
    if (rule && work.isShown()) work.again({ ...work.now, content: withRule(work.now.content, index, rule) }, focus);
  };
  on('[data-add-rule]', () => edit(undefined, '[data-add-rule]'));
  each('rule', (index) => edit(index, `[data-rule="${index}"]`));
  each('remove-rule', (index) =>
    work.again({ ...work.now, content: withoutRule(work.now.content, index) }, '[data-add-rule]'),
  );
  on('[data-undo]', () => {
    page.text.drop();
    showPage(firstPage(page.answer));
  });
  on('[data-differs]', async () => {
    const { base, content } = work.now;
    const list = differences({ base, mine: content, now: stateOf(data).content }, data.choices);
    if (!(await askAfterConflict(list)) || !work.isShown()) return;
    work.again(continued(work.now, data), '[data-save]', { isConflict: false });
    say('Your changes are on the page. They are not saved yet.');
  });
  // RULE-CFG-49: nobody undoes an import without knowing it.
  on('[data-both]', async () => {
    try {
      const { begun_from: began } = data.draft;
      const first = began === null ? undefined : (await ask(`${apiOf(data.id)}?revision=${began}`)).data.content;
      const list = differences({ mine: work.now.content, now: data.content }, data.choices);
      if (!(await askNewer(list, data)) || !work.isShown()) return;
      work.again(goOn(first, work.now.content, data), '[data-save]');
      say('The draft goes on from the new one. It is not saved yet.');
    } catch ({ message }) {
      say(message);
    }
  });
}

/* ---- Saving, putting into use, discarding ---- */
function startPair(work) {
  const { view, data } = work;
  const on = (selector, act) => {
    const one = view.querySelector(selector);
    if (one) one.onclick = act;
  };
  on('[data-save]', () => saveDraft(work));
  on('[data-use]', () => putIntoUse(work));
  on('[data-discard]', async () => {
    const name = work.now.content.short_name;
    const isNew = data.revision === null;
    const done = await askInDialog(
      {
        ...{ title: 'Discard the draft?', confirm: 'Discard the draft', isDanger: true },
        content: html`<p>The changes are lost. ${
          isNew ? 'The pack was never in use, so it goes too.' : `${name} ${data.revision} stays as it is.`
        }</p>`,
      },
      () => ask(`${apiOf(data.id)}/draft?version=${data.draft.version}`, undefined, 'DELETE'),
    );
    if (!done || !work.isShown()) return;
    if (done.problem) return readAgain(work, done.problem);
    work.page.text.drop();
    say('The draft is discarded.');
    location.hash = done.answer.data.item_is_gone ? PACKS : packAddress(data.id);
  });
}

async function readAgain({ data, showPage, isShown }, problem) {
  try {
    const answer = await ask(apiOf(data.id));
    if (isShown()) showPage(firstPage(answer, problem));
  } catch ({ message }) {
    say(message);
  }
}

async function saveDraft(work) {
  const { view, page, data, showPage, isShown } = work;
  const place = view.querySelector('[data-saving]');
  if (place.getAttribute('aria-busy')) return;
  const notice = place.querySelector('[data-notice]');
  place.setAttribute('aria-busy', 'true');
  show(notice, html``);
  const sent = work.now;
  const { seen, begun_from, content } = sent;
  try {
    const answer = await ask(`${apiOf(data.id)}/draft`, { seen, begun_from, content }, 'PUT');
    say('Draft saved. Nobody uses it yet.');
    if (!isShown()) return;
    if (isSame(work.now.content, content)) {
      page.text.drop();
      showPage(firstPage(answer));
      return focusOn(view, '[data-card=mistakes] h2', '[data-use]:not(:disabled)', '[data-save]');
    }
    // Typed while it was sent: it stays, on top of what is saved now.
    const typed = continued({ base: content, content: work.now.content }, answer.data);
    page.text.keep(`Pack ${typed.content.short_name}`, typed);
    showPage(openedPage({ answer, text: page.text }, typed));
  } catch (error) {
    if (!isShown()) return;
    place.removeAttribute('aria-busy');
    if (error.status === 409) {
      const now = await ask(apiOf(data.id)).catch(() => undefined);
      if (now && isShown()) {
        page.text.keep(`Pack ${content.short_name}`, work.now); // also when nothing was typed since the last save
        return showPage(firstPage(now));
      }
    }
    const more = Object.values(error.fields ?? {}).join(' ');
    show(notice, noticeOf(`${error.message} ${more} Your changes are still on this page.`));
    notice.scrollIntoView({ block: 'nearest' });
  }
}

/** RULE-CFG-45: it counts at once in every project that has the pack. */
async function putIntoUse(work) {
  const { data, isShown, page } = work;
  const name = data.draft.content.short_name;
  const next = revisionAfter(data.revision);
  const send = onceSender();
  const projects = data.projects.join(', ') || 'none now';
  const done = await askInDialog(
    {
      title: `Put ${name} ${next} into use?`,
      confirm: 'Put into use',
      content: html`<p class="above">${
        data.revision === null
          ? 'Every project can choose it then.'
          : `It counts at once in every project that has this pack: ${projects}. Saved drafts keep what they were built with, and active runs say that the configuration changed.`
      }</p>${
        data.draft.ends_confirmation &&
        html`<p class="above"><b>The confirmation ends.</b> The pack is a starter again.</p>`
      }${reasonField}`,
      check: wrongReason,
    },
    ({ reason }) => send(`${apiOf(data.id)}/use`, { version: data.draft.version, reason }),
  );
  if (!done || !isShown()) return;
  if (done.problem) return readAgain(work, done.problem);
  page.text.drop();
  say(`${name} ${done.answer.data.revision} is in use.`);
  location.hash = packAddress(data.id);
}
