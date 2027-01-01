// The plan and the journeys of a run, with the real modules of SIA and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tableText } from '../../00_foundation/02_code/packages/tables.mjs';
import { business, discoveryOf, fitsOf, rajesh, tom } from './place.mjs';

export const DOCUMENT = 'SDC-UXJ-001';
export const MOCKUPS = 'SDC-MOCKUP-001';
/** Two confirmed business requirements and a plan that has both. */
export const LEAVE = business('An employee can apply for leave.', { user: 'PER-01' });
export const DECIDE = business('A manager decides about a request.', { belongs_to: 'FEAT-02', user: 'PER-02' });
export const AUDIT = business('It is known who decided, and when.', { belongs_to: 'application' });
export const JOURNEYS = [
  ['UJ-01', 'Apply for leave', 'PER-01', 'NT-0001', 'SCR-01, SCR-02'],
  ['UJ-02', 'Decide about a request', 'PER-02', 'NT-0002', 'SCR-01, SCR-03'],
];
export const SCREENS = [
  ['SCR-01', 'My requests', 'See what was asked for'],
  ['SCR-02', 'New request', 'Ask for days off'],
  ['SCR-03', 'One request', 'Decide about a request'],
];

const table = (columns, rows) => tableText({ columns, rows });
/** journeys, screens, without: rows of the three tables. */
export const planText = ({ journeys = JOURNEYS, screens = SCREENS, without = [] } = {}) =>
  [
    ...['## 1. Journeys', '', table(['Id', 'Journey', 'Who', 'Requirements', 'Screens'], journeys), ''],
    ...['## 2. Screens', '', table(['Id', 'Screen', 'What it is for'], screens), ''],
    ...['## 3. Requirements without a journey', '', table(['Requirement', 'Why'], without), ''],
  ].join('\n');

/** One screen in section 4. given: { name, purpose, fields, actions, states }. */
export const screenText = (id, given = {}) => {
  const { name = `Screen ${id}`, purpose = 'What it is for.', fields, actions, states = 'Loading' } = given;
  return [
    ...[`### ${id} ${name}`, '', purpose, ''],
    ...(fields === null
      ? []
      : [
          '**Fields**',
          '',
          table(['Field', 'Control', 'Needed', 'Comes from'], fields ?? [['First day', 'Date', 'Yes', 'The person']]),
          '',
        ]),
    ...(actions === null
      ? []
      : ['**Actions**', '', table(['Action', 'Who', 'Leads to'], actions ?? [['Close', 'PER-01', 'Stays']]), '']),
    ...[`**States:** ${states}`, ''],
  ].join('\n');
};
const STEP = ['1', 'Opens the page', 'Shows the requests', 'SCR-01', 'NT-0001'];
/** steps: rows. screens: texts of screenText. */
export const journeyText = ({
  who = 'PER-01',
  about,
  steps = [
    STEP,
    ['2', 'Asks for days off', 'Saves the request', 'SCR-02', 'NT-0001'],
    ['3', '', 'Tells the manager', 'Background', ''],
  ],
  wrong = [['Too few days are left', 'How many are missing']],
  screens = [screenText('SCR-01'), screenText('SCR-02')],
} = {}) =>
  [
    '## 1. The journey\n',
    `${table(
      ['Item', 'Value'],
      about ?? [
        ['Who', who],
        ['Wants to', 'Get days off'],
        ['Begins when', 'Somebody plans a holiday'],
        ['Ends when', 'The request waits'],
      ],
    )}\n`,
    '## 2. Steps\n',
    `${table(['No.', 'The person', 'The application', 'Screen', 'Requirements'], steps)}\n`,
    '## 3. When something goes wrong\n',
    `${table(['Situation', 'What the person sees'], wrong)}\n`,
    '## 4. Screens\n',
    ...screens,
  ].join('\n');
/** UJ-02: SCR-01 is described in UJ-01, and SCR-03 here. */
export const SECOND = journeyText({
  who: 'PER-02',
  steps: [
    ['1', 'Opens the list', 'Shows what waits', 'SCR-01', ''],
    ['2', 'Decides', 'Tells the employee', 'SCR-03', 'NT-0002'],
  ],
  screens: [screenText('SCR-01', { name: 'In addition', fields: null }), screenText('SCR-03')],
});

/** The whole answer of a model. */
export const textAnswer = (text, questions = []) =>
  `Here you are:\n\`\`\`\n=== SIA TEXT ===\n${text}\n=== SIA QUESTIONS ===\n${JSON.stringify(questions)}\n=== SIA END ===\n\`\`\`\n`;
export const asked = (section = '1', question = 'May it be changed?', recommended = 'No') => ({
  ...{ section, question, why: 'It changes the journey.', recommended },
});

/** The place of discoveryOf with NT-0001 and NT-0002 in force. Nothing is planned yet. requirements: others than these two. */
export async function planningOf(t, { requirements = [[LEAVE], [DECIDE]], ...given } = {}) {
  const place = await discoveryOf(t, given);
  const { ask, good, database, runs } = place;
  if (requirements.length > 0) await place.agreed(...requirements);
  const fits = Object.fromEntries(
    Object.entries({ chunk: 'ChunkAnswer', prompt: 'PromptAnswer', check: 'CheckedAnswer', all: 'JourneysAnswer' }).map(
      ([name, schema]) => [name, fitsOf(schema, 'journeys')],
    ),
  );
  const fitsError = fitsOf('Error', 'common');
  const fitsPack = fitsOf('PackAnswer');
  /** Every answer has to fit the contract. */
  const checked = (fit) => async (answer) => {
    const { status, body } = await answer;
    const check = status === 200 ? fit : fitsError;
    const reason = status === 500 ? place.lines.findLast((line) => line.includes('request_failed')) : '';
    assert.ok(check(body), JSON.stringify([status, body, check.errors, reason]).slice(0, 3000));
    return { status, body };
  };
  const readAll = (given) => checked(fits.all)(ask('GET', '/journeys', given));
  const readOne = (name, given) => checked(fits.chunk)(ask('GET', `/journeys/${name}`, given));
  const readPrompt = (name, given) => checked(fits.prompt)(ask('GET', `/journeys/${name}/prompt`, given));
  const check = (name, body, given) =>
    checked(fits.check)(ask('POST', `/journeys/${name}/check`, { ...given, body: { kind: 'answer', ...body } }));
  const put = (name, body, given) => checked(fits.chunk)(ask('PUT', `/journeys/${name}`, { ...given, body }));
  const putAnswers = (name, body, given) =>
    checked(fits.chunk)(ask('PUT', `/journeys/${name}/answers`, { ...given, body }));
  const readPack = (query, given) => checked(fitsPack)(ask('GET', `/requirements?${query}`, given));

  const all = async (given) => good(readAll(given));
  const one = async (name, given) => (await good(readOne(name, given))).data;
  const madeBy = async (name, given) => (await good(readPrompt(name, given))).data.made_from;
  /** What the page sends with "Save", when it was opened just now. */
  const bodyFor = async (name, text, { as = 'update', questions = [], made_from, seen, ...given } = {}) => ({
    ...{ as, text, open_questions: questions },
    seen: seen === undefined ? await seenOf(name, given) : seen,
    made_from: made_from ?? (await madeBy(name, given)),
  });
  const seenOf = async (name, given) => {
    const { status, body } = await ask('GET', `/journeys/${name}`, given);
    return status === 200 ? body.data.seen : null;
  };
  const keep = async (name, text, given = {}) => {
    const { by = tom, run = 'RUN-001', ...more } = given;
    return good(put(name, await bodyFor(name, text, { by, run, ...more }), { by, run }));
  };
  const plan = (given, more) => keep('PLAN', planText(given), more);
  /** The plan with both journeys written. */
  const written = async () => {
    await plan();
    await keep('UJ-01', journeyText());
    await keep('UJ-02', SECOND);
  };
  const answers = async (name, list, given) =>
    good(putAnswers(name, { version: (await one(name, given)).answers_version, answers: list }, given));
  /** "PLAN draft", with the reason where there is one. */
  const states = async () => {
    const { data } = await all();
    return [['PLAN', data.plan], ...data.journeys.map((journey) => [journey.id, journey])].map(
      ([name, { status, reason }]) => [name, status, reason].filter(Boolean).join(' '),
    );
  };
  /** The texts of a result: blocking, warning or passed. */
  const found = async (name, text, result = 'blocking', given = {}) => {
    const made_from = given.made_from ?? (await madeBy(name));
    const { data } = await good(check(name, { content: textAnswer(text), made_from, ...given }));
    return data.checks.filter((each) => each.result === result).map((each) => each.text);
  };
  /** What 10_review will do. */
  const validate = (chunk, document = DOCUMENT) => {
    const { version } = runs.readChunk('SDC', 'RUN-001', document, chunk);
    const by = { ...place.person(tom), role: 'Team member' };
    runs.change((transaction) =>
      runs.setStatus(transaction, by, 'SDC', { run: 'RUN-001', document, chunk, status: 'validated', version }),
    );
  };
  /** Publishes the active run, and gives the newest file that RAM would read. */
  const publishNow = async (run = 'RUN-001') => {
    const { data } = (await place.get(`/${run}`)).body;
    const body = { version: data.version, changes: data.changes, replaces: data.published?.shown?.run ?? null };
    const path = `/projects/SDC/runs/${run}/publish`;
    const { status, body: said } = await place.send('POST', path, { cookie: place.cookies[rajesh], body });
    assert.equal(status, 202, JSON.stringify(said));
    await place.runJobs();
    const folder = place.outside('exchange', 'from-sia');
    const files = readdirSync(folder).filter((name) => name.startsWith('run-'));
    return JSON.parse(readFileSync(join(folder, files.sort().at(-1)), 'utf8'));
  };
  const draftRows = () => database.all('SELECT * FROM discovery_draft ORDER BY chunk').map((row) => ({ ...row }));
  const own = {
    ...{ readAll, readOne, readPrompt, check, put, putAnswers, readPack, all, one, madeBy, bodyFor, keep, plan },
    ...{ written, answers, states, found, validate, publishNow, draftRows },
  };
  return { ...place, readTranslation: place.readPrompt, ...own };
}
