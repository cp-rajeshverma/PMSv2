// RAM for somebody who is signed in.
import {
  accountPage,
  openSignedIn,
  roleOf,
  signOut,
} from '../../../../04_user-access/02_code/packages/browser/pages.mjs';
import { isUsage, publishedPage, usageAddress } from '../../../../06_usage/02_code/ram/browser/pages.mjs';
import {
  askProjects,
  loadProjects,
  noProjectPage,
  overviewAddress,
  overviewPage,
  projectOfNow,
  projectSelector,
  startSelector,
  whenProjectsChange,
} from '../../../../07_dashboard/02_code/ram/browser/pages.mjs';
import { goHome, openFrame, refreshNavigation } from '../../packages/browser/frame.mjs';
import { leaving } from '../../packages/browser/unsaved.mjs';

const RAM = { name: 'RAM', longName: 'Review, Assurance & Monitoring' };
const NO_PROJECT = '#/no-project';
const home = () => {
  const code = projectOfNow();
  return code ? overviewAddress(code) : NO_PROJECT;
};

await openSignedIn(RAM, { comeBack: () => askProjects(), open });

async function open({ data, can }) {
  startSelector(data.user);
  await loadProjects();
  const isWithout = () => location.hash === NO_PROJECT;
  // Kept in the address from the time before the first project.
  if (isWithout() && home() !== NO_PROJECT) history.replaceState(history.state, '', home());
  whenProjectsChange(() => {
    if (isWithout())
      goHome(); // a project is there now, or RAM says something else
    else refreshNavigation();
  });
  // RULE-USE-19: people of a customer have no entry and no button that names tokens or cost.
  const usageOf = (code, label) => (code && can.cost.ok ? [{ href: usageAddress(code), label, isHere: isUsage }] : []);
  const evidence = () => {
    const items = usageOf(projectOfNow(), 'Usage');
    return items.length > 0 ? [{ label: 'Evidence', items }] : [];
  };
  const links = [{ href: '#/account', label: 'Your account' }];
  openFrame({
    ...RAM,
    user: { name: data.name, role: roleOf(data) },
    nav: () => [
      { label: 'Dashboard', items: [{ href: home(), label: 'Overview' }] },
      ...evidence(),
      { label: 'You', items: links },
    ],
    selector: projectSelector,
    account: { links, signOut },
    ...{ home, leaving },
    routes: [
      [/^\/projects\/([A-Z]{3,6})$/, (code) => overviewPage(code, usageOf(code, 'Open usage'))],
      [/^\/projects\/([A-Z]{3,6})\/usage$/, publishedPage],
      [/^\/account$/, accountPage],
      [/^\/no-project$/, () => (home() === NO_PROJECT ? noProjectPage() : undefined)],
    ],
  });
}
