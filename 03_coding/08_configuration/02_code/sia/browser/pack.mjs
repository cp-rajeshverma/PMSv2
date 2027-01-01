// One compliance pack: its rules, who confirmed it, whether it is offered, its certified PDF and its earlier revisions (CFG-03,
// CFG-04, CFG-06). Who may not change it sees no buttons for it. Changing its text is in pack-edit.mjs.
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { field, noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../00_foundation/02_code/packages/browser/load.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { dayOf, timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import {
  alertOf,
  askInDialog,
  earlierCard,
  earlierNotice,
  focusOn,
  noAccess,
  onceSender,
  reasonField,
  table,
  wrongReason,
} from './draft-parts.mjs';
import { artifactsText, sizeText, stagesText, suggestedText, wrongFile } from './pack-values.mjs';
import { packCrumbs, packState } from './packs.mjs';
import { revisionAfter } from './parts.mjs';
import { apiAt, packChangeAddress, packsAddress } from './places.mjs';

const waiting = (code) => ({ title: 'Compliance pack', crumbs: packCrumbs(code, 'Pack') });
/** code: of the project to which the pack belongs, or undefined for one of the platform. */
export const apiOf = (id, code) => `${apiAt(code)}/packs/${id}`;
const LARGEST_ANSWER = 13_400_000; // characters, of a file with 10 MB

/** For both pages of a pack: what they say instead of an error. */
export const failedPack =
  (code) =>
  ({ status, message }) => {
    if (status === 403) return { ...waiting(code), content: noAccess('You cannot read this pack yet', message) };
    if (status !== 404) return undefined;
    const title = 'This pack does not exist';
    const content = noAccess(title, 'The address may be old.', packsAddress(code), 'Open the list');
    return { ...waiting(code), title, content };
  };
export const packPage = (id, code) =>
  loadPage({
    ...waiting(code),
    load: () => ask(apiOf(id, code)),
    page: (answer) => shownPage({ answer, code }),
    failed: failedPack(code),
  });

/** page: { answer, code, problem, isEarlier: whether it shows a revision that is not in use any more }. */
function shownPage(page) {
  const { code } = page;
  const { data, can } = page.answer;
  const { id, draft } = data;
  const content = data.content ?? draft.content; // never in use: only the draft has a text
  const may = can.change.ok;
  return {
    title: content.name || content.short_name,
    crumbs: packCrumbs(code, content.short_name),
    intro: html`<span class="tag mono">${data.revision ?? 'No revision yet'}</span> ${packState({ ...data, has_draft: draft !== null })}${code && html` <span class="tag">Only this project</span>`}`,
    actions:
      may &&
      html`<a class="btn primary" href="${packChangeAddress(id, code)}">${draft ? 'Go on with the change' : 'Change'}</a>`,
    content: html`${alertOf(page.problem)}${page.isEarlier && earlierNotice(data.revision, 'Show the one in use')}${notices(data)}
      <section class="card" data-card="about"><dl class="kv">${[
        ['For whom', content.scope],
        ['Standard', content.standard],
        ['Suggested for', code ? 'Never. It is chosen in Project setup' : suggestedText(content, data.choices)],
        [code ? 'Reason' : 'Reason of a suggestion', content.reason],
        ['Confirmed by', confirmedText(data)],
        code
          ? ['Chosen', data.projects.length > 0 ? 'Yes' : 'Not yet. That is done in Project setup']
          : ['Used by', data.projects.join(', ') || 'No project'],
      ].map(
        ([name, value]) => html`<dt>${name}</dt><dd>${value || html`<span class="muted">Empty</span>`}</dd>`,
      )}</dl>${
        may &&
        data.revision !== null &&
        html`<div class="row under"><button type="button" data-confirm>Record a confirmation</button><button type="button" data-offer>${
          data.offered ? 'No longer offer' : 'Offer again'
        }</button></div>`
      }</section>
      <section class="card" data-card="rules"><h2>Rules <span class="tag num">${content.rules.length}</span></h2>
        <p class="muted above">Each rule is added to the prompts of its stages and documents.</p>${
          content.rules.length === 0
            ? html`<p class="muted">None yet.</p>`
            : table('Rules', ['Id', 'Rule', 'Stages', 'Documents'], content.rules.map(ruleRow))
        }</section>
      ${data.revision !== null && fileCard(data, may, code)}${data.revisions.length > 0 && earlierCard(data)}`,
    after: (view, showPage) => startPack(view, showPage, page),
  };
}

const confirmedText = ({ confirmed }) =>
  confirmed ? `${confirmed.by}, ${dayOf(confirmed.on)}` : 'Nobody yet. It is a starter';
export const ruleCell = ({ title, text }) =>
  html`<td class="words"><b>${title || html`<span class="muted">No title</span>`}</b><br>${text}</td>`;
const ruleRow = (rule) =>
  html`<tr><td class="mono oneline">${rule.id}</td>${ruleCell(rule)}<td>${stagesText(rule)}</td><td>${artifactsText(rule)}</td></tr>`;

const notices = ({ revision, offered, draft, only_project: isOwn, clashes = [] }) =>
  html`${
    clashes.length > 0 &&
    html`<div class="note warn" data-clashes><div><b>The platform has a rule with the same id now.</b> A prompt with both packs has two rules with one id. ${clashes.map(({ place, text }) => `${place}: ${text}`).join(' ')}</div></div>`
  }${
    draft &&
    revision !== null &&
    html`<div class="note warn" data-waiting><div><b>A change is waiting.</b> ${draft.saved.by} saved it ${timeOf(draft.saved.at)}. ${isOwn ? 'The project uses' : 'Projects use'} the text below until it is put into use.</div></div>`
  }${
    revision === null &&
    html`<div class="note info" data-waiting><div><b>This pack was never in use.</b> Nobody can choose it before you put its draft into use.</div></div>`
  }${
    !offered &&
    html`<div class="note info" data-not-offered><div><b>This pack is no longer offered.</b> ${
      isOwn
        ? 'The project keeps it while it has it. Without it, it cannot be chosen again.'
        : 'Projects that have it keep it. No other project can choose it.'
    }</div></div>`
  }`;

/* ---- The certified PDF ---- */
function fileCard({ file, revision }, may, code) {
  const isOfThis = file?.revision === revision;
  return html`<section class="card" data-card="file"><h2>Certified PDF</h2><div role="alert" data-file-notice></div>${
    file
      ? html`<div class="row"><b>${file.name}</b><span class="muted">${sizeText(file.bytes)}, belongs to ${file.revision}${
          !isOfThis && `. The pack is ${revision} now`
        }. Added by ${file.added.by}, ${timeOf(file.added.at)}</span><button type="button" data-load>Save on this computer</button></div>`
      : html`<p class="muted">None yet.</p>`
  }${
    may &&
    (isOfThis
      ? html`<p class="small muted under">${revision} has its file. Another one is possible with the next revision.</p>`
      : html`<div class="field under"><label for="pdf">Add a file for ${revision}</label><input id="pdf" type="file" accept="application/pdf,.pdf" aria-describedby="pdf-hint">
        <span class="hint" id="pdf-hint">A PDF of at most 10 MB. ${readers(code)} can save it.</span></div>`)
  }</section>`;
}

const readers = (code) => `Everybody with a role in ${code ? 'this project' : 'SIA'}`;

/** SIA never opens it: it goes into the downloads, where the protection of the computer looks at it. */
async function saveFile(api, { revision }) {
  const { file, content } = (await ask(`${api}/pdf/${revision}`, undefined, 'GET', {}, LARGEST_ANSWER)).data;
  const address = URL.createObjectURL(new Blob([Uint8Array.fromBase64(content)], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 60_000); // a browser can ask the person first where to save it
}

/* ---- What can be done ---- */
const OFFERING = {
  all: {
    again: 'Every project can choose it again.',
    end: 'Projects that have it keep it, and its rules go on counting there. No other project can choose it.',
  },
  own: {
    again: 'The project can choose it again.',
    end: 'While the project has it, it keeps it, and its rules go on counting. Otherwise it cannot be chosen any more.',
  },
};
function startPack(view, showPage, page) {
  const { code } = page;
  const { data } = page.answer;
  const { version, revision } = data;
  const api = apiOf(data.id, code);
  const name = data.content?.short_name ?? '';
  const mark = view.firstElementChild; // of this page: the next one replaces it
  const isShown = () => mark.isConnected;
  const read = async (problem) => showPage(shownPage({ answer: await ask(api), code, problem }));
  /** done: of askInDialog. button: where the keyboard was. */
  const follow = async (done, message, button) => {
    if (!done || !isShown()) return;
    if (done.problem) return read(done.problem).catch(() => location.reload());
    say(message(done.answer.data));
    showPage(shownPage({ answer: done.answer, code }));
    focusOn(view, button, 'h1');
  };
  const on = (selector, work) => {
    const button = view.querySelector(selector);
    if (button) button.onclick = work;
  };

  on('[data-confirm]', async () => {
    const send = onceSender();
    const done = await askInDialog(
      {
        title: `Confirm ${name} ${revision}`,
        confirm: 'Record confirmation',
        content: html`${field({
          ...{ name: 'by', label: 'Position of the expert', value: '', autocomplete: 'off', longest: 80 },
          hint: 'A position, not a name. For example: Data protection officer.',
        })}${field({
          ...{ name: 'on', label: 'Date', type: 'date', autocomplete: 'off', value: today() },
          hint: 'The day on which the expert confirmed this text.',
        })}<p class="small muted">It starts ${revisionAfter(revision)} with the same text. A changed text ends the confirmation.</p>`,
        check: (values) => ({
          ...(values.by.trim() ? {} : { by: 'Enter the position of the expert.' }),
          ...(values.on ? {} : { on: 'Enter a date.' }),
        }),
      },
      (values) => send(`${api}/confirm`, { version, by: values.by.trim(), on: values.on }),
    );
    await follow(done, (now) => `${name} is confirmed, ${now.revision}.`, '[data-confirm]');
  });

  on('[data-offer]', async () => {
    const offered = !data.offered;
    const done = await askInDialog(
      {
        title: offered ? `Offer ${name} again?` : `No longer offer ${name}?`,
        confirm: offered ? 'Offer again' : 'No longer offer',
        content: html`<p class="above">${OFFERING[code ? 'own' : 'all'][offered ? 'again' : 'end']}</p>${reasonField}`,
        check: wrongReason,
      },
      ({ reason }) => ask(`${api}/offered`, { version, offered, reason }, 'PUT'),
    );
    await follow(done, () => `${name} is ${offered ? 'offered again' : 'no longer offered'}.`, '[data-offer]');
  });

  const notice = view.querySelector('[data-file-notice]');
  on('[data-load]', async () => {
    show(notice, html``);
    try {
      await saveFile(api, data.file);
      say('The file is saved in your downloads.');
    } catch ({ message }) {
      if (isShown()) show(notice, noticeOf(message));
    }
  });
  const input = view.querySelector('#pdf');
  if (input)
    input.onchange = async () => {
      const [file] = input.files;
      show(notice, html``);
      if (!file) return;
      const wrong = wrongFile(file);
      if (wrong) show(notice, noticeOf(wrong));
      else await follow(await addFile(file), () => 'The file was added.', '[data-load]');
      input.value = ''; // so the same file can be chosen again
    };
  /** It cannot be exchanged afterwards, so the page asks before. */
  const addFile = (file) => {
    const send = onceSender();
    return askInDialog(
      {
        title: `Add this file to ${name} ${revision}?`,
        confirm: 'Add the file',
        content: html`<p><b>${file.name}</b>, ${sizeText(file.size)}</p><p class="under">It stays with ${revision} and cannot be exchanged. ${readers(code)} can save it, also the names that are in it.</p>`,
      },
      async () => {
        const content = new Uint8Array(await file.arrayBuffer()).toBase64();
        return send(`${api}/pdf`, { version, name: file.name, content });
      },
    );
  };

  for (const one of view.querySelectorAll('[data-revision]'))
    one.onclick = async () => {
      try {
        const answer = await ask(`${api}?revision=${one.dataset.revision}`);
        const isEarlier = answer.data.revision !== data.revisions[0].revision;
        if (isShown()) showPage(shownPage({ answer, code, isEarlier }));
      } catch ({ message }) {
        say(message);
      }
    };
  on('[data-current]', () => read().catch(({ message }) => say(message)));
}

/** As the date of this computer says, and not that of Greenwich. */
function today() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}
