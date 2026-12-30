// Deleting a run, the same on the page Runs and on the page of the run (RUN-10). The server decides who may do it and when,
// and gives the reasons (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { runsAddress } from './places.mjs';
import { askFirst } from './switch.mjs';

const MOST = 20; // files that are named, the others are counted

export const deleteButton = ({ run, can }, look, words) =>
  can.delete.ok && html`<button class="${look}" data-delete="${run}">${words}<span class="sr"> ${run}</span></button>`;

/** Why runs have no such button, as a list of different reasons. runs: each with "can". */
export const whyNoDelete = (runs) => [
  ...new Set(runs.filter(({ can }) => !can.delete.ok).map(({ can }) => can.delete.why)),
];

const question = ({ progress: { documents: count } }) =>
  count === 0
    ? html`<p>This run has no documents. Its activity and usage records stay, and its number is not used again. This cannot be
        undone.</p>`
    : html`<p>${count} document${count > 1 && 's'} and all reviews of this run are deleted, also from the output folder and from
        earlier published files. This cannot be undone.</p>
      <p>Its activity and usage records stay, and its number is not used again. A file that somebody changed by hand stays too.
        Backups keep the text for up to 30 days.</p>`;

/* ---- What stays in the output folder: shown once, above the runs ---- */
const left = new Map(); // by the code of the project
/** For the page Runs, or undefined. */
export function takeLeft(code) {
  const notice = left.get(code);
  left.delete(code);
  return notice;
}

function noticeOfLeft({ run, files_kept: files, files_not_checked: isUnsure }) {
  const parts = [
    files.length > 0 &&
      html`<b>Files of ${run} that somebody changed by hand stay in the output folder.</b>
        <ul class="list small">${files.slice(0, MOST).map((file) => html`<li class="mono">${file}</li>`)}${
          files.length > MOST && html`<li>and ${files.length - MOST} more</li>`
        }</ul>`,
    isUnsure &&
      html`<b>SIA could not look at every file of ${run} in the output folder.</b> It tries again by itself and removes them. A
        file that somebody changed by hand stays.`,
  ].filter(Boolean);
  return html`${parts.map((part) => html`<div class="note warn" data-left><div>${part}</div></div>`)}`;
}

/**
 * Makes the buttons in this part of the page work. runOf(code of a run): { run, version, progress } as the page shows it.
 * reload(problem): see startSwitches. Afterwards comes the page Runs, because the run has none any more.
 */
export function startDeleting(view, { code, runOf, reload }) {
  for (const button of view.querySelectorAll('[data-delete]'))
    button.onclick = () => {
      const { run, version, ...shown } = runOf(button.dataset.delete);
      const { hash } = location;
      let answer;
      return askFirst({
        ...{ title: `Delete ${run}?`, confirm: 'Delete run', isDanger: true, content: question(shown) },
        said: `${run} deleted.`,
        async send() {
          answer = (await ask(`/projects/${code}/runs/${run}?version=${version}`, undefined, 'DELETE')).data;
        },
        reload(problem) {
          if (!answer) return reload(problem);
          left.set(code, noticeOfLeft(answer));
          // Somebody who has gone to another page meanwhile stays there.
          if (hash === runsAddress(code)) reload();
          else if (location.hash === hash) location.hash = runsAddress(code);
        },
      });
    };
}
