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
import {
  activeVisionPage,
  chunkPage,
  contextPage,
  isVision,
  missingPage,
  overviewPage,
  questionsPage,
  visionHome,
} from '../../../../05_vision/02_code/sia/browser/pages.mjs';
import {
  allUsagePage,
  isUsage,
  PRICES,
  pricesPage,
  usageHome,
  usagePage,
} from '../../../../06_usage/02_code/sia/browser/pages.mjs';
import { goHome, openFrame, refreshNavigation } from '../../packages/browser/frame.mjs';
import { html } from '../../packages/browser/html.mjs';
import { leaving } from '../../packages/browser/unsaved.mjs';

const SIA = { name: 'SIA', longName: 'SDLC In Action' };
const NO_PROJECT = '#/no-project';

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
  },
  open,
});

async function open(account) {
  const { data, can } = account;
  startSelector(data.user);
  if (hasRole(data)) await loadApproved();
  const links = [{ href: '#/account', label: 'Your account' }];
  const setup = { href: '#/setup', label: 'Project setup' };
  const prices = { href: PRICES, label: 'Model prices' };
  const configuration = [...(can.setup.ok ? [setup] : []), ...(can.cost.ok ? [prices] : [])];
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
  const work = () => (runsHome() ? [{ label: 'Work', items: [{ href: runsHome(), label: 'Runs' }, ...usage()] }] : []);
  const stages = () =>
    visionHome()
      ? [{ label: 'Stages', items: [{ href: visionHome(), label: 'Vision canvas', isHere: isVision }] }]
      : [];
  openFrame({
    ...SIA,
    user: { name: data.name, role: roleOf(data) },
    nav: () => [
      ...work(),
      ...stages(),
      ...(configuration.length > 0 ? [{ label: 'Configuration', items: configuration }] : []),
      { label: 'You', items: links },
    ],
    selector: projectSelector,
    account: { links, signOut },
    ...{ home, leaving },
    routes: [
      [/^\/projects\/([A-Z]{3,6})\/runs$/, runsPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})$/, runPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/read\/([A-Z]{3,6}(?:-[A-Z0-9]+)+)$/, documentPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/compare\/(RUN-\d{3,})\/(RUN-\d{3,})$/, comparePage],
      [/^\/projects\/([A-Z]{3,6})\/vision$/, activeVisionPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision$/, overviewPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/questions(?:\/(Q\d\d|volumes|later))?$/, questionsPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/missing$/, missingPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/([A-E])$/, chunkPage],
      [/^\/projects\/([A-Z]{3,6})\/runs\/(RUN-\d{3,})\/vision\/context$/, contextPage],
      [/^\/projects\/([A-Z]{3,6})\/usage(?:\/(.*))?$/, usagePage],
      [/^\/usage$/, () => allUsagePage(can.cost)],
      [/^\/prices$/, pricesPage],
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
