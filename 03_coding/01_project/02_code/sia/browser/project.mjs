// The page of one project, and "New project". The server decides everything, the page only shows it (AD-3).
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticePlace, startForm } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { textOf } from '../../../../00_foundation/02_code/packages/browser/unsaved.mjs';
import {
  approvalNotice,
  archiveButton,
  archivedNotice,
  isStepRunning,
  sendCard,
  startSending,
  startSteps,
} from './approval.mjs';
import { askApproved } from './approved.mjs';
import {
  CHOICE_LABELS,
  complianceCard,
  domainCard,
  NO_CHOICES,
  nameOfChoice,
  packsInForce,
  startChoices,
  withDomains,
} from './choices.mjs';
import { FOLDER_LABELS, FOLDER_NAMES, foldersCard, lookOfPath, startFolders } from './folders.mjs';
import { ADDRESS, noPermission, notAllowed, PAGE } from './states.mjs';

const NEW = 'New project';
const FIRST_REVISION = 'r0.1';
const WAIT = 300; // milliseconds after the last key, before SIA is asked for suggestions
/** The whole profile. */
const LABELS = {
  title: 'Title',
  description: 'Short description',
  customer: 'Customer',
  ...CHOICE_LABELS,
  compliance_owner: 'Compliance owner',
  ...FOLDER_LABELS,
};
const NAMES = Object.keys(LABELS);
const only = (names, values) => Object.fromEntries(names.map((name) => [name, values[name]]));
const EMPTY = {
  ...{ title: '', description: '', customer: '', ...NO_CHOICES },
  ...{ compliance_owner: '', repository_folder: '', output_folder: '' },
};
const crumbsOf = (title) => ['Configuration', { href: ADDRESS, label: PAGE.title }, title];
/** Lists of ids are always in the same order. */
const areSame = (one, other) => String(one ?? '') === String(other ?? '');
/** How a text looks. Two that look the same are no reason to ask somebody: the server takes spaces and the like away. */
const lookOf = (name, text) => {
  if (typeof text !== 'string') return String(text ?? '');
  if (FOLDER_NAMES.includes(name)) return lookOfPath(text);
  const look = text
    .normalize('NFC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .trim();
  return name === 'customer' ? look.toLowerCase() : look; // the server takes the name of the organization
};
/** What is stored in the browser can be of an earlier version of this page, which had no folders and no choices. */
const completed = (values) => ({ ...only(FOLDER_NAMES, EMPTY), ...NO_CHOICES, ...values });
const isValue = (name, value) => {
  if (Array.isArray(EMPTY[name])) return Array.isArray(value) && value.every((one) => typeof one === 'string');
  return typeof value === 'string' || (EMPTY[name] === null && value === null);
};
const areValues = (values) => NAMES.every((name) => isValue(name, values?.[name]));
const FOLLOWING = [...FOLDER_NAMES, 'packs'];
/** Which folders the person chose or typed, and what they decided about packs. The others follow what SIA suggests. */
const ownOf = (given) => ({
  ...Object.fromEntries(FOLLOWING.map((name) => [name, given?.[name] === true])),
  decided: Array.isArray(given?.decided) ? given.decided : [],
});
const stays = (error) => {
  if (!error.fields) error.message += ' What you typed is still on this page.';
  return error;
};

/* ---- New project ---- */
export const newProjectPage = () =>
  loadPage({
    title: NEW,
    crumbs: crumbsOf(NEW),
    load: async () => {
      const { create } = (await ask('/projects?for_setup=true&limit=1')).can;
      return { create, options: create.ok && (await optionsNow()) };
    },
    page: ({ create, options }) => (create.ok ? newPage(options) : notAllowed(create.why)),
    failed: noPermission,
  });

export const optionsNow = async () => (await ask('/project-options')).data;
/** The library can have been updated while the page was open. Without a pack that is new nobody waits for the lists. */
const optionsFor = async ({ data }, options) => {
  const isKnown = data.profile.packs.every((id) => options.packs.some((pack) => pack.id === id));
  return isKnown ? options : optionsNow().catch(() => options);
};

function newPage(options) {
  const text = textOf('project/new');
  const { at, value } = text.earlier ?? {};
  const stored = completed(value?.values);
  const isBack = areValues(stored) && typeof value.code === 'string' && typeof value.key === 'string';
  const values = isBack ? stored : only(NAMES, EMPTY);
  const code = field({
    ...{ name: 'code', label: 'Project code', isCode: true, longest: 6, autocomplete: 'off' },
    value: isBack ? value.code : '',
    hint: 'Three to six letters. Suggested from the title. It cannot be changed after the first save.',
  });
  return {
    title: NEW,
    crumbs: crumbsOf(NEW),
    content: html`${isBack && backNotice(at)}<form novalidate>${partsOf(values, code, { options })}${noticePlace}
      <div class="save" role="group" aria-label="Save"><div class="why" id="why">Only the title and the code are needed to save. Saving starts r0.1.</div>
        <button class="primary" aria-describedby="why">Save</button></div></form>`,
    after(view, showPage) {
      text.open({ isUnsaved: isBack });
      startDiscard(view, text, () => showPage(newPage(options)));
      startNew(view, showPage, { text, values, options, earlier: isBack ? value : undefined });
    },
  };
}

function startNew(view, showPage, { text, values: first, options, earlier }) {
  const element = view.querySelector('form');
  // One for this form, also after a reload: when only the answer was lost, the project is not made twice (S03-5).
  let key = earlier?.key ?? crypto.randomUUID();
  let isOwnCode = earlier?.isOwnCode === true; // typed by the person, so SIA suggests no other one
  let isSending = false;
  // Sent, and nobody knows whether it is saved. A repeat has to be the same (S03-5), so SIA fills in nothing by itself.
  let isSent = earlier?.isSent === true;
  const { code } = element.elements;
  const own = ownOf(earlier?.own);
  const choices = startChoices(element, { options, values: first, own });
  const keep = () => {
    const values = valuesOf(element, choices);
    const isTyped = (name) => !areSame(values[name], EMPTY[name]) && own[name] !== false; // not what SIA filled in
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
  const suggest = startSuggesting({
    values: () => valuesOf(element, choices),
    more: () => ({
      ...folders.chosen(),
      ...(isOwnCode && /^[A-Z]{3,6}$/.test(code.value) ? { chosen_code: code.value } : {}),
    }),
    use(found) {
      if (isSending || !element.isConnected) return;
      if (!found) return choices.failed(() => suggest(0, ask));
      choices.use(found, valuesOf(element, choices), { keepsTicks: isSent });
      if (isSent) return;
      if (!isOwnCode && code.value === '' && found.code) {
        code.value = found.code;
        if (document.activeElement === code) code.select(); // what the person types now replaces it, and is not added
        code.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: 'suggested' })); // takes the error away
      }
      folders.follow(found);
    },
  });
  element.addEventListener('input', ({ target, detail }) => {
    if (detail === 'suggested') return keep();
    if (target === code) {
      onlyLetters(code);
      isOwnCode = code.value !== '';
    }
    if (target.name === 'title' && !isOwnCode) code.value = ''; // the one of the earlier title could be saved otherwise, for good
    const isOther = choices.typed(target);
    folders.typed(target);
    const isAboutFolders = ['title', 'customer', 'code', 'repository_folder'].includes(target.name);
    if (isAboutFolders) folders.clear(target); // the same
    if (isAboutFolders || isOther) {
      isSent = false; // it is another form now, so SIA may fill in something again
      suggest();
    }
    keep();
  });
  suggest(0); // the packs for any project are there from the beginning
  startForm(view, {
    async send() {
      isSending = true;
      isSent = true;
      suggest.cancel();
      keep(); // the page can be closed before the answer is there
      const body = { code: code.value, profile: valuesOf(element, choices) };
      const answer = await ask('/projects', body, 'POST', { 'request-key': key }).catch((error) => {
        isSending = false;
        isSent = error.status === 0 || error.status >= 500;
        keep();
        suggest(); // it can have come while the form was sent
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

const ASKED = [
  ...['title', 'description', 'customer', 'primary_domain', 'secondary_domain', 'regions', 'data_types', 'packs'],
  'packs_removed',
];
/**
 * Asks for what fits, a moment after the last key. A late answer to an earlier text counts no more.
 * values(): the form. more(): what else the server needs. use(found): what it suggests, or undefined without an answer.
 * Without a suggestion the person enters it. Nobody is interrupted while typing, so this never asks to sign in, except
 * when the person presses "Try again".
 */
function startSuggesting({ values, more, use }) {
  let timer;
  let latest = 0;
  const suggest = (wait = WAIT, asking = askOnce) => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    timer = setTimeout(async () => {
      const body = { ...only(ASKED, values()), ...more() };
      const answer = await asking('/project-suggestions', body).catch(() => undefined);
      if (mine === latest) use(answer?.data);
    }, wait);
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

/** typed: see openedPage. */
export const projectPage = (code, typed) =>
  loadPage({
    title: code,
    crumbs: crumbsOf(code),
    load: async () => {
      const [answer, options] = await Promise.all([ask(`/projects/${code}`), optionsNow()]);
      return { answer, options };
    },
    page: ({ answer, options }) => openedPage(answer, options, typed),
    failed: (error) => (error.status === 404 ? notFound : noPermission(error)),
  });

export const notFound = {
  title: 'Project not found',
  crumbs: crumbsOf('Not found'),
  content: html`<div class="state"><h2>This project does not exist, or you cannot open it</h2>
    <p>Look at the code in the address, or ask a project admin to give you access.</p>
    <a class="btn" href="${ADDRESS}">Go to Project setup</a></div>`,
};

/**
 * Which fields of a typed text say something else than the project. typed: as openedPage takes it. profile: what is saved.
 * What the person did not touch follows the project. Otherwise it would take back what somebody else saved (AD-9).
 * A field that was sent without an answer is touched, also when it has its first text again. A folder that SIA filled in is
 * no text of the person.
 */
function differentIn({ values, base, sent = [], own }, profile) {
  const isTouched = (name) => sent.includes(name) || (!areSame(values[name], base[name]) && own[name] !== false);
  return NAMES.filter((name) => isTouched(name) && lookOf(name, values[name]) !== lookOf(name, profile[name]));
}

/**
 * The project with the text that this person typed before, if there is any.
 * typed: after a conflict or a step, { text: of this page, values, base: what was saved when the person began, version, message,
 * sent: the names of changed fields in a save without an answer, isSent: whether nothing changed since then,
 * own: what the person chose where SIA suggests, see ownOf }.
 */
export function openedPage(answer, options, typed) {
  const { data, can } = answer;
  const text = typed?.text ?? textOf(itemOf(data.code)); // the store can have the text of another tab by now
  const { at, value } = text.earlier ?? {};
  const given = typed ?? value;
  const [values, base] = [completed(given?.values), completed(given?.base)];
  if (!areValues(values) || !areValues(base)) return formPage({ answer, options, text });
  const { version } = given;
  const own = ownOf(given.own);
  const sent = Array.isArray(given.sent) ? given.sent : [];
  const typedNow = { values, base, sent, own };
  const changed = differentIn(typedNow, data.profile);
  const kept = Object.fromEntries(
    NAMES.map((name) => [name, changed.includes(name) ? values[name] : data.profile[name]]),
  );
  const mine = changed.includes('sub_domains') ? withDomains(kept, values, options) : kept;
  const different = NAMES.filter((name) => !areSame(mine[name], data.profile[name]));
  if (different.length === 0) {
    text.drop();
    if (typed) say('Your text is saved already.');
    return formPage({ answer, options, text });
  }
  if (can.save.ok && version === data.version)
    return formPage({ answer, options, text, mine, own, sent, isSent: given.isSent === true, notice: backNotice(at) });
  // While nobody can save, the text stays what it was. So a later page still knows what somebody else saved over.
  const waiting = can.save.ok
    ? { values: mine, base: only(NAMES, data.profile), version: data.version, own }
    : { ...typedNow, version, isSent: given.isSent === true };
  const message = typed?.message ?? whyNotSaved(answer, base);
  return conflictPage({ answer, options, text, mine, own, different, message, waiting });
}

/** base: what was saved when the person began to type. */
function whyNotSaved({ data, can }, base) {
  if (!NAMES.every((name) => areSame(base[name], data.profile[name])))
    return `${data.saved_by} saved this project ${timeOf(data.saved_at)}. Your text from before is not saved.`;
  if (can.save.ok) return 'This project was changed in the meantime. Your text from before is not saved.';
  const isClosed = data.archived !== null || data.status === 'in_review'; // otherwise only this person may not save
  return `Your text is not saved.${isClosed ? ' You can save it once the project can be changed again.' : ''}`;
}

/** notice: above the form. mine: what the person typed, if it is not saved. own, sent, isSent: see openedPage. isClosed: only to read for now, and waiting is then what the person typed. */
function formPage({
  answer,
  options,
  text,
  mine,
  own,
  sent = [],
  isSent,
  notice,
  isClosed,
  waiting,
  after = () => {},
}) {
  const { data, can } = answer;
  const { title } = data.profile;
  const isFixed = isClosed || !can.save.ok;
  const values = mine ?? data.profile;
  const isSame = FOLDER_NAMES.every((name) => values[name] === data.profile[name]);
  const code = fixedCode(data);
  const actions = [
    data.revision !== FIRST_REVISION && html`<a class="btn" href="${ADDRESS}/${data.code}/revisions">Revisions</a>`,
    archiveButton(answer),
  ].filter(Boolean);
  return {
    title,
    crumbs: crumbsOf(title),
    actions: actions.length > 0 && html`${actions}`,
    intro: html`<span class="row">${badge(data.status)}<span><span class="mono">${data.code}</span> ${data.revision}${approvedIn(data)} · saved ${timeOf(data.saved_at)}, ${data.saved_by}</span></span>`,
    content: html`${approvalNotice(answer)}${!can.save.ok && data.status !== 'in_review' && closedNotice(answer)}${notice}<form novalidate>
      <fieldset class="plain"><legend class="sr">Project details</legend>${partsOf(values, code, { options, saved: data.profile, lines: isSame ? data.folders : [], isFixed })}</fieldset>
      ${noticePlace}${!isFixed && savePair(data)}</form>
      ${inForce(data, options)}
      ${!isFixed && data.status === 'draft' && sendCard(data)}`,
    after(view, showPage) {
      text.open({ isUnsaved: can.save.ok && mine !== undefined });
      after(view, showPage);
      let unsaved = () => waiting; // what the person typed and did not save, as openedPage takes it
      const different = () => {
        const typed = unsaved();
        return typed && differentIn(typed, data.profile).length > 0 ? typed : undefined;
      };
      startSteps(view, answer, {
        done(next) {
          const mine = different();
          // A step changes nothing in the form, so the text belongs to the new version too. Not when somebody else has saved
          // over it: then the person still has to choose.
          const isSame = mine && NAMES.every((name) => areSame(mine.base[name], next.data.profile[name]));
          const typed = mine && { ...mine, version: isSame ? next.data.version : mine.version };
          if (typed) text.keep(nameOf(data), typed);
          else text.drop();
          showPage(openedPage(next, options, typed && { text, ...typed }));
        },
        reload() {
          const typed = unsaved();
          showPage(projectPage(data.code, typed && { text, ...typed }));
        },
        unsaved() {
          const typed = different();
          if (!typed) return undefined;
          text.keep(nameOf(data), typed); // another tab can have stored its own text
          return text.isStored() ? 'stored' : 'page';
        },
      });
      if (isFixed) return startReading(view, { data, options });
      startDiscard(view, text, () => showPage(formPage({ answer, options, text })));
      unsaved = startSave(view, showPage, { answer, options, text, values, sent, isSent, own: ownOf(own) });
    },
  };
}

const fixedCode = ({ code }) =>
  field({
    ...{ name: 'code', label: 'Project code', isCode: true, value: code, isFixed: true },
    hint: 'Every document id starts with it. It cannot be changed.',
  });
/** Also while it is archived. After the approval no other step follows. */
const approvedIn = ({ last_step: last }) => last?.step === 'approved' && ` · approved in ${last.revision}`;
/** The whole form of one revision, only to read. data: of the answer. */
export const readOnlyForm = (data, options) =>
  html`<form novalidate><fieldset class="plain"><legend class="sr">Project details</legend>${partsOf(
    data.profile,
    fixedCode(data),
    { options, saved: data.profile, lines: data.folders, isFixed: true },
  )}</fieldset></form>`;

/** Nothing can be changed. The suggestions say why a pack fits, and what is not covered. */
function startReading(view, { data, options }) {
  const element = view.querySelector('form');
  const { profile, code } = data;
  const choices = startChoices(element, { options, values: profile, saved: profile, own: ownOf(), isFixed: true });
  const suggest = startSuggesting({
    values: () => profile,
    more: () => ({ code, ...only(profile.repository_folder ? ['repository_folder'] : [], profile) }),
    use(found) {
      if (!element.isConnected) return;
      if (found) choices.use(found, profile);
      else choices.failed(() => suggest(0, ask));
    },
  });
  suggest(0);
}

/** Gives a function: what is typed and not saved, as openedPage takes it, or undefined. */
function startSave(view, showPage, { answer: before, options, text, values: first, own, ...earlier }) {
  const element = view.querySelector('form');
  const { data } = before;
  const base = only(NAMES, data.profile);
  const { version } = data;
  const tellSending = startSending(view, before);
  let { sent, isSent = false } = earlier; // as for a new project, a repeat has to be the same
  // They follow customer and title until the project is saved with folders (RULE-PRJ-09).
  const isFollowing = FOLDER_NAMES.every((name) => base[name] === '');
  if (!isFollowing) for (const name of FOLDER_NAMES) own[name] = true;
  const choices = startChoices(element, { options, values: first, saved: data.profile, own });
  /** Also what only SIA has filled in or ticked is not saved yet. */
  const isAsSaved = (values) => NAMES.every((name) => areSame(values[name], base[name]));
  let isAsking = false; // for suggestions, which can tick a pack
  const tell = (values = valuesOf(element, choices)) => tellSending({ isAsSaved: isAsSaved(values), isAsking });
  const unsaved = () => {
    const values = valuesOf(element, choices);
    const isUnchanged = (name) => areSame(values[name], base[name]) || own[name] === false;
    if (sent.length === 0 && NAMES.every(isUnchanged)) return undefined;
    return { values, base, version, sent, isSent, own };
  };
  const keep = () => {
    tell();
    const typed = unsaved();
    if (typed) text.keep(nameOf(data), typed);
    else text.drop();
  };
  let isSending = false;
  const folders = startFolders(element, { code: data.code, own, isFollowing });
  const suggest = startSuggesting({
    values: () => valuesOf(element, choices),
    more: () => ({ code: data.code, ...folders.chosen() }),
    use(found) {
      if (isSending || !element.isConnected) return;
      isAsking = false;
      if (found) {
        choices.use(found, valuesOf(element, choices), { keepsTicks: isSent });
        if (!isSent) folders.follow(found);
      } else choices.failed(() => look(0, ask));
      tell();
    },
  });
  const look = (...how) => {
    isAsking = true;
    tell();
    suggest(...how);
  };
  element.addEventListener('input', ({ target, detail }) => {
    if (detail === 'suggested') return; // nobody typed this
    const isOther = choices.typed(target);
    folders.typed(target);
    const isAboutFolders = isFollowing && ['title', 'customer', 'repository_folder'].includes(target.name);
    if (isAboutFolders) folders.clear(target);
    if (isAboutFolders || isOther) {
      isSent = false;
      look();
    }
    keep();
  });
  look(0);
  startForm(view, {
    async send(_values, button) {
      const values = valuesOf(element, choices);
      const save = button?.dataset.save ?? 'update';
      isSending = true;
      const address = `/projects/${data.code}`;
      try {
        const answer = await ask(address, { version, save, profile: values }, 'PUT');
        text.drop();
        const lists = await optionsFor(answer, options);
        const { revision } = answer.data;
        say(revision === data.revision ? `Saved in ${revision}.` : `Saved as ${revision}.`);
        askApproved(); // it can have another title
        if (!element.isConnected) return; // the person is on another page already
        showPage(formPage({ answer, options: lists, text }));
        view.querySelector(`[data-save="${save}"]`)?.focus({ preventScroll: true });
      } catch (error) {
        isSending = false;
        look(); // it can have come while the form was sent
        // Without a clear answer nobody knows what is saved now.
        if (error.status === 0 || error.status >= 500) {
          isSent = true;
          sent = NAMES.filter((name) => sent.includes(name) || !areSame(values[name], base[name]));
          for (const name of FOLLOWING) own[name] ||= !areSame(values[name], base[name]); // the project can have them now
          if (element.isConnected) keep();
        }
        if (error.code !== 'changed') throw stays(error);
        const { message } = error;
        const now = await ask(address).catch((problem) => {
          throw stays(problem);
        });
        const lists = await optionsFor(now, options);
        if (element.isConnected) showPage(openedPage(now, lists, { text, values, base, version, sent, own, message }));
      }
    },
  });
  return unsaved;
}

const nameOf = ({ code, profile }) => `${code}, ${profile.title}`;

/** AD-9: nothing is overwritten without a word. The person sees both texts, and chooses. */
function conflictPage({ answer, options, text, mine, own, different, message, waiting }) {
  const { data, can } = answer;
  const [first, ...others] = message.split(/(?<=\.) /);
  const shown = (name, value) => nameOfChoice(name, value, options) || html`<span class="muted">Empty</span>`;
  const notice = html`<section class="card" aria-labelledby="differs">
    <div class="note warn" role="alert"><div><b>${first}</b> ${others.join(' ')}</div></div>
    <h2 id="differs">What differs</h2>
    <div class="scroll" tabindex="0" role="region" aria-labelledby="differs" data-differs><table>
      <thead><tr><th scope="col">Field</th><th scope="col">Saved</th><th scope="col">Your text</th></tr></thead>
      <tbody>${different.map(
        (name) =>
          html`<tr><th scope="row">${LABELS[name]}</th><td>${shown(name, data.profile[name])}</td><td>${shown(name, mine[name])}</td></tr>`,
      )}</tbody></table></div>
    <div class="row under"><button type="button" data-use-saved>Use the saved version</button>
      ${can.save.ok && html`<button type="button" class="primary" data-keep-mine>Keep my text</button>`}</div></section>`;
  return formPage({
    ...{ answer, options, text, notice, isClosed: true, waiting },
    after(view, showPage) {
      text.name = nameOf(data);
      // While nobody can save, the text stays stored and leaving asks nothing.
      Object.assign(text, { isUnsaved: true, mayWait: !can.save.ok });
      view.querySelector('[data-use-saved]').onclick = () => {
        if (isStepRunning(view)) return;
        text.drop();
        showPage(formPage({ answer, options, text }));
      };
      const keepMine = view.querySelector('[data-keep-mine]');
      if (!keepMine) return;
      keepMine.onclick = () => {
        if (isStepRunning(view)) return;
        text.keep(nameOf(data), waiting);
        showPage(formPage({ answer, options, text, mine, own }));
      };
    },
  });
}

/* ---- Parts of both ---- */
const TYPED = NAMES.filter((name) => !(name in CHOICE_LABELS));
const valuesOf = (element, choices) => {
  const typed = Object.fromEntries(TYPED.map((name) => [name, element.elements[name].value]));
  return { ...typed, ...choices.values() };
};

/** saved: what the project has. lines: of the last check of its folders. */
const partsOf = (
  values,
  code,
  { options, saved = EMPTY, lines, isFixed = false },
) => html`<section class="card"><h2>1. Your idea</h2>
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
  ${domainCard(values, saved, { options, isFixed })}
  ${complianceCard(values, saved, {
    ...{ options, isFixed },
    owner: field({
      ...{ name: 'compliance_owner', label: `${LABELS.compliance_owner} (optional)`, value: values.compliance_owner },
      ...{ longest: 80, autocomplete: 'off', isFixed },
      hint: 'Name and position of the person who answers for the laws and standards. They do not need to sign in.',
    }),
  })}
  ${foldersCard(values, { workspace: options.workspace, lines, isFixed })}`;

/** PRJ-09. What is saved, with the packs as they are now (RULE-CFG-15). */
const inForce = ({ revision, saved_at, saved_by, profile }, options) => html`<section class="card">
  <h2>Configuration in force</h2><dl class="kv" data-in-force><dt>Project profile</dt><dd>${revision}, saved ${timeOf(saved_at)}, ${saved_by}</dd>
    <dt>Compliance packs</dt><dd>${packsInForce(profile.packs, options) || 'None chosen'}</dd>
    <dt>Compliance owner</dt><dd>${profile.compliance_owner || 'Not named'}</dd></dl></section>`;

/** The line always says which revision will be written (GEN-06). */
const savePair = ({ revision, next_revision, locked }) => html`<div class="save" role="group" aria-label="Save">
  <div class="why" id="why">${
    locked
      ? `${revision} is locked because it was approved. Saving starts ${next_revision}.`
      : `Save updates ${revision}. Save as revision keeps ${revision} and starts ${next_revision}.`
  }</div>
  <button class="primary" data-save="update" aria-describedby="why">Save</button>
  <button data-save="revision" aria-describedby="why">Save as revision</button></div>`;

const closedNotice = (answer) =>
  answer.data.archived
    ? archivedNotice(answer)
    : html`<div class="note info"><div><b>This page can only be read.</b> ${answer.can.save.why}</div></div>`;

const backNotice = (
  at,
) => html`<div class="note info"><div><b>Your text${at && ` from ${timeOf(at)}`} is back.</b> It is not saved yet.</div>
  <button type="button" data-discard>Discard</button></div>`;
function startDiscard(view, text, showSaved) {
  const button = view.querySelector('[data-discard]');
  if (!button) return;
  button.onclick = () => {
    text.drop();
    showSaved();
  };
}
