// Journeys and screens of a run (DIS-07): how far plan, journeys and screens are, what is not covered, and the next step.
import { html } from '../../../../../00_foundation/02_code/packages/browser/html.mjs';
import { loadPage } from '../../../../../00_foundation/02_code/packages/browser/load.mjs';
import { badge } from '../../../../../00_foundation/02_code/packages/browser/status.mjs';
import { askApproved } from '../../../../../01_project/02_code/sia/browser/pages.mjs';
import {
  documentAddress,
  notFound,
  openQuestionsPart,
  readOpenQuestions,
  startOpenQuestions,
} from '../../../../../02_run/02_code/sia/browser/pages.mjs';
import {
  crumbsOf,
  expectationsAddress,
  journeyAddress,
  packsAddress,
  JOURNEYS as TITLE,
  walkAddress,
} from '../places.mjs';
import { countInForce, noticesOfJourneys, readJourneys } from './read.mjs';
import { isMockup, nextStep, PLAN } from './values.mjs';

const QUESTIONS_TITLE = '5. ';
const NO_QUESTIONS = { questions: [], can: { update: { ok: false } }, more: false };

export const journeysPage = (code, run) =>
  loadPage({
    title: TITLE,
    crumbs: crumbsOf(code, TITLE),
    async load() {
      askApproved(); // somebody else can have archived the project
      const answer = await readJourneys(code, run);
      const { revision } = answer.data.documents.journeys;
      const [inForce, list] = await Promise.all([
        countInForce(code, run),
        // Before the plan is saved there is no document, and so no question.
        revision ? readOpenQuestions(code, run, documentsOf(answer)) : NO_QUESTIONS,
      ]);
      return { answer, inForce, list };
    },
    page: (loaded) => openedPage({ code, run }, loaded),
    failed: notFound(code, 'run'),
  });

/** Both documents of the stage: a question can be about a mockup too. */
const documentsOf = ({ data: { documents } }) => [documents.journeys.code, documents.mockups.code];

function openedPage(place, { answer, inForce, list }) {
  const { code, run } = place;
  const { data } = answer;
  const { code: document, revision } = data.documents.journeys;
  const isEmpty = revision === null && inForce === 0;
  return {
    title: TITLE,
    crumbs: crumbsOf(code, TITLE),
    intro: html`<span class="mono">${document}</span>${revision && ` ${revision}`} · ${run}`,
    content: html`<div role="status">${noticesOfJourneys(code, run, answer)}</div>${
      isEmpty
        ? nothingToPlan(place)
        : html`${planCard(place, answer, inForce)}${
            revision !== null &&
            html`${journeysCard(place, answer)}${screensCard(place, answer)}${withoutCard(place, data)}${openQuestionsPart(QUESTIONS_TITLE, list)}`
          }`
    }`,
    after(view, showPage) {
      if (list.questions.length > 0)
        startOpenQuestions(view, {
          ...{ code, run, document: documentsOf(answer), title: QUESTIONS_TITLE, list },
          reload: () => showPage(journeysPage(code, run)),
        });
    },
  };
}

/** For the overview and the page of the plan. */
export const nothingToPlan = ({ code, run }) =>
  html`<div class="state" data-instead><h2>Nothing to plan yet</h2><p>Journeys are made from confirmed requirements. Confirm the expectations first.</p>
    <a class="btn primary" href="${expectationsAddress(code, run)}">Open expectations</a></div>`;

/* ---- The next step ---- */
/** One button on the whole page. It stands in the card of what has to be drafted next. */
function nextButton({ code, run }, { data, can }, card) {
  const next = nextStep(data);
  const cardOf = (chunk) => (chunk === PLAN ? 'plan' : isMockup(chunk) ? 'screens' : 'journeys');
  if (!next || cardOf(next.chunk) !== card) return undefined;
  if (!can.draft.ok) return html`<p class="small muted under" data-why>${can.draft.why}</p>`;
  const name = { plan: 'the plan', journeys: next.chunk, screens: `the mockup of ${next.chunk}` }[card];
  return html`<div class="row under"><a class="btn primary" data-next href="${journeyAddress(code, run, next.chunk)}">Draft ${name}${next.isAgain && ' again'}</a></div>`;
}

/* ---- Cards ---- */
const count = (number, one) => `${number} ${one}${number === 1 ? '' : 's'}`;
const reasonOf = ({ reason }) => reason && html`<p class="small" data-reason>${reason}</p>`;
/** columns: names. Each row is a template. */
const tableOf = (label, columns, rows) =>
  rows.length > 0
    ? html`<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table>
        <thead><tr>${columns.map((column) => html`<th scope="col">${column}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`
    : html`<p class="muted">None.</p>`;

function planCard(place, answer, inForce) {
  const { plan, journeys, screens, documents } = answer.data;
  const { code, run } = place;
  const { code: document, revision } = documents.journeys;
  const size =
    revision === null ? 'Nothing yet' : `${count(journeys.length, 'journey')}, ${count(screens.length, 'screen')}`;
  return html`<section class="card" data-card="plan"><h2>1. The plan${
    revision !== null &&
    html` <a class="small" href="${documentAddress(code, run, document)}">Read<span class="sr"> the plan with all journeys</span></a>`
  }</h2><p class="above">Which journeys and screens there are, made from ${count(inForce, 'confirmed business requirement')}.</p>
    <div class="chunks"><a class="chunk" href="${journeyAddress(code, run, PLAN)}"><b>Plan</b><span class="small muted">${size}</span>${badge(plan.status)}</a></div>${
      plan.reason && html`<p class="small under" data-reason>${plan.reason}</p>`
    }${nextButton(place, answer, 'plan')}</section>`;
}

const journeysCard = (place, answer) => {
  const address = (chunk) => journeyAddress(place.code, place.run, chunk);
  return html`<section class="card" data-card="journeys"><h2>2. Journeys</h2>${tableOf(
    'Journeys',
    ['Id', 'Journey', 'Who', 'Requirements', 'Steps', 'Screens', 'Status'],
    answer.data.journeys.map(
      (one) => html`<tr data-journey="${one.id}"><td class="mono"><a href="${address(one.id)}">${one.id}</a></td>
        <td class="words">${one.name}${reasonOf(one)}</td><td>${one.who}</td><td>${idsOf(one.requirements)}</td>
        <td class="num">${
          one.steps.length > 0
            ? html`${one.steps.length}<br><a data-walk href="${walkAddress(place.code, place.run, one.id)}">Walk through<span class="sr"> ${one.id}</span></a>`
            : html`<span class="muted">None yet</span>`
        }</td>
        <td>${idsOf(one.screens)}</td><td class="oneline">${badge(one.status)}</td></tr>`,
    ),
  )}<p class="small muted under">Each journey is one chunk. It is drafted and checked alone.</p>${nextButton(place, answer, 'journeys')}</section>`;
};
const idsOf = (ids) => ids.map((id) => html`<div class="mono">${id}</div>`);

const screensCard = (place, answer) => {
  const { code, run } = place;
  const { screens, documents } = answer.data;
  const { code: document, revision } = documents.mockups;
  return html`<section class="card" data-card="screens"><h2>3. Screens and mockups${
    revision !== null &&
    html` <a class="small" href="${documentAddress(code, run, document)}">Read<span class="sr"> the texts of all mockups</span></a>`
  }</h2>${tableOf(
    'Screens',
    ['Id', 'Screen', 'Described in', 'Mockup'],
    screens.map(
      (
        one,
      ) => html`<tr data-screen="${one.id}"><td class="mono"><a href="${journeyAddress(code, run, one.id)}">${one.id}</a></td><td class="words">${one.name}</td>
      <td class="mono"><a href="${journeyAddress(code, run, one.described_in)}">${one.described_in}</a></td>
      <td>${badge(one.mockup.status)}${reasonOf(one.mockup)}</td></tr>`,
    ),
  )}${nextButton(place, answer, 'screens')}${screens.length > 0 && html`<h3 class="above">What is on each screen</h3>${screens.map(summaryOf)}`}</section>`;
};

/** RULE-DIS-31, RULE-DIS-32: described once, and what other journeys need in addition. */
const summaryOf = ({ id, name, described_in: home, summary, additions }) =>
  summary === null && additions.length === 0
    ? html`<p class="small muted under above" data-no-summary="${id}"><span class="mono">${id}</span> ${name}: ${home} describes it, and has no text yet.</p>`
    : html`<details class="diff" data-summary="${id}"><summary><span class="mono">${id}</span> ${name}</summary>${
        summary === null
          ? html`<p class="small muted above">${home} describes it, and has no text yet.</p>`
          : partsOf(summary, id)
      }${additions.map(
        (one) => html`<h3>In addition, for ${one.journey}</h3>${partsOf(one, `${id} for ${one.journey}`)}`,
      )}</details>`;
const partsOf = ({ purpose, fields, actions, states }, id) =>
  html`${purpose && html`<p class="above">${purpose}</p>`}${
    fields.length > 0 &&
    html`<h3 class="above">Fields</h3>${tableOf(
      `Fields of ${id}`,
      ['Field', 'Control', 'Needed', 'Comes from'],
      fields.map(
        (one) =>
          html`<tr><td>${one.field}</td><td>${one.control}</td><td>${one.needed}</td><td>${one.comes_from}</td></tr>`,
      ),
    )}`
  }${
    actions.length > 0 &&
    html`<h3 class="above">Actions</h3>${tableOf(
      `Actions of ${id}`,
      ['Action', 'Who', 'Leads to'],
      actions.map(
        (one) =>
          html`<tr><td>${one.action}</td><td>${one.who}</td><td>${one.screen ?? 'Stays on this screen'}</td></tr>`,
      ),
    )}`
  }${states && html`<p class="under above"><b>States:</b> ${states}</p>`}`;

const withoutCard = ({ code, run }, { without_journey: without, not_planned: lost }) =>
  html`<section class="card" data-card="without"><h2>4. Requirements without a journey</h2>${tableOf(
    'Requirements without a journey',
    ['Id', 'Requirement', 'Why'],
    without.map(
      ({ requirement, text, why }) =>
        html`<tr><td class="mono">${requirement}</td><td class="words" data-words>${text}</td><td>${why}</td></tr>`,
    ),
  )}${
    lost.length > 0 &&
    html`<p class="under" data-not-planned><b>Not in the plan yet:</b> ${lost.join(', ')}. ${lost.length === 1 ? 'It was' : 'They were'} confirmed after the plan was saved.</p>`
  }<a class="btn" href="${packsAddress(code, run)}">Requirement packs</a></section>`;
