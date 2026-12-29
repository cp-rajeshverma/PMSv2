// The part "Folders" of the project page: the two paths, the list for choosing, and the check. The server decides (AD-3).
import { ask } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { openDialog } from '../../../../00_foundation/02_code/packages/browser/dialog.mjs';
import { field, noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html, show } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { badge } from '../../../../00_foundation/02_code/packages/browser/status.mjs';

export const FOLDER_LABELS = { repository_folder: 'Application repository', output_folder: 'SIA output folder' };
export const FOLDER_NAMES = Object.keys(FOLDER_LABELS);
const TITLES = {
  repository_folder: 'Choose the application repository',
  output_folder: 'Choose the SIA output folder',
};
const LONGEST = 400;
const HINTS = {
  repository_folder:
    'Each application has its own repository. If the folder does not exist, SIA creates it with the standard folders.',
  output_folder: 'SIA writes its documents here and nowhere else. It creates the folder if it does not exist.',
};
const NOT_CHECKED = html`<p class="muted small">Not checked yet.</p>`;

/** Two ways to write the same path. The server keeps the one of the disk. */
export const lookOfPath = (text) =>
  text
    .trim()
    .toLowerCase()
    .replaceAll('/', '\\')
    .replace(/(?!^)\\+/g, '\\')
    .replace(/\\$/, '');

/** workspace: its path, or '' while the server cannot reach it. lines: of the last check of the saved folders. isFixed: only to read. */
export const foldersCard = (
  values,
  { workspace, lines = [], isFixed = false },
) => html`<section class="card"><h2>4. Folders</h2>
  <p class="muted small above">Chosen once for the whole team. These are folders on the server, inside the workspace${workspace && html` <span class="mono" data-workspace>${workspace}</span>`}. SIA fills in a default from the customer and the title.</p>
  ${FOLDER_NAMES.map((name) =>
    field({
      ...{ name, label: FOLDER_LABELS[name], value: values[name], hint: HINTS[name], longest: LONGEST },
      ...{ isCode: true, autocomplete: 'off', isFixed },
      beside:
        !isFixed &&
        html`<button type="button" data-choose="${name}" aria-label="Choose folder: ${FOLDER_LABELS[name]}">Choose folder</button>`,
    }),
  )}
  ${!isFixed && html`<button type="button" data-check>Check folders</button>`}
  <div class="under" role="status" data-folders>${
    lines.length > 0
      ? html`${linesOf(lines)}<p class="muted small under">Checked when the project was saved.</p>`
      : NOT_CHECKED
  }</div></section>`;

const linesOf = (lines) =>
  html`<ul class="checks">${lines.map(({ result, text }) => html`<li>${badge(result)}<span>${text}</span></li>`)}</ul>`;

/**
 * Makes the part work. code: of a saved project. own: { name: whether the person chose this folder }, which this changes.
 * isFollowing: the others follow customer and title.
 */
export function startFolders(element, { code, own, isFollowing }) {
  const place = element.querySelector('[data-folders]');
  const input = (name) => element.elements[name];
  const isBusy = () => element.hasAttribute('aria-busy');
  let latest = 0; // the check that counts
  let isEmpty = place.querySelector('.checks') === null;
  let isPaused = false; // the person has emptied the repository field
  /** A result is only about the paths for which it was made. */
  const forget = () => {
    latest += 1;
    place.removeAttribute('aria-busy');
    if (isEmpty) return; // otherwise a screen reader would read it with every key
    show(place, NOT_CHECKED);
    isEmpty = true;
  };
  const tell = (content) => {
    show(place, content);
    isEmpty = false;
  };
  const fill = (name, value) => {
    if (input(name).value === value) return;
    input(name).value = value;
    input(name).dispatchEvent(new CustomEvent('input', { bubbles: true, detail: 'suggested' })); // takes the error away
    forget();
  };
  const following = () => (isFollowing ? FOLDER_NAMES.filter((name) => !own[name]) : []);

  const check = async () => {
    if (isBusy()) return;
    latest += 1;
    const mine = latest;
    tell(html`<p class="muted small">Checking the folders</p>`);
    place.setAttribute('aria-busy', 'true');
    const paths = Object.fromEntries(FOLDER_NAMES.map((name) => [name, input(name).value]));
    let content;
    try {
      const { data } = await ask('/folder-checks', { ...(code ? { code } : {}), ...paths });
      content = html`${linesOf(data.lines)}${
        data.passed &&
        html`<p class="muted small under">The result counts for the approval once the project is saved.</p>`
      }`;
    } catch (error) {
      content = noticeOf(error.message);
    }
    if (mine !== latest) return; // a path was changed meanwhile
    place.removeAttribute('aria-busy');
    tell(content);
  };
  const choose = async (name) => {
    if (isBusy()) return;
    const path = await chooseFolder(TITLES[name], input(name).value || input('repository_folder').value);
    if (!element.isConnected) return;
    if (path !== undefined) {
      input(name).value = path;
      input(name).dispatchEvent(new Event('input', { bubbles: true })); // the same as typing it
    }
    element.querySelector(`[data-choose="${name}"]`).focus();
  };
  element.addEventListener('click', ({ target }) => {
    const button = target.closest('button');
    if (button?.dataset.choose) choose(button.dataset.choose);
    else if (button && 'check' in button.dataset) check();
  });

  return {
    /** With every key. A field that is empty again gets the next default. */
    typed({ name, value }) {
      if (!FOLDER_NAMES.includes(name)) return;
      if (isFollowing) own[name] = value !== '';
      forget();
    },
    /**
     * The default of an earlier text could be saved otherwise, for good. target: what was changed. Who empties the
     * repository is about to type another path, so nothing is filled in until something else changes.
     */
    clear({ name, value }) {
      isPaused = name === 'repository_folder' && value === '';
      for (const name of following()) fill(name, '');
    },
    /** What the server suggests. */
    follow(found) {
      if (!isFollowing || isPaused) return;
      for (const name of following()) fill(name, found[name]);
      if (found.folders_problem) tell(noticeOf(found.folders_problem));
    },
    /** For the default of the output folder. With it the server looks for no other one, so it asks no disk. */
    chosen: () => (own.repository_folder ? { repository_folder: input('repository_folder').value } : {}),
  };
}

/** Gives the path of the folder that was chosen in the list, or undefined. The list opens near the current path. */
async function chooseFolder(title, near) {
  let now; // the folder that is shown
  const isChosen = await openDialog({
    title,
    content: html`<div data-picker></div>`,
    confirm: 'Use this folder',
    check: () => ({}),
    async send() {},
    start(dialog) {
      const box = dialog.querySelector('[data-picker]');
      const use = dialog.querySelector('.primary');
      let latest = 0;
      const open = async (path) => {
        latest += 1;
        const mine = latest;
        use.disabled = true; // the folder of before is not the one that is wanted
        box.setAttribute('aria-busy', 'true');
        if (!now)
          show(
            box,
            html`<div role="status"><span class="sr">Loading</span><div class="skel"></div><div class="skel"></div></div>`,
          );
        let content;
        try {
          const { data } = await ask(`/folders${path ? `?near=${encodeURIComponent(path)}` : ''}`);
          if (mine !== latest) return;
          now = data;
          content = listOf(data);
        } catch (error) {
          if (mine !== latest) return;
          now = undefined;
          content = html`<div role="alert">${noticeOf(`${error.message} You can also close this and enter the full path.`)}</div>
            <button type="button" data-open="${path}">Try again</button>`;
        }
        box.removeAttribute('aria-busy');
        show(box, content);
        use.disabled = !now?.usable;
        box.querySelector('[data-here]')?.focus(); // the button that was pressed is gone
      };
      box.onclick = ({ target }) => {
        const button = target.closest('button');
        if (button) open(button.dataset.open);
      };
      open(near.trim());
    },
  });
  return isChosen ? now.path : undefined;
}

const listOf = ({ path, up, folders, more }) => html`<p class="muted small">Folders on the server</p>
  <p class="mono" tabindex="-1" data-here>${path}</p>
  <ul class="folders" aria-label="Folders">${up && html`<li><button type="button" class="quiet" data-open="${up}">Up one level</button></li>`}${folders.map(
    (one) => html`<li><button type="button" class="quiet" data-open="${one.path}">${one.name}</button></li>`,
  )}</ul>
  ${folders.length === 0 && html`<p class="muted small under">No folders inside this one.</p>`}
  ${more && html`<p class="muted small under">There are more folders than this list can show. Close it and enter the full path.</p>`}
  ${!up && html`<p class="muted small under">This is the workspace. Open a folder in it, or close this and enter the path of a new one.</p>`}`;
