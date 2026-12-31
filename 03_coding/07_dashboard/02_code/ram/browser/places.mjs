// What the pages of RAM share: where a project is, the notices above, how old the data is, and what somebody sees when
// there is nothing to show.
import { noticeOf } from '../../../../00_foundation/02_code/packages/browser/form.mjs';
import { html } from '../../../../00_foundation/02_code/packages/browser/html.mjs';
import { timeOf } from '../../../../00_foundation/02_code/packages/browser/time.mjs';

export const overviewAddress = (code) => `#/projects/${code}`;

/** Of the server: what everybody has to know who looks at this data (BR-DSH-04). */
export const noticesAbove = (notices) =>
  notices.map(({ kind, text }) => html`<div data-notices>${noticeOf(text, kind)}</div>`);

/** "today, 09:12", or "on 24 Dec 2026, 18:30". */
export const whenOf = (time) => {
  const text = timeOf(time);
  return /^\d/.test(text) ? `on ${text}` : text;
};

/** Of a project without a publish that RAM could read. With a notice nobody knows whether there is one. */
export const nothingPublished = (notices) =>
  notices.length > 0
    ? html`${noticesAbove(notices)}<div class="state"><h2>There is nothing to show yet</h2>
        <p>RAM shows the published run of this project as soon as it can read it.</p></div>`
    : html`<div class="state"><h2>Nothing published yet</h2>
        <p>RAM shows the active run of a project after somebody publishes it. Open the active run in SIA and select Publish.</p></div>`;

export const projectNotFound = {
  title: 'Project not found',
  crumbs: ['Not found'],
  content: html`<div class="state"><h2>This project does not exist, or you cannot open it</h2>
    <p>Look at the code in the address, or ask a project admin to give you access. A project that is archived in SIA is not in RAM.</p>
    <a class="btn" href="#/">Go to the first page</a></div>`,
};
