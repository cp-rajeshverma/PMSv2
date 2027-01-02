// Activating and deactivating a run, the same on every page that offers it, and what every action on a run has in common.
// The server decides who may do it (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { say } from '../../../../00_foundation/02_code/packages/browser/message.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';
import { askWhatWaits } from '../../../../00_foundation/02_code/packages/browser/waits.mjs';

/** AD-9: the server says who was faster. When is added here, in the time zone of the browser. */
export const textOf = ({ message, changed }) => (changed ? `${message} That was ${timeOf(changed.at)}.` : message);
/** Nobody knows whether it was taken. Sending the same again is safe. */
export const isUnclear = ({ status }) => status === 0 || status >= 500;

/** What happens to the active run when another one takes its place. active: its code, or null. */
export const replacing = (active) =>
  active ? `${active} is active and will be deactivated. Nothing in it is lost.` : '';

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

/**
 * The button for what this person can do with a run now, or nothing: a run is never both. can: of the run.
 * look: class of the theme for each of the two.
 */
export const switchButton = ({ run, can }, look) =>
  ['deactivate', 'activate']
    .filter((name) => can[name].ok)
    .map(
      (name) =>
        html`<button class="${look[name]}" data-switch="${name}" data-run="${run}">${SWITCHES[name].confirm}<span class="sr"> ${run}</span></button>`,
    );

/** Why this person has no such button, as a list of different reasons. */
export const whyNoButton = ({ activate, deactivate }) =>
  activate.ok || deactivate.ok ? [] : [...new Set([activate.why, deactivate.why])];

/**
 * Makes the buttons in this part of the page work. runOf(code of a run): { version } as the page shows it. active: the
 * code of the active run that the page shows, or null. reload(problem): shows the page as it is now, after something was
 * done or refused. problem: what the server said, or undefined.
 */
export function startSwitches(view, { code, active, runOf, reload }) {
  for (const button of view.querySelectorAll('[data-switch]')) {
    const { switch: name, run } = button.dataset;
    button.onclick = () => switchRun(name, { code, run, version: runOf(run).version, active, reload });
  }
}

function switchRun(name, { code, run, version, active, reload }) {
  const { confirm, text, said } = SWITCHES[name];
  return askFirst({
    ...{ title: `${confirm} ${run}?`, confirm, content: html`<p>${text(run, active)}</p>`, said: said(run), reload },
    send: () =>
      ask(`/projects/${code}/runs/${run}/${name}`, { version, ...(name === 'activate' ? { replaces: active } : {}) }),
  });
}

/**
 * An action on a run, after its question. RULE-RUN-09: what was refused closes the question, because the page shows
 * something else than the server has. When nobody knows whether it was taken, the question stays, and the same can be sent
 * again. isDanger: for something that cannot be undone. said: the message after it. reload(problem): see startSwitches.
 */
export async function askFirst({ title, confirm, content, isDanger, said, send, reload }) {
  const refused = new AbortController();
  let problem;
  let isOld = false;
  const isDone = await openDialog({
    ...{ title, confirm, content, isDanger, signal: refused.signal },
    async send() {
      try {
        await send();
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
  if (isDone) say(said);
  if (isDone || isOld) askWhatWaits(); // only the active run counts
  if (isDone || isOld) reload(problem);
}
