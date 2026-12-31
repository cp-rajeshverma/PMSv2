// The projects that RAM shows to this person, and what everybody has to know about them.
import { ask, askOnce } from '../../../../00_foundation/02_code/packages/browser/api.mjs';

const LIST = '/projects';
const NOBODY = { projects: [], notices: [], hasRole: false };
let known = NOBODY;
let latest = 0;
let changed = () => {};

/** [{ code, title }], by title. */
export const shownProjects = () => known.projects;
/** notices: why RAM cannot look, for example. hasRole: whether this person has a role in any project. */
export const aboutProjects = () => known;
export const titleOf = (code) => shownProjects().find((one) => one.code === code)?.title ?? code;
/** work(): what follows when a project comes, goes or gets another title, or when a notice comes or goes. */
export const whenProjectsChange = (work) => {
  changed = work;
};

/** Without any role the server says 403. That is an empty list, and no error. */
const listOf = async (answer) => {
  try {
    const { data, notices } = await answer;
    return { projects: data.map(({ project, title }) => ({ code: project, title })), notices, hasRole: true };
  } catch (error) {
    if (error.status === 403) return NOBODY;
    throw error;
  }
};

/** Before the first page, because it depends on them. */
export async function loadProjects() {
  known = await listOf(ask(LIST));
}

/** By itself, so it does not keep the session alive, and nobody is told when it fails. */
export async function askProjects() {
  latest += 1;
  const mine = latest;
  const now = await listOf(askOnce(LIST, undefined, 'GET', { unattended: '1' })).catch(() => known);
  if (mine !== latest || JSON.stringify(now) === JSON.stringify(known)) return;
  known = now;
  changed();
}
