// The steps on the page of a project: send, withdraw, approve, send back, archive, restore. The server decides who may do
// what (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field, noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { askApproved } from './approved.mjs';
import { askWaiting } from './waiting.mjs';

/** What happened last, above the form: it waits for a decision, or it was sent back. Otherwise nothing. */
export function approvalNotice({ data: { status, last_step: last }, can }) {
  if (status === 'in_review') {
    const [first, more] = can.approve.ok
      ? [`${last.by} sent this project for approval ${timeOf(last.at)}.`, 'Work in it can start once you approve it.']
      : [
          `Waiting for a platform admin since ${timeOf(last.at)}.`,
          `The project cannot be changed until it is approved${can.withdraw.ok ? ' or you withdraw it' : ''}.`,
        ];
    return html`<div class="note info" data-approval><div><b>${first}</b> ${more}</div>${
      can.withdraw.ok && html`<button type="button" data-step="withdraw">Withdraw</button>`
    }${can.send_back.ok && html`<button type="button" data-step="send-back">Send back</button>`}${
      can.approve.ok && html`<button type="button" class="primary" data-step="approve">Approve project</button>`
    }</div><div role="alert" data-step-problem></div>`;
  }
  if (status !== 'draft' || last?.step !== 'sent_back') return undefined;
  const lines = last.comment.split('\n').map((line, index) => html`${index > 0 && html`<br>`}${line}`);
  return html`<div class="note bad" data-approval><div><b>Sent back by ${last.by}, ${timeOf(last.at)}.</b> ${lines}</div></div>`;
}

/** Next to the title. Not while in review, and only for those who may (RULE-PRJ-19). */
export const archiveButton = ({ can }) =>
  can.archive.ok && html`<button type="button" data-step="archive">Archive project</button>`;
/** Above the form of an archived project. Runs started only after an approval, and can still be read (BR-PRJ-11). */
export const archivedNotice = ({ data: { code, archived, last_step: last }, can }) =>
  html`<div class="note info"><div><b>Archived ${timeOf(archived.at)}, by ${archived.by}.</b>
    Its records and files are kept. Nobody can select or change it until it is restored.</div>${
      last?.step === 'approved' && html`<a class="btn" href="#/projects/${code}/runs">See its runs</a>`
    }${
      can.restore.ok && html`<button type="button" data-step="restore">Restore project</button>`
    }</div><div role="alert" data-step-problem></div>`;

/** For a draft: what is still missing, and the button. startSending keeps both right. */
export const sendCard = ({ missing }) => html`<section class="card"><h2>Send for approval</h2>
  ${missing.length > 0 && html`<p>Still needed:</p><ul class="list">${missing.map((text) => html`<li>${text[0].toUpperCase()}${text.slice(1)}</li>`)}</ul>`}
  <p id="send-why" role="status" data-send-why></p>
  <button type="button" data-step="send" aria-describedby="send-why">Send for approval</button></section>`;

/**
 * Gives tell({ isAsSaved, isAsking }): only what is saved can be sent, otherwise another project would be approved than the
 * one shown. isAsking: SIA can still tick something.
 */
export function startSending(view, { data: { missing }, can }) {
  const why = view.querySelector('[data-send-why]');
  const button = view.querySelector('[data-step="send"]');
  return ({ isAsSaved, isAsking }) => {
    if (!button) return;
    button.disabled = !can.send.ok || !isAsSaved || isAsking;
    let text = 'Everything is filled in and saved. A platform admin approves the project.';
    if (!isAsSaved)
      text = `Save first${missing.length > 0 ? '. Then SIA looks again at what is missing.' : ', then send.'}`;
    else if (missing.length > 0) text = 'Fill it in and save. Then the project can be sent.';
    else if (!can.send.ok) text = can.send.why;
    else if (isAsking) text = 'SIA is looking for packs that fit.';
    if (why.textContent !== text) why.textContent = text;
  };
}

const UNSAVED = {
  stored:
    'What you typed and did not save stays in this browser for 7 days. It is in the form again after you restore the project.',
  page: 'What you typed and did not save stays only while this page is open. Your browser could not store it.',
};
const comments = new Map(); // by the code of the project: what was typed and not sent, until SIA is loaded again
const commentField = (code) =>
  field({
    ...{ name: 'comment', label: 'What has to change?', type: 'lines', longest: 1000, autocomplete: 'off' },
    ...{ value: comments.get(code) ?? '', hint: 'The project admin sees this on the project page.' },
  });
/**
 * By the last word of the address. Without a title the step does not ask first. unsaved: whether there is typed text that is
 * not saved, and where it is: "stored" or "page".
 */
const STEPS = {
  send: {
    title: (name) => `Send ${name} for approval?`,
    confirm: 'Send for approval',
    content: () =>
      html`<p>A platform admin checks it. You cannot change it while it is in review, but you can withdraw it.</p>`,
    said: (name) => `${name} sent for approval.`,
  },
  withdraw: { said: (name) => `${name} withdrawn. You can change it again.` },
  approve: {
    title: (name) => `Approve ${name}?`,
    confirm: 'Approve project',
    content: ({ revision }) =>
      html`<p>Work in it can start then. ${revision} is locked, and the next change starts a new revision.</p>`,
    said: (name) => `${name} approved.`,
  },
  'send-back': {
    title: (name) => `Send ${name} back?`,
    confirm: 'Send back',
    content: ({ code }) => commentField(code),
    said: (name) => `${name} sent back.`,
  },
  archive: {
    title: (name) => `Archive ${name}?`,
    confirm: 'Archive project',
    content: (_data, unsaved) =>
      html`<p>Nobody can select or change it any more, in SIA and RAM, and its active run is deactivated. All records and files are kept, and you can restore it later.</p>${
        unsaved && html`<p>${UNSAVED[unsaved]}</p>`
      }`,
    said: (name) => `${name} archived.`,
  },
  restore: {
    said: (name, { data: { status } }) =>
      status === 'approved' ? `${name} restored. It can be selected again.` : `${name} restored as a draft.`,
  },
};

/** For buttons that would replace the form: the answer of the step would have no place then. */
export const isStepRunning = (view) => view.querySelector('form').hasAttribute('aria-busy');

/**
 * Makes the buttons work. done(answer): shows the project after a step. reload(): shows it as it is now, when a step went
 * wrong: something has changed, or nobody knows whether it was taken. unsaved(): see STEPS.
 */
export function startSteps(view, { data }, { done, reload, unsaved }) {
  const { code, version, profile } = data;
  const form = view.querySelector('form');
  const problem = view.querySelector('[data-step-problem]');
  let isBusy = false;

  const take = async (name) => {
    const { title, confirm, content, said } = STEPS[name];
    let answer;
    let isOld = false;
    const send = async (values = {}) => {
      form.setAttribute('aria-busy', 'true'); // nothing else on the page may replace it now, see isStepRunning
      try {
        answer = await ask(`/projects/${code}/${name}`, { version, ...values });
      } catch (error) {
        isOld ||= !error.fields;
        throw error;
      } finally {
        form.removeAttribute('aria-busy');
      }
    };
    if (title) {
      const isDone = await openDialog({
        ...{ title: title(profile.title), confirm, content: content(data, unsaved()) },
        send,
        start: (dialog) =>
          dialog.addEventListener('input', ({ target }) => {
            if (target.name === 'comment') comments.set(code, target.value);
          }),
      });
      if (!isDone) return isOld && reload();
    } else {
      show(problem, html``);
      try {
        await send();
      } catch (error) {
        show(
          problem,
          html`${noticeOf(error.message)}<p class="above"><button type="button" data-now>Show the project as it is now</button></p>`,
        );
        problem.querySelector('[data-now]').onclick = reload;
        return;
      }
    }
    if (name === 'send-back') comments.delete(code);
    say(said(profile.title, answer));
    askWaiting();
    askApproved();
    if (form.isConnected) done(answer); // otherwise the person is on another page already
  };
  for (const button of view.querySelectorAll('[data-step]'))
    button.onclick = async () => {
      if (isBusy || form.hasAttribute('aria-busy')) return; // for example while the form is saved
      isBusy = true;
      await take(button.dataset.step).finally(() => {
        isBusy = false;
      });
    };
}
