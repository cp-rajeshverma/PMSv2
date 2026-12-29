// The approved projects that this person may see. Everything that needs a run starts from them (BR-PRJ-11).
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';
import { MOST } from './states.mjs';

const LIST = `/projects?status=approved&limit=${MOST}`;
let projects = [];
let latest = 0;
let changed = () => {};

/** [{ code, title }], in the order in which they were created. */
export const approvedProjects = () => projects;
/** work(): what follows when a project comes, goes or gets another title. */
export const whenApprovedChange = (work) => {
  changed = work;
};

/** Without a role in any project the server says 403. That is an empty list, and no error. */
const listOf = async (answer) => {
  try {
    return (await answer).data.map(({ code, title }) => ({ code, title }));
  } catch (error) {
    if (error.status === 403) return [];
    throw error;
  }
};

/** Before the first page, because it depends on them. */
export async function loadApproved() {
  projects = await listOf(ask(LIST));
}

/** By itself, so it does not keep the session alive, and nobody is told when it fails. */
export async function askApproved() {
  latest += 1;
  const mine = latest;
  const now = await listOf(askOnce(LIST, undefined, 'GET', { unattended: '1' })).catch(() => projects);
  if (mine !== latest || JSON.stringify(now) === JSON.stringify(projects)) return;
  projects = now;
  changed();
}
