// The two ways to an answer on the page of any prompt: copy and paste, or SIA asks a model (GEN-03, GEN-08). The page of the
// stage hands over its form for a pasted answer, and gets the answer of a model to read it in the same way.
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { keepSetting, setting } from '../../../../00_foundation/02_code/packages/browser/keep.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { templateAddress } from './places.mjs';

const WAY = 'answer_way'; // the setting with the last choice, for all pages with a prompt
const [BY_HAND, BY_MODEL] = ['manual', 'model'];
const EVERY = 3000; // milliseconds between two looks at a call that runs
const NO_SESSION = 401;
/** Answers that were read by themselves already, also when that failed. Another time only the person starts it. */
const taken = new Set();

const isOpen = (call) => call !== null && ['waiting', 'running'].includes(call.status);

/**
 * For the page of one prompt. prompt: vision/B. trial: the version of the draft of a template that is tried, and then prompt is
 * vision/B-trial (RULE-CFG-50). Gives what readPromptWithWays of a stage hands to its cards.
 */
export async function answerWays({ code, run, prompt, trial = null }) {
  const calls = `/projects/${code}/calls`;
  const read = () =>
    ask(`/projects/${code}/runs/${run}/calls?prompt=${encodeURIComponent(prompt)}`).catch(({ message }) => ({
      data: { suggested: null, receiver: null, call: null, other_call: null },
      can: { call: { ok: false, why: message } },
    }));
  let choice = await read();
  let problem; // what the server said to the last action
  let key; // of a call that was sent without an answer. The same again is the same call (S03-5)
  let timer;

  const isByHand = () => setting(WAY) !== BY_MODEL;
  const nameOf = (call) => `${code} ${call.call}`;
  /** It never fails: when it does not arrive, the answer goes by itself after 7 days (RULE-CFG-34). */
  const forget = async (call) => {
    if (choice.data.call?.call === call) choice.data.call = null;
    await ask(`${calls}/${call}`, undefined, 'DELETE').catch(() => {});
  };

  return {
    isByHand,
    forget,
    /** RULE-CFG-23, for both ways. */
    suggested: () =>
      choice.data.suggested && html`<span class="tag" data-suggested>Suggested model: ${choice.data.suggested}</span>`,

    /** The inside of "2. Answer". manual: the form for a pasted answer. */
    card: (manual) => html`<div class="row above"><span class="seg" role="group" aria-label="How to get the answer">${[
      [BY_HAND, 'Copy and paste'],
      [BY_MODEL, 'SIA asks a model'],
    ].map(
      ([way, label]) =>
        html`<button type="button" data-way="${way}" aria-pressed="${String((way === BY_HAND) === isByHand())}">${label}</button>`,
    )}</span></div>
      <div data-by="${BY_HAND}"${!isByHand() && html` hidden`}>${manual}</div>
      <div data-by="${BY_MODEL}"${isByHand() && html` hidden`}></div>`,

    /**
     * Makes it work, once it is shown. page: { isKnown(call): whether the page has read the answer of this call, isUsed(call):
     * whether it still has it as it was, hasTyped():
     * whether the person would lose something when it is read now, take(call): reads it, dropped(): its answer is not wanted }.
     */
    start(view, { isKnown, isUsed, hasTyped, take, dropped }) {
      clearTimeout(timer); // of the page before
      const card = view.querySelector('[data-card=answer]');
      const place = card.querySelector(`[data-by=${BY_MODEL}]`);
      const copy = view.querySelector('[data-copy]');

      const showWay = () => {
        for (const button of card.querySelectorAll('[data-way]'))
          button.setAttribute('aria-pressed', String((button.dataset.way === BY_HAND) === isByHand()));
        for (const part of card.querySelectorAll('[data-by]'))
          part.hidden = (part.dataset.by === BY_HAND) !== isByHand();
        copy.classList.toggle('primary', isByHand()); // only the button of the chosen way is the main one
      };
      const choose = (way) => {
        keepSetting(WAY, way);
        showWay();
        card.querySelector(`[data-way=${way}]`).focus();
        if (way === BY_MODEL) readByItself(); // it can have arrived while the other way was shown
      };
      for (const button of card.querySelectorAll('[data-way]')) button.onclick = () => choose(button.dataset.way);

      /** Reads the answer, and the page shows the checks. */
      const readNow = async (call) => {
        taken.add(nameOf(call));
        try {
          await take(call);
        } catch ({ message }) {
          problem = message;
          if (place.isConnected) showNow();
        }
      };
      /** As soon as it is there, unless the person would lose something, or it was tried before. */
      const readByItself = () => {
        const { call } = choice.data;
        if (call?.status !== 'done' || isByHand() || isKnown(call.call)) return;
        if (!hasTyped() && !taken.has(nameOf(call))) readNow(call);
      };

      /** Asks what is true now, for example after a call has ended. */
      const refresh = async (focus) => {
        choice = await read();
        if (!place.isConnected) return;
        showNow();
        if (focus) place.querySelector(focus)?.focus();
        readByItself();
      };
      const look = async () => {
        if (!place.isConnected) return;
        const { call } = choice.data;
        try {
          const { data } = await askOnce(`${calls}/${call.call}`, undefined, 'GET', { unattended: '1' });
          if (!place.isConnected) return;
          if (!isOpen(data)) return refresh();
          choice.data.call = data;
          // Only the words, so the keyboard keeps its place. A screen reader reads every change.
          if (data.text !== call.text) show(place.querySelector('[data-writing]'), wordsOf(data));
        } catch ({ status }) {
          if (!place.isConnected) return;
          if (status === 404) return refresh(); // stopped in another tab
          // Then the person can sign in again. Without an answer the next look comes in any case.
          if (status === NO_SESSION) return refresh();
        }
        timer = setTimeout(look, EVERY);
      };

      const send = async (button) => {
        if (button.getAttribute('aria-disabled')) return;
        button.setAttribute('aria-disabled', 'true');
        key ??= crypto.randomUUID();
        problem = undefined;
        const body = { prompt, model: choice.data.receiver.model, trial };
        try {
          const { data } = await ask(`/projects/${code}/runs/${run}/calls`, body, 'POST', { 'request-key': key });
          key = undefined;
          choice.data.call = data;
          if (!place.isConnected) return;
          showNow();
          place.querySelector('[data-writing]').focus();
        } catch (error) {
          const isUnclear = error.status === 0 || error.status >= 500;
          if (!isUnclear) key = undefined;
          problem = error.message;
          if (isUnclear || error.status === NO_SESSION) return place.isConnected && showNow('[data-send]');
          await refresh('[data-send], [data-problem]');
        }
      };
      const stop = async (call) => {
        problem = undefined;
        try {
          // The answer can have arrived a moment ago. Then it is paid, and nobody wants to lose it.
          const { data: now } = await ask(`${calls}/${call.call}`);
          if (isOpen(now)) {
            await ask(`${calls}/${call.call}`, undefined, 'DELETE');
            say('Stopped. Nothing was saved.');
          }
        } catch ({ message, status }) {
          if (status !== 404) problem = message; // it has ended meanwhile
        }
        await refresh('[data-send], [data-problem]');
      };
      const discard = async (call) => {
        const wasShown = isKnown(call.call);
        if (wasShown && hasTyped() && !(await isSure())) return;
        await forget(call.call);
        if (!place.isConnected) return;
        say('The answer is discarded.');
        if (wasShown) dropped();
        else refresh('[data-send]');
      };

      const showNow = (focus) => {
        clearTimeout(timer);
        const { call } = choice.data;
        show(place, contentOf(choice, { code, problem, isKnown, isUsed }));
        const on = (selector, work) => {
          const button = place.querySelector(selector);
          if (button) button.onclick = () => work(button);
        };
        on('[data-send]', send);
        on('[data-stop]', () => stop(call));
        on('[data-read]', () => readNow(call));
        on('[data-discard-call]', () => discard(call));
        for (const button of place.querySelectorAll('[data-by-hand]')) button.onclick = () => choose(BY_HAND);
        if (focus) place.querySelector(focus)?.focus();
        if (isOpen(call)) timer = setTimeout(look, EVERY);
      };
      showNow();
      readByItself();
    },
  };
}

/* ---- What stands there ---- */
const MANUAL = html`<button type="button" data-by-hand>Copy and paste</button>`;

function contentOf({ data, can }, { code, problem, isKnown, isUsed }) {
  const { call } = data;
  const said = problem && html`<div role="alert" data-problem tabindex="-1">${noticeOf(problem, 'warn')}</div>`;
  if (isOpen(call)) return html`${said}${writing(call)}`;
  const isDone = call?.status === 'done';
  const failed = call?.status === 'failed' && failure(call);
  const waiting = isDone && !isKnown(call.call) && isThere(call);
  const known = isDone && isKnown(call.call) && lastAnswer(call, isUsed(call.call));
  if (!can.call.ok) return html`${said}${failed}${waiting}${known}${cannot(data, can.call.why, code)}`;
  return html`${said}${failed}${waiting}${receivers(data)}<div class="row"><button type="button" class="${!waiting && 'primary'}" data-send>${
    failed ? 'Try again' : isDone ? 'Send the prompt again' : 'Send the prompt'
  }</button>${known}</div>`;
}

const isSure = () =>
  openDialog({
    title: 'Discard the answer?',
    content: html`<p>What you changed in it, and did not save, is lost too.</p>`,
    confirm: 'Discard',
    isDanger: true,
    async send() {},
  });

const wordsOf = ({ text }) => {
  const [first, ...others] = text.split(/(?<=\.) /);
  return html`<b>${first}</b> ${others.join(' ')} You can leave this page and come back.`;
};
const writing = (call) => {
  return html`<div role="status"><p data-writing tabindex="-1">${wordsOf(call)}</p>
      <div class="under"><div class="skel"></div><div class="skel"></div></div></div>
    <div class="row"><button type="button" data-stop>Stop</button><span class="small muted">What the model has written until then can cost something.</span></div>`;
};

/** What each model did. Those that were not asked say nothing new. */
const failure = ({ text, models }) => {
  const isTooLong = models.some(({ state }) => state === 'too_long');
  return html`<div role="alert" data-failed>${noticeOf(text, 'bad', MANUAL)}</div>
    <dl class="kv above">${models
      .filter(({ state }) => !['waiting', 'skipped'].includes(state))
      .map((one) => html`<dt>${one.model_name}</dt><dd>${one.text}</dd>`)}</dl>${
      isTooLong &&
      html`<p class="small muted above">A platform admin can allow a longer answer under "Models and routing".</p>`
    }`;
};

const isThere = ({ text }) =>
  html`<div class="note info" data-there><div><b>The answer is there.</b> ${text} Reading it replaces what you wrote below and did not save.</div>
    <button type="button" class="primary" data-read>Read the answer</button><button type="button" data-discard-call>Discard</button></div>`;

/** RULE-CFG-32: also when it was not the first model of the rule. */
const lastAnswer = ({ models }, isAsItWas) => {
  const { model_name: name } = models.find(({ state }) => state === 'answered');
  return html`<span class="small muted" data-answered>The last answer came from ${name}. ${isAsItWas ? 'It is checked below.' : 'You changed it, or pasted another one.'}</span>
    <button type="button" class="quiet" data-discard-call>Discard</button>`;
};

/** A trial belongs to its template, and everything else to the page of its prompt. */
const placeOf = ({ run, prompt }, code) =>
  prompt.endsWith('-trial')
    ? templateAddress(prompt.split('/')[0], prompt.endsWith('-own-trial') ? code : undefined)
    : `#/projects/${code}/runs/${run}/${prompt}`;
const cannot = ({ other_call: other }, why, code) => {
  const link = other && html`<a class="btn" href="${placeOf(other, code)}">Go to this call</a>`;
  return html`<div class="note info" data-cannot><div><b>SIA cannot send this prompt now.</b> ${why}</div>${link}${MANUAL}</div>`;
};

/** BR-CFG-17: who gets the prompt, before anybody sends it. */
const receivers = ({ receiver, then, highest_cost: cost }) => {
  const withNote = ({ provider, data_note: note }) => `${provider}.${note && ` ${note}`}`;
  return html`<dl class="kv above"><dt>Model</dt><dd data-receiver>${receiver.model_name}</dd>
    <dt>Who receives the prompt</dt><dd>${withNote(receiver)}</dd>${
      then.length > 0 &&
      html`<dt>If it does not answer</dt><dd>${then.map(
        (one, index) => html`${index > 0 && html`<br>`}${one.model_name}, ${withNote(one)}`,
      )}</dd>`
    }${cost && html`<dt>Costs at most</dt><dd>${cost.text} at list price</dd>`}</dl>`;
};
