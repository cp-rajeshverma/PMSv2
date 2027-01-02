// SIA for somebody who is signed in.
import {
  askApproved,
  askWaiting,
  loadApproved,
  newProjectPage,
  projectListPage,
  projectPage,
  revisionPage,
  revisionsPage,
  whenApprovedChange,
} from '../../../../01_project/02_code/sia/browser/pages.mjs';
import {
  comparePage,
  documentPage,
  projectSelector,
  runPage,
  runsHome,
  runsPage,
  startSelector,
} from '../../../../02_run/02_code/sia/browser/pages.mjs';
import {
  accountPage,
  openSignedIn,
  roleOf,
  signOut,
} from '../../../../04_user-access/02_code/packages/browser/pages.mjs';
import { isVision, visionHome } from '../../../../05_vision/02_code/sia/browser/pages.mjs';
import { isUsage, PRICES, usageHome } from '../../../../06_usage/02_code/sia/browser/pages.mjs';
import {
  ALL_CALLS,
  answerWays,
  callsHome,
  isCalls,
  isPacks,
  isTemplates,
  MODELS,
  PACKS,
  TEMPLATES,
} from '../../../../08_configuration/02_code/sia/browser/pages.mjs';
import {
  expectationsHome,
  isExpectations,
  isJourneys,
  journeysHome,
} from '../../../../09_discovery/02_code/sia/browser/pages.mjs';
import {
  askReviews,
  askReviewsOfOther,
  isReview,
  reviewHome,
  reviewWays,
} from '../../../../10_review/02_code/sia/browser/pages.mjs';
import { goHome, openFrame, refreshNavigation } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';
import { laterPage } from '../../packages/browser/load.mjs';
import { leaving } from '../../packages/browser/unsaved.mjs';
import { whenSomethingWaits } from '../../packages/browser/waits.mjs';

/** Pages that come when somebody opens one, so that the first script stays small (S07-5). pageOf(module): one of them. */
const usagePages = (title, pageOf) =>
  laterPage({ title, crumbs: [title] }, () => import('../../../../06_usage/02_code/sia/browser/later.mjs'), pageOf);
/** With the ways to an answer of an AI tool, which 08_configuration has, and the card of a chunk, which 10_review has. */
const withWays = (title, load, pageOf) =>
  laterPage({ title, crumbs: [title] }, load, (all) => {
    all.useAnswerWays(answerWays);
    all.useReviews?.(reviewWays);
    return pageOf(all);
  });
const visionPages = (title, pageOf) =>
  laterPage({ title, crumbs: [title] }, () => import('../../../../05_vision/02_code/sia/browser/later.mjs'), pageOf);
const visionChunkPages = (title, pageOf) =>
  withWays(title, () => import('../../../../05_vision/02_code/sia/browser/chunks/later.mjs'), pageOf);
const discoveryPages = (title, pageOf) =>
  laterPage({ title, crumbs: [title] }, () => import('../../../../09_discovery/02_code/sia/browser/later.mjs'), pageOf);
const packPages = (title, pageOf) =>
  laterPage(
    { title, crumbs: [title] },
    () => import('../../../../09_discovery/02_code/sia/browser/packs/later.mjs'),
    pageOf,
  );
const translatePages = (title, pageOf) =>
  withWays(title, () => import('../../../../09_discovery/02_code/sia/browser/translate/later.mjs'), pageOf);
const journeyPages = (title, pageOf) =>
  withWays(title, () => import('../../../../09_discovery/02_code/sia/browser/journeys/later.mjs'), pageOf);
const mockupPages = (title, pageOf) =>
  withWays(title, () => import('../../../../09_discovery/02_code/sia/browser/mockups/later.mjs'), pageOf);
const reviewPages = (title, pageOf) =>
  laterPage({ title, crumbs: [title] }, () => import('../../../../10_review/02_code/sia/browser/later.mjs'), pageOf);
const modelPages = (title, pageOf) =>
  laterPage(
    { title, crumbs: [title] },
    () => import('../../../../08_configuration/02_code/sia/browser/later.mjs'),
    pageOf,
  );
/** Packs and templates. */
const libraryPages = (title, pageOf) =>
  laterPage(
    { title, crumbs: [title] },
    () => import('../../../../08_configuration/02_code/sia/browser/library/later.mjs'),
    pageOf,
  );

const SIA = { name: 'SIA', longName: 'SDLC In Action' };
const NO_PROJECT = '#/no-project';
const PROJECT_ADMIN = 'project_admin';

const hasRole = ({ platform_admin, initiator, projects }) => platform_admin || initiator || projects.length > 0;
/** Runs, once a project is approved. Before that whoever can prepare one does so, and the others read what is missing. */
const homeOf = ({ can }) => runsHome() ?? (can.setup.ok ? '#/setup' : NO_PROJECT);
const noProjectPage = (data) => ({
  title: hasRole(data) ? 'No approved project' : 'Welcome to SIA',
  crumbs: ['Welcome'],
  content: hasRole(data)
    ? html`<div class="state"><h2>No project is approved yet</h2>
        <p>Work can start once a platform admin approves a project. Runs is your first page then.</p></div>`
    : html`<div class="state"><h2>You are not in a project yet.</h2>
        <p>Ask a project admin or a platform admin.</p></div>`,
});
await openSignedIn(SIA, {
  comeBack({ data, can }) {
    if (can.setup.ok) askWaiting();
    if (hasRole(data)) askApproved();
    askReviews();
  },
  open,
});

async function open(account) {
  const { data, can } = account;
  startSelector(data.user);
  whenSomethingWaits(askReviews);
  if (hasRole(data)) await loadApproved();
  const links = [{ href: '#/account', label: 'Your account' }];
  const setup = { href: '#/setup', label: 'Project setup' };
  const prices = { href: PRICES, label: 'Model prices' };
  const models = { href: MODELS, label: 'Models and routing' };
  const packs = { href: PACKS, label: 'Compliance packs', isHere: isPacks };
  const templates = { href: TEMPLATES, label: 'Templates', isHere: isTemplates };
  const isProjectAdmin = data.projects.some(({ roles }) => roles.some(({ role }) => role === PROJECT_ADMIN));
  /** Which models a project allows is for everybody in it (BR-CFG-17). A platform admin sees all projects. */
  const calls = () => {
    const href = callsHome() ?? (data.platform_admin ? ALL_CALLS : undefined);
    return href ? [{ href, label: 'Calls by SIA', isHere: isCalls }] : [];
  };
  const configuration = () => [
    ...(can.setup.ok ? [setup] : []),
    ...calls(),
    ...(can.cost.ok ? [prices] : []),
    ...(data.platform_admin || isProjectAdmin ? [templates] : []), // they hold the prompts
    ...(data.platform_admin || data.projects.length > 0 ? [packs] : []),
    ...(data.platform_admin ? [models] : []),
  ];
  const home = () => homeOf(account);
  const isDone = () => location.hash === NO_PROJECT && home() !== NO_PROJECT;
  // Kept in the address from the time before the first role, or before the first approved project.
  if (isDone()) history.replaceState(history.state, '', home());
  whenApprovedChange(() => {
    if (isDone()) goHome();
    else refreshNavigation();
  });
  // RULE-USE-19: people of a customer have no entry that names tokens or cost.
  const usage = () => (can.cost.ok ? [{ href: usageHome(), label: 'Usage', isHere: isUsage }] : []);
  const reviews = () => ({ href: reviewHome(), label: 'Section review', isHere: isReview });
  const work = () =>
    runsHome() ? [{ label: 'Work', items: [{ href: runsHome(), label: 'Runs' }, reviews(), ...usage()] }] : [];
  const stages = () =>
    visionHome()
      ? [
          {
            label: 'Stages',
            items: [
              { href: visionHome(), label: 'Vision canvas', isHere: isVision },
              { href: expectationsHome(), label: 'Expectations', isHere: isExpectations },
              { href: journeysHome(), label: 'Journeys and screens', isHere: isJourneys },
            ],
          },
        ]
      : [];
  openFrame({
    ...SIA,
    user: { name: data.name, role: roleOf(data) },
    nav() {
      askReviewsOfOther();
      return [
        ...work(),
        ...stages(),
        ...(configuration().length > 0 ? [{ label: 'Configuration', items: configuration() }] : []),
        { label: 'You', items: links },
      ];
    },
    selector: projectSelector,
    account: { links, signOut },
    ...{ home, leaving },
    routes: [
      [/^\/projects\/([A-Z]{3,6})\/runs$/, runsPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})$/, runPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/read\/([A-Z]{3,6}(?:-[A-Z0-9]+)+)$/, documentPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/compare\/(RUN-\d{3,})\/(RUN-\d{3,})$/, comparePage],
      [
        /^\/projects\/([A-Z]{3,6})\/review$/,
        (...found) => reviewPages('Section review', (all) => all.activeReviewPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/review$/,
        (...found) => reviewPages('Section review', (all) => all.sectionReviewPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/review\/([A-Z]{3,6}(?:-[A-Z0-9]+)+)\/([A-Z0-9][A-Z0-9-]{0,19})$/,
        (...found) => reviewPages('Review', (all) => all.chunkReviewPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/vision$/,
        (...found) => visionPages('Vision canvas', (all) => all.activeVisionPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision$/,
        (...found) => visionPages('Vision canvas', (all) => all.overviewPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/questions(?:\/(Q\d\d|volumes|later))?$/,
        (...found) => visionPages('Questions', (all) => all.questionsPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/missing$/,
        (...found) => visionChunkPages('Ask me what is missing', (all) => all.missingPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/([A-E])$/,
        (...found) => visionChunkPages(`Chunk ${found[2]}`, (all) => all.chunkPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/context$/,
        (...found) => visionChunkPages('For the next stage', (all) => all.contextPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/expectations$/,
        (code) => discoveryPages('Expectations', (all) => all.activeExpectationsPage(code, data.name)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/expectations$/,
        (...found) => discoveryPages('Expectations', (all) => all.expectationsPage(...found, { name: data.name })),
      ],
      // "next" is how a call names the prompt, so the link to a call that still runs leads here too.
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/expectations\/(?:translate|next)$/,
        (...found) => translatePages('Translate expectations', (all) => all.translatePage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/expectations\/packs$/,
        (...found) => packPages('Requirement packs', (all) => all.packsPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/journeys$/,
        (code) => journeyPages('Journeys and screens', (all) => all.activeJourneysPage(code)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/journeys$/,
        (...found) => journeyPages('Journeys and screens', (all) => all.journeysPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/journeys\/(PLAN|UJ-\d\d)$/,
        (...found) => journeyPages(found[2] === 'PLAN' ? 'Plan' : found[2], (all) => all.journeyPage(...found)),
      ],
      // "mockups" is how a call names the prompt, so the link to a call that still runs leads here too.
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/(?:journeys|mockups)\/(SCR-\d{2,3})$/,
        (...found) => mockupPages(found[2], (all) => all.mockupPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/journeys\/(UJ-\d\d)\/walk$/,
        (...found) => mockupPages('Walk through', (all) => all.walkPage(...found)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/usage(?:\/(.*))?$/,
        (...found) => usagePages('Usage', (all) => all.usagePage(...found)),
      ],
      [/^\/usage$/, () => usagePages('Usage of all projects', ({ allUsagePage }) => allUsagePage(can.cost))],
      [/^\/prices$/, () => usagePages('Model prices', ({ pricesPage }) => pricesPage())],
      [/^\/projects\/([A-Z]{3,6})\/calls$/, (code) => modelPages('Calls by SIA', (all) => all.callsPage(code))],
      [/^\/calls$/, () => modelPages('Calls of all projects', (all) => all.allCallsPage())],
      [/^\/models$/, () => modelPages('Models and routing', (all) => all.modelsPage())],
      [/^\/projects\/([A-Z]{3,6})\/packs$/, (code) => libraryPages('Compliance packs', (all) => all.packsPage(code))],
      [
        /^\/projects\/([A-Z]{3,6})\/packs\/([a-z0-9-]{1,40})$/,
        (code, id) => libraryPages('Compliance pack', (all) => all.packPage(id, code)),
      ],
      [
        /^\/projects\/([A-Z]{3,6})\/packs\/([a-z0-9-]{1,40})\/edit$/,
        (code, id) => libraryPages('Change a pack', (all) => all.packEditPage(id, code)),
      ],
      [/^\/projects\/([A-Z]{3,6})\/templates$/, (code) => libraryPages('Templates', (all) => all.templatesPage(code))],
      [
        /^\/projects\/([A-Z]{3,6})\/templates\/([a-z0-9-]{1,40})$/,
        (code, id) => libraryPages('Template', (all) => all.templatePage(id, code)),
      ],
      [/^\/packs$/, () => libraryPages('Compliance packs', (all) => all.packsPage())],
      [/^\/packs\/([a-z0-9-]{1,40})$/, (id) => libraryPages('Compliance pack', (all) => all.packPage(id))],
      [/^\/packs\/([a-z0-9-]{1,40})\/edit$/, (id) => libraryPages('Change a pack', (all) => all.packEditPage(id))],
      [/^\/templates$/, () => libraryPages('Templates', (all) => all.templatesPage())],
      [/^\/templates\/([a-z0-9-]{1,40})$/, (id) => libraryPages('Template', (all) => all.templatePage(id))],
      [/^\/setup(?:\/status=(\w*))?$/, projectListPage],
      [/^\/setup\/new$/, newProjectPage],
      [/^\/setup\/([A-Z]{3,6})$/, projectPage],
      [/^\/setup\/([A-Z]{3,6})\/revisions$/, revisionsPage],
      [/^\/setup\/([A-Z]{3,6})\/(r0\.[1-9]\d*)$/, revisionPage],
      [/^\/account$/, accountPage],
      [/^\/no-project$/, () => (home() === NO_PROJECT ? noProjectPage(data) : undefined)],
    ],
  });
  if (can.setup.ok) askWaiting();
}
