// Walking through a journey (DIS-07, DIS-08): its steps, each beside the mockup of its screen. It is for showing the idea to others, and changes
// nothing.
import { html, show } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../../00_foundation/02_code/packages/browser/status.mjs';
import { notFound } from '../../../../../02_run/02_code/sia/browser/pages.mjs';
import { backTo, stateOf } from '../journeys/parts.mjs';
import { noticesOfJourneys, readJourneys } from '../journeys/read.mjs';
import { crumbsOf, JOURNEYS, journeyAddress, journeysAddress } from '../places.mjs';
import { mockupPart, startMockup } from './frame.mjs';
import { stepsOf } from './values.mjs';

const TITLE = 'Walk through';
const SAVED = { is: 'saved' };

export function walkPage(code, run, journey) {
  const place = { code, run };
  const crumbs = crumbsOf(
    code,
    { href: journeysAddress(code, run), label: JOURNEYS },
    { href: journeyAddress(code, run, journey), label: journey },
    TITLE,
  );
  return loadPage({
    title: `${TITLE} ${journey}`,
    crumbs,
    load: () => readJourneys(code, run),
    page: (answer) => openedPage(place, journey, crumbs, answer),
    failed: notFound(code, 'run'),
  });
}

function openedPage(place, journey, crumbs, answer) {
  const { code, run } = place;
  const one = answer.data.journeys.find(({ id }) => id === journey);
  const steps = stepsOf(answer.data, journey) ?? [];
  const notices = html`<div role="status">${noticesOfJourneys(code, run, answer)}</div>`;
  if (steps.length === 0)
    return {
      ...{ title: one ? `${TITLE}: ${one.name}` : `${journey} is not in the plan`, crumbs },
      content: html`${notices}${
        one
          ? stateOf(
              'This journey has no steps yet',
              'They come with its text.',
              html`<a class="btn primary" href="${journeyAddress(code, run, journey)}">Open ${journey}</a>`,
            )
          : stateOf('This journey is not in the plan', 'It may have left the plan.', backTo(place, 'primary'))
      }`,
    };
  return {
    title: `${TITLE}: ${one.name}`,
    crumbs,
    intro: html`${badge(one.status)} ${one.who} · ${run}`,
    content: html`${notices}<div class="two"><section class="card" data-card="steps"></section><section class="card" data-card="screen"></section></div>`,
    after(view) {
      const [left, right] = ['steps', 'screen'].map((name) => view.querySelector(`[data-card=${name}]`));
      let at = 0;
      let shown; // the id of the screen that is there, so the same one stays as it is, with what somebody tried in it
      const go = (to, hasMoved = true) => {
        at = to;
        const step = steps[at];
        show(left, stepsCard(place, steps, at));
        for (const button of left.querySelectorAll('[data-go]')) button.onclick = () => go(Number(button.dataset.go));
        const id = step.screen?.id ?? null;
        // In the background there is no screen that could stay.
        if (id === null || id !== shown) {
          shown = id;
          show(right, screenCard(place, step, answer.can.draft.ok));
          if (step.shows === 'mockup') startMockup(right, { ...place, screen: id }, step.screen.name, SAVED);
        }
        if (hasMoved) left.querySelector('#step').focus();
      };
      go(0, false);
    },
  };
}

function stepsCard({ code, run }, steps, at) {
  const { person, application, requirements } = steps[at];
  return html`<h2>Steps</h2><p class="muted num" id="at">Step ${at + 1} of ${steps.length}</p>
    <h3 id="step" tabindex="-1" aria-describedby="at">${person || 'The application'}</h3><p>${application}</p>${
      requirements.length > 0 && html`<p class="small muted under">Serves ${requirements.join(', ')}</p>`
    }<div class="row under"><button type="button" data-go="${at - 1}"${at === 0 && html` disabled`}>Back</button>${
      at < steps.length - 1
        ? html`<button type="button" class="primary" data-go="${at + 1}">Next step</button>`
        : html`<a class="btn primary" href="${journeysAddress(code, run)}">Done</a>`
    }</div><ol class="steps under" aria-label="All steps">${steps.map(
      (step, index) => html`<li${index === at && html` aria-current="step"`}>${step.person || step.application}</li>`,
    )}</ol>`;
}

/** mayDraft: for the link to a mockup that is missing. */
function screenCard({ code, run }, { shows, screen, application }, mayDraft) {
  if (shows === 'background')
    return html`<h2>In the background</h2><p data-background>Nobody sees a page in this step. ${application}</p>`;
  const { id, name, summary, mockup } = screen;
  const title = html`<h2><span class="mono">${id}</span> ${name}</h2>`;
  if (shows === 'mockup')
    return html`${title}${
      mockup.reason && html`<p class="above" data-reason>${badge(mockup.status)} ${mockup.reason}</p>`
    }${mockupPart({ code, run, screen: id }, name, SAVED)}`;
  return html`${title}<p class="muted above" data-no-mockup>No mockup yet.</p>${summary && html`<p class="above">${summary.purpose}</p>`}${
    mayDraft && summary && html`<a class="btn" href="${journeyAddress(code, run, id)}">Draft the mockup</a>`
  }`;
}
