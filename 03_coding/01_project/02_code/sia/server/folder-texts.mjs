// What a person reads about the two folders of a project, as a line of the check and at the field of the form.
export const FOLDERS = {
  repository: { field: 'repository_folder', name: 'Application repository' },
  output: { field: 'output_folder', name: 'SIA output folder' },
};
export const KINDS = Object.keys(FOLDERS);

const USED = 'another project already uses this folder, or one inside or above it.';
const OWN = 'choose a folder of its own, for example a sia folder inside the repository.';
const WORKSPACE = 'the SIA server cannot reach the workspace at the moment. Try again later, or tell a platform admin.';
/** By reason: [the rule, what is wrong and what to do]. detail: a name problem, or the workspace. */
const PROBLEMS = {
  incomplete: ['RULE-PRJ-11', () => 'enter the full path of a folder inside the workspace.'],
  name: ['RULE-PRJ-11', (detail = 'A name in the path cannot be used') => `choose another folder. ${detail}.`],
  long: ['RULE-PRJ-11', () => 'choose a folder with a shorter path. This one has more than 400 characters.'],
  outside: ['RULE-PRJ-11', (detail) => `choose a folder inside the workspace${detail ? `, ${detail}` : ''}.`],
  link: ['RULE-PRJ-11', () => 'this folder is a link that leads somewhere else, or nowhere. Choose the folder itself.'],
  platform: ['RULE-PRJ-10', () => 'the platform itself runs in this folder. Choose the folder of the application.'],
  used: ['RULE-PRJ-10', () => USED],
  own: ['RULE-PRJ-13', () => OWN],
  workspace: ['RULE-PRJ-11', () => WORKSPACE],
  unreachable: [
    'RULE-PRJ-11',
    () => 'the SIA server cannot reach this folder. Check that it is a folder and that the server may read it.',
  ],
  not_created: [
    'RULE-PRJ-13',
    () => 'SIA could not create this folder with everything in it. Check that the server may write in the workspace.',
  ],
  unwritable: ['RULE-PRJ-13', () => 'SIA cannot write in this folder. Check that the server may write there.'],
};
const PASSED = {
  repository: {
    found: 'found. SIA may only read it.',
    empty: 'found, without content. SIA adds the standard folders when you save.',
    missing: 'not there yet. SIA creates it with the standard folders when you save.',
  },
  output: {
    found: 'SIA can write here, and nowhere else.',
    missing: 'not there yet. SIA creates it when you save.',
  },
};
const capital = (text) => `${text[0].toUpperCase()}${text.slice(1)}`;

export const ruleOf = ({ reason }) => PROBLEMS[reason][0];
/** For the field: without its name. */
export const problemText = ({ reason, detail }) => capital(PROBLEMS[reason][1](detail));

/** found: { problem: { reason, detail } }, or { state: found, empty or missing }. */
export function lineOf(kind, { problem, state }) {
  const text = problem ? PROBLEMS[problem.reason][1](problem.detail) : PASSED[kind][state];
  return { folder: kind, result: problem ? 'blocking' : 'passed', text: `${FOLDERS[kind].name}: ${text}` };
}

/** The lines of the last check of the saved folders. row: of findProject in the store. */
export function savedLines(row) {
  const reasons = { repository: row.repository_problem, output: row.output_problem };
  if (!row.folders_passed_at && !reasons.repository && !reasons.output) return [];
  return KINDS.map((kind) => lineOf(kind, reasons[kind] ? { problem: { reason: reasons[kind] } } : { state: 'found' }));
}
