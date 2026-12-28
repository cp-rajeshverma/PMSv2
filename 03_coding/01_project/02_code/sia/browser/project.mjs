// The page of one project, and "New project". The server decides everything, the page only shows it (AD-3).
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import { FOLDER_LABELS, FOLDER_NAMES, foldersCard, lookOfPath, startFolders } from './folders.mjs';
import { ADDRESS, noPermission, notAllowed, PAGE } from './states.mjs';

const NEW = 'New project';
const WAIT = 300; // milliseconds after the last key, before SIA is asked for a code and the default folders
/** What can be typed. The rest of the profile goes back to the server as it came. */
const LABELS = {
  title: 'Title',
  description: 'Short description',
  customer: 'Customer',
  compliance_owner: 'Compliance owner',
  ...FOLDER_LABELS,
};
const NAMES = Object.keys(LABELS);
const only = (names, values) => Object.fromEntries(names.map((name) => [name, values[name]]));
const EMPTY = {
  ...{ title: '', description: '', customer: '', compliance_owner: '' },
  ...{ primary_domain: null, other_domain: '', secondary_domain: null, sub_domains: [], other_sub_domains: '' },
  ...{ regions: [], data_types: [], packs: [], packs_removed: [], repository_folder: '', output_folder: '' },
};
const crumbsOf = (title) => ['Configuration', { href: ADDRESS, label: PAGE.title }, title];
/** How a text looks. Two that look the same are no reason to ask somebody: the server takes spaces and the like away. */
const lookOf = (name, text) => {
  if (FOLDER_NAMES.includes(name)) return lookOfPath(text);
  const look = text
    .normalize('NFC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
  return name === 'customer' ? look.toLowerCase() : look; // the server takes the name of the organization
};
/** What is stored in the browser can be of an earlier version of this page, which had no folders. */
const completed = (values) => ({ ...only(FOLDER_NAMES, EMPTY), ...values });
const areTexts = (values) => NAMES.every((name) => typeof values?.[name] === 'string');
/** Which folders the person chose or typed. The others follow customer and title. */
const ownOf = (given) => Object.fromEntries(FOLDER_NAMES.map((name) => [name, given?.[name] === true]));
const stays = (error) => {
  if (!error.fields) error.message += ' What you typed is still on this page.';
  return error;
};

/* ---- New project ---- */
export const newProjectPage = () =>
  loadPage({
    title: NEW,
    crumbs: crumbsOf(NEW),
    load: async () => (await ask('/projects?for_setup=true&limit=1')).can.create,
    page: (create) => (create.ok ? newPage() : notAllowed(create.why)),
    failed: noPermission,
  });

function newPage() {
  const text = textOf('project/new');
  const { at, value } = text.earlier ?? {};
  const stored = completed(value?.values);
  const isBack = areTexts(stored) && typeof value.code === 'string' && typeof value.key === 'string';
  const values = isBack ? stored : only(NAMES, EMPTY);
  const code = field({
    ...{ name: 'code', label: 'Project code', isCode: true, longest: 6, autocomplete: 'off' },
    value: isBack ? value.code : '',
    hint: 'Three to six letters. Suggested from the title. It cannot be changed after the first save.',
  });
  return {
    title: NEW,
    crumbs: crumbsOf(NEW),
    content: html`${isBack && backNotice(at)}<form novalidate>${partsOf(values, code)}${foldersCard(values)}${noticePlace}
      <div class="save" role="group" aria-label="Save"><div class="why" id="why">Only the title and the code are needed to save. Saving starts r0.1.</div>
        <button class="primary" aria-describedby="why">Save</button></div></form>`,
    after(view, showPage) {
      text.open({ isUnsaved: isBack });
      startDiscard(view, text, () => showPage(newPage()));
      startNew(view, showPage, { text, earlier: isBack ? value : undefined });
    },
  };
}

function startNew(view, showPage, { text, earlier }) {
  const element = view.querySelector('form');
  // One for this form, also after a reload: when only the answer was lost, the project is not made twice (S03-5).
  let key = earlier?.key ?? crypto.randomUUID();
  let isOwnCode = earlier?.isOwnCode === true; // typed by the person, so SIA suggests no other one
  let isSending = false;
  // Sent, and nobody knows whether it is saved. A repeat has to be the same (S03-5), so SIA fills in nothing by itself.
  let isSent = earlier?.isSent === true;
  const { code } = element.elements;
  const own = ownOf(earlier?.own);
  const keep = () => {
    const values = valuesOf(element);
    const isTyped = (name) => values[name] !== '' && own[name] !== false; // not what SIA filled in
    if (!NAMES.some(isTyped) && !(isOwnCode && code.value)) text.drop();
    else
      text.keep(`${NEW}: ${values.title || code.value || 'without a title'}`, {
        values,
        code: code.value,
        isOwnCode,
        own,
        isSent,
        key,
      });
  };
  const folders = startFolders(element, { own, isFollowing: true });
  const suggest = startSuggesting(element, {
    needs: ['title'],
    more: () => ({
      ...folders.chosen(),
      ...(isOwnCode && /^[A-Z]{3,6}$/.test(code.value) ? { chosen_code: code.value } : {}),
    }),
    use(found) {
      if (isSending || !element.isConnected) return;
      if (!isOwnCode && code.value === '') {
        code.value = found.code ?? '';
        code.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: 'suggested' })); // takes the error away
      }
      folders.follow(found);
    },
  });
  const isMissing = () => !isSent && ((!isOwnCode && !code.value) || folders.isMissing());
  element.addEventListener('input', ({ target, detail }) => {
    if (detail === 'suggested') return keep();
    if (target === code) {
      onlyLetters(code);
      isOwnCode = code.value !== '';
    }
    if (target.name === 'title' && !isOwnCode) code.value = ''; // the one of the earlier title could be saved otherwise, for good
    folders.typed(target);
    if (['title', 'customer', 'code', 'repository_folder'].includes(target.name)) {
      folders.clear(); // the same
      if (folders.isEmptied(target)) suggest.cancel();
      else suggest();
    }
    keep();
  });
  if (isMissing()) suggest(); // it was reloaded before the suggestion came
  startForm(view, {
    async send() {
      isSending = true;
      isSent = true;
      suggest.cancel();
      keep(); // the page can be closed before the answer is there
      const body = { code: code.value, profile: { ...EMPTY, ...valuesOf(element) } };
      const answer = await ask('/projects', body, 'POST', { 'request-key': key }).catch((error) => {
        isSending = false;
        isSent = error.status === 0 || error.status >= 500;
        keep();
        if (isMissing()) suggest(); // it can have come while the form was sent
        if (error.code === 'request_key_used') {
          key = crypto.randomUUID();
          keep();
          error.message =
            'This project was saved already, before your last changes. Open it from Project setup to change it. Saving here again makes another project.';
        }
        throw stays(error);
      });
      text.drop();
      const { data } = answer;
      say(`${data.profile.title} saved in ${data.revision}.`);
      if (!element.isConnected) return; // the person is on another page already
      history.replaceState(history.state, '', `${ADDRESS}/${data.code}`); // Back leads to the list, and not to a new form
      // The answer is from before the folders were made, and perhaps from before somebody else has changed something.
      showPage(projectPage(data.code));
    },
  });
}

/**
 * Asks for a code and the default folders a moment after the last key. A late answer to an earlier text counts no more.
 * needs: the fields without which there is nothing to suggest. more(): what else the server needs.
 * use(found): what it suggests, empty when there is nothing.
 */
function startSuggesting(element, { needs, more, use }) {
  let timer;
  let latest = 0;
  const suggest = () => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    timer = setTimeout(async () => {
      const values = valuesOf(element);
      const given = more();
      if (!needs.every((name) => values[name].trim()) && !given.repository_folder)
        return use({ repository_folder: '', output_folder: '' });
      const names = ['primary_domain', 'secondary_domain', 'regions', 'data_types', 'packs', 'packs_removed'];
      const { title, description, customer } = values;
      const body = { title, description, customer, ...only(names, EMPTY), ...given };
      // Without a suggestion the person enters it. Nobody is interrupted while typing, so this never asks to sign in.
      const answer = await askOnce('/project-suggestions', body).catch(() => undefined);
      if (answer && mine === latest) use(answer.data);
    }, WAIT);
  };
  /** What is on its way counts no more. */
  suggest.cancel = () => {
    clearTimeout(timer);
    latest += 1;
  };
  return suggest;
}

/** Keeps the place where the person types. */
function onlyLetters(input) {
  const clean = (value) => value.toUpperCase().replace(/[^A-Z]/g, '');
  if (clean(input.value) === input.value) return;
  const place = clean(input.value.slice(0, input.selectionStart)).length;
  input.value = clean(input.value);
  input.setSelectionRange(place, place);
}

/* ---- One project ---- */
const itemOf = (code) => `project/${code}`;

export const projectPage = (code) =>
  loadPage({
    title: code,
    crumbs: crumbsOf(code),
    load: () => ask(`/projects/${code}`),
    page: (answer) => openedPage(answer),
    failed: (error) => (error.status === 404 ? notFound : noPermission(error)),
  });

const notFound = {
  title: 'Project not found',
  crumbs: crumbsOf('Not found'),
  content: html`<div class="state"><h2>This project does not exist, or you cannot open it</h2>
    <p>Look at the code in the address, or ask a project admin to give you access.</p>
    <a class="btn" href="${ADDRESS}">Go to Project setup</a></div>`,
};

/**
 * The project with the text that this person typed before, if there is any.
 * typed: after a conflict, { text: of this page, values, base: what was saved when the person began, version, message,
 * sent: the names of changed fields in a save without an answer, own: the folders that the person chose }.
 */
function openedPage(answer, typed) {
  const { data, can } = answer;
  const text = typed?.text ?? textOf(itemOf(data.code)); // the store can have the text of another tab by now
  const { at, value } = text.earlier ?? {};
  const given = typed ?? value;
  const [values, base] = [completed(given?.values), completed(given?.base)];
  if (!areTexts(values) || !areTexts(base)) return formPage({ answer, text });
  const { version } = given;
  const own = ownOf(given.own);
  const sent = Array.isArray(given.sent) ? given.sent : [];
  // What the person did not touch follows the project. Otherwise it would take back what somebody else saved (AD-9).
  // A field that was sent without an answer is touched, also when it has its first text again.
  // A folder that SIA filled in is no text of the person.
  const isTouched = (name) => sent.includes(name) || (values[name] !== base[name] && own[name] !== false);
  const isDifferent = (name) => isTouched(name) && lookOf(name, values[name]) !== lookOf(name, data.profile[name]);
  const mine = Object.fromEntries(NAMES.map((name) => [name, isDifferent(name) ? values[name] : data.profile[name]]));
  const different = NAMES.filter((name) => mine[name] !== data.profile[name]);
  if (different.length === 0) {
    text.drop();
    if (typed) say('Your text is saved already.');
    return formPage({ answer, text });
  }
  if (can.save.ok && version === data.version)
    return formPage({ answer, text, mine, own, sent, notice: backNotice(at) });
  const message =
    typed?.message ??
    `${data.saved_by} saved this project ${timeOf(data.saved_at)}. Your text from before is not saved.`;
  return conflictPage({ answer, text, mine, own, different, message });
}

/** notice: above the form. mine: what the person typed, if it is not saved. own, sent: see openedPage. isClosed: only to read for now. */
function formPage({ answer, text, mine, own, sent = [], notice, isClosed = false, after = () => {} }) {
  const { data, can } = answer;
  const { title } = data.profile;
  const isFixed = isClosed || !can.save.ok;
  const values = mine ?? data.profile;
  const isSame = FOLDER_NAMES.every((name) => values[name] === data.profile[name]);
  const code = field({
    ...{ name: 'code', label: 'Project code', isCode: true, value: data.code, isFixed: true },
    hint: 'Every document id starts with it. It cannot be changed.',
  });
  return {
    title,
    crumbs: crumbsOf(title),
    intro: html`<span class="row">${badge(data.status)}<span><span class="mono">${data.code}</span> ${data.revision} · saved ${timeOf(data.saved_at)}, ${data.saved_by}</span></span>`,
    content: html`${!can.save.ok && closedNotice(answer)}${notice}<form novalidate>
      <fieldset class="plain"><legend class="sr">Project details</legend>${partsOf(values, code, isFixed)}${foldersCard(values, { lines: isSame ? data.folders : [], isFixed })}</fieldset>
      ${noticePlace}${!isFixed && savePair(data)}</form>
      ${can.save.ok && data.missing.length > 0 && stillNeeded(data.missing)}`,
    after(view, showPage) {
      text.open({ isUnsaved: can.save.ok && mine !== undefined });
      after(view, showPage);
      if (isFixed) return;
      startDiscard(view, text, () => showPage(formPage({ answer, text })));
      startSave(view, showPage, { answer, text, sent, own: ownOf(own) });
    },
  };
}

function startSave(view, showPage, { answer: { data }, text, sent: earlierSent, own }) {
  const element = view.querySelector('form');
  const base = only(NAMES, data.profile);
  const { version } = data;
  let sent = earlierSent;
  // They follow customer and title until the project is saved with folders (RULE-PRJ-09).
  const isFollowing = FOLDER_NAMES.every((name) => base[name] === '');
  if (!isFollowing) for (const name of FOLDER_NAMES) own[name] = true;
  const keep = () => {
    const values = valuesOf(element);
    const isUnchanged = (name) => values[name] === base[name] || own[name] === false;
    if (sent.length === 0 && NAMES.every(isUnchanged)) text.drop();
    else text.keep(nameOf(data), { values, base, version, sent, own });
  };
  let isSending = false;
  const folders = startFolders(element, { code: data.code, own, isFollowing });
  const suggest = startSuggesting(element, {
    needs: ['title', 'customer'], // the code is fixed
    more: () => ({ code: data.code, ...folders.chosen() }),
    use: (found) => !isSending && element.isConnected && folders.follow(found),
  });
  element.addEventListener('input', ({ target, detail }) => {
    if (detail === 'suggested') return; // nobody typed this
    folders.typed(target);
    if (isFollowing && ['title', 'customer', 'repository_folder'].includes(target.name)) {
      folders.clear();
      if (folders.isEmptied(target)) suggest.cancel();
      else suggest();
    }
    keep();
  });
  if (folders.isMissing()) suggest();
  startForm(view, {
    async send(_values, button) {
      const values = valuesOf(element);
      const save = button?.dataset.save ?? 'update';
      isSending = true;
      const address = `/projects/${data.code}`;
      try {
        const answer = await ask(address, { version, save, profile: { ...data.profile, ...values } }, 'PUT');
        text.drop();
        const { revision } = answer.data;
        say(revision === data.revision ? `Saved in ${revision}.` : `Saved as ${revision}.`);
        if (!element.isConnected) return; // the person is on another page already
        showPage(formPage({ answer, text }));
        view.querySelector(`[data-save="${save}"]`)?.focus({ preventScroll: true });
      } catch (error) {
        isSending = false;
        if (folders.isMissing()) suggest(); // it can have come while the form was sent
        // Without a clear answer nobody knows what is saved now.
        if (error.status === 0 || error.status >= 500) {
          sent = NAMES.filter((name) => sent.includes(name) || values[name] !== base[name]);
          for (const name of FOLDER_NAMES) own[name] ||= values[name] !== ''; // the project can have them now
          if (element.isConnected) keep();
        }
        if (error.code !== 'changed') throw stays(error);
        const { message } = error;
        const now = await ask(address).catch((problem) => {
          throw stays(problem);
        });
        if (element.isConnected) showPage(openedPage(now, { text, values, base, version, sent, own, message }));
      }
    },
  });
}

const nameOf = ({ code, profile }) => `${code}, ${profile.title}`;

/** AD-9: nothing is overwritten without a word. The person sees both texts, and chooses. */
function conflictPage({ answer, text, mine, own, different, message }) {
  const { data, can } = answer;
  const [first, ...others] = message.split(/(?<=\.) /);
  const shown = (value) => value || html`<span class="muted">Empty</span>`;
  const notice = html`<section class="card" aria-labelledby="differs">
    <div class="note warn" role="alert"><div><b>${first}</b> ${others.join(' ')}</div></div>
    <h2 id="differs">What differs</h2>
    <div class="scroll" tabindex="0" role="region" aria-labelledby="differs" data-differs><table>
      <thead><tr><th scope="col">Field</th><th scope="col">Saved</th><th scope="col">Your text</th></tr></thead>
      <tbody>${different.map(
        (name) =>
          html`<tr><th scope="row">${LABELS[name]}</th><td>${shown(data.profile[name])}</td><td>${shown(mine[name])}</td></tr>`,
      )}</tbody></table></div>
    <div class="row under"><button type="button" data-use-saved>Use the saved version</button>
      ${can.save.ok && html`<button type="button" class="primary" data-keep-mine>Keep my text</button>`}</div></section>`;
  return formPage({
    ...{ answer, text, mine: undefined, notice, isClosed: true },
    after(view, showPage) {
      text.name = nameOf(data);
      // While nobody can save, the text stays stored and leaving asks nothing.
      text.isUnsaved = can.save.ok || !text.isStored();
      view.querySelector('[data-use-saved]').onclick = () => {
        text.drop();
        showPage(formPage({ answer, text }));
      };
      const keepMine = view.querySelector('[data-keep-mine]');
      if (!keepMine) return;
      keepMine.onclick = () => {
        text.keep(nameOf(data), { values: mine, base: only(NAMES, data.profile), version: data.version, own });
        showPage(formPage({ answer, text, mine, own }));
      };
    },
  });
}

/* ---- Parts of both ---- */
const valuesOf = (element) => Object.fromEntries(NAMES.map((name) => [name, element.elements[name].value]));

const partsOf = (values, code, isFixed = false) => html`<section class="card"><h2>Your idea</h2>
    ${field({
      ...{ name: 'title', label: LABELS.title, value: values.title, longest: 80, autocomplete: 'off', isFixed },
      hint: 'Up to 80 characters. It appears in the project list and in every prompt.',
    })}
    ${field({
      ...{ name: 'description', label: LABELS.description, type: 'lines', value: values.description, longest: 500 },
      ...{
        hint: 'What the application does, in one or two sentences. Without names of people.',
        autocomplete: 'off',
        isFixed,
      },
    })}
    <div class="two">${field({
      ...{
        name: 'customer',
        label: LABELS.customer,
        value: values.customer,
        longest: 80,
        autocomplete: 'off',
        isFixed,
      },
      hint: 'Used in the usage log.',
    })}${code}</div></section>
  <section class="card"><h2>Compliance</h2>${field({
    ...{ name: 'compliance_owner', label: `${LABELS.compliance_owner} (optional)`, value: values.compliance_owner },
    ...{ longest: 80, autocomplete: 'off', isFixed },
    hint: 'Name and position of the person who answers for the laws and standards. They do not need to sign in.',
  })}</section>`;

/** The line always says which revision will be written (GEN-06). */
const savePair = ({ revision, next_revision, locked }) => html`<div class="save" role="group" aria-label="Save">
  <div class="why" id="why">${
    locked
      ? `${revision} is locked because it was approved. Saving starts ${next_revision}.`
      : `Save updates ${revision}. Save as revision keeps ${revision} and starts ${next_revision}.`
  }</div>
  <button class="primary" data-save="update" aria-describedby="why">Save</button>
  <button data-save="revision" aria-describedby="why">Save as revision</button></div>`;

const stillNeeded = (missing) => html`<section class="card"><h2>Still needed for the approval</h2>
  <ul class="list">${missing.map((text) => html`<li>${text[0].toUpperCase()}${text.slice(1)}</li>`)}</ul></section>`;

const closedNotice = ({ data: { archived }, can }) =>
  html`<div class="note info"><div><b>${
    archived ? `Archived ${timeOf(archived.at)}, by ${archived.by}.` : 'This page can only be read.'
  }</b> ${can.save.why}</div></div>`;

const backNotice = (
  at,
) => html`<div class="note info"><div><b>Your text from ${timeOf(at)} is back.</b> It is not saved yet.</div>
  <button type="button" data-discard>Discard</button></div>`;
function startDiscard(view, text, showSaved) {
  const button = view.querySelector('[data-discard]');
  if (!button) return;
  button.onclick = () => {
    text.drop();
    showSaved();
  };
}
