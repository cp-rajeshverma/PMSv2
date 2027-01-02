// SIA with confirmed requirements, a plan and journeys in a real browser, and what colleagues do meanwhile. They use the API like
// everybody, so these tools know only the contract. Every text here passes the checks.
import assert from 'node:assert/strict';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { answerWith as textAnswer } from '../../05_vision/01_tests/drafts.mjs';
import { business, item, PROJECT, siteOf } from './site.mjs';

const { meera, rajesh, tom } = PEOPLE;
export const JOURNEYS = `${PROJECT}/runs/RUN-002/journeys`;
export const OVERVIEW = 'Journeys and screens';
export const PLAN_TITLE = 'Plan: journeys and screens';
export const DOCUMENT = 'SDC-UXJ-001';
export const APPLY = 'An employee can apply for leave.';
export const SWAP = 'An employee can swap a day with a colleague.';
export const KNOWN = 'It is known who approved a request.';
/** NT-0001 to NT-0003, as they are confirmed. */
export const THREE = [APPLY, SWAP, KNOWN];

const table = (columns, rows) =>
  [columns, columns.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');

/* ---- The plan ---- */
const SCREENS = {
  'SCR-01': ['My requests', 'See what was asked for'],
  'SCR-02': ['New request', 'Ask for days off'],
  'SCR-03': ['Swap a day', 'Find a colleague for a day'],
  'SCR-04': ['One colleague', 'See who swaps'],
};
/** [id, journey, requirements, screens]. */
export const UJ1 = ['UJ-01', 'Apply for leave', 'NT-0001', 'SCR-01, SCR-02'];
export const UJ2 = ['UJ-02', 'Swap a day', 'NT-0002', 'SCR-01, SCR-03'];
const BACKGROUND = ['NT-0003', 'Happens in the background'];
/** journeys: [UJ1, UJ2]. without: [[requirement, why]]. The screens are those that the journeys name. */
export function planText(journeys = [UJ1, UJ2], without = [BACKGROUND]) {
  const screens = [...new Set(journeys.flatMap(([, , , names]) => names.split(', ')))].sort();
  return `## 1. Journeys

${table(
  ['Id', 'Journey', 'Who', 'Requirements', 'Screens'],
  journeys.map(([id, name, requirements, names]) => [id, name, 'PER-01', requirements, names]),
)}

## 2. Screens

${table(
  ['Id', 'Screen', 'What it is for'],
  screens.map((id) => [id, ...SCREENS[id]]),
)}

## 3. Requirements without a journey

${table(['Requirement', 'Why'], without)}
`;
}

/* ---- One journey ---- */
/** goal: of the person. fields: of the first described screen. described: ids. added: ids that an earlier journey describes. */
const journeyText = (requirement, { goal, fields = [['Year', 'List', 'No', 'The person']], described, added = [] }) => {
  const uses = [...added, ...described];
  const actions = (id) => [['Go on', 'PER-01', uses.find((one) => one !== id) ?? 'Stays']];
  const partOf = (id, index) => `### ${id} ${SCREENS[id][0]}

${SCREENS[id][1]}.

**Fields**

${table(['Field', 'Control', 'Needed', 'Comes from'], index === 0 ? fields : [['Day', 'Date', 'Yes', 'The person']])}

**Actions**

${table(['Action', 'Who', 'Leads to'], actions(id))}

**States:** Loading, load error
`;
  return `## 1. The journey

${table(
  ['Item', 'Value'],
  [
    ['Who', 'PER-01'],
    ['Wants to', goal],
    ['Begins when', 'Somebody plans days off'],
    ['Ends when', 'The request is there'],
  ],
)}

## 2. Steps

${table(
  ['No.', 'The person', 'The application', 'Screen', 'Requirements'],
  uses.map((id, index) => [index + 1, `Opens ${SCREENS[id][0]}`, 'Shows it', id, requirement]),
)}

## 3. When something goes wrong

${table(['Situation', 'What the person sees'], [['No days are left', 'How many are missing']])}

## 4. Screens

${described.map(partOf).join('\n')}`;
};
/** more: goal, fields. */
export const firstText = (more = {}) =>
  journeyText('NT-0001', { goal: 'Get days off', described: ['SCR-01', 'SCR-02'], ...more });
export const secondText = (more = {}) =>
  journeyText('NT-0002', { goal: 'Swap a day', described: ['SCR-03'], added: ['SCR-01'], ...more });
const TEXTS = { PLAN: planText, 'UJ-01': firstText, 'UJ-02': secondText };

export const question = (section, text, recommended, why = '') => ({ section, question: text, why, recommended });
/** What a model answers. */
export const answerTo = (chunk, questions = [], text = TEXTS[chunk]()) => textAnswer(text, questions);

/* ---- One mockup ---- */
/** Everything that the UX summaries of firstText and secondText name. more: behind it. */
export const mockupCode = (title = 'My requests', more = '') => `<h1>${title}</h1>
<label>Year <select><option>2027</option></select></label>
<label>Day <input type="date" value="2027-02-08"></label>
<div class="row"><button class="main">Go on</button></div>${more}`;
export const mockupText = (code = mockupCode()) => `The screen with invented data.\n\n\`\`\`html\n${code}\n\`\`\`\n`;
export const mockupAnswer = (code, questions = []) => textAnswer(mockupText(code), questions);

/** What colleagues do with plan, journeys and mockups. place: of siteOf. */
const toolsOf = (place) => {
  const { sendAs, expectAs, translateAs, confirmAs, expectationsNow, runs, person } = place;
  const call = async (by, method, path, { body, run = 'RUN-002', part = 'journeys' } = {}) => {
    const { status, body: answer } = await sendAs(method, path, { by, run, body, part });
    assert.ok(status < 300, JSON.stringify(answer));
    return answer;
  };
  const journeysNow = (run) => call(rajesh, 'GET', '', { run });
  const chunkNow = (chunk, run) => call(rajesh, 'GET', `/${chunk}`, { run });
  const packNow = (kind = 'business', which = 'in_force') =>
    call(rajesh, 'GET', `?kind=${kind}&which=${which}&limit=500`, { part: 'requirements' });
  /** Somebody saves a chunk. open: [[section, question, answer]]. */
  const draftAs = async (by, chunk, { text = TEXTS[chunk](), as = 'update', open = [] } = {}) => {
    const { seen } = (await chunkNow(chunk)).data;
    const { made_from } = (await call(by, 'GET', `/${chunk}/prompt`)).data;
    const open_questions = open.map(([section, one, answer]) => ({ section, question: one, answer }));
    return (await call(by, 'PUT', `/${chunk}`, { body: { as, seen, text, made_from, open_questions } })).data;
  };
  const mockupNow = (screen) => call(rajesh, 'GET', `/${screen}`, { part: 'mockups' });
  /** Somebody saves a mockup. */
  const mockupAs = async (by, screen, code) => {
    const { seen } = (await mockupNow(screen)).data;
    const { made_from } = (await call(by, 'GET', `/${screen}/prompt`, { part: 'mockups' })).data;
    const body = { as: 'update', seen, text: mockupText(code), made_from, open_questions: [] };
    return (await call(by, 'PUT', `/${screen}`, { part: 'mockups', body })).data;
  };
  /** answers: [[question, answer]], all that there are then. */
  const answersAs = async (by, chunk, answers) => {
    const now = chunk.startsWith('SCR-') ? mockupNow : chunkNow;
    const { answers_version: version } = (await now(chunk)).data;
    const body = { version, answers: answers.map(([one, answer]) => ({ question: one, answer })) };
    return (await call(by, 'PUT', `/${chunk}/answers`, { body })).data;
  };
  /** One wish, whose requirements are confirmed. each: a text, or what business() and technical() give. Gives the id of the wish. */
  const agree = async (...each) => {
    const before = new Set((await expectationsNow()).data.expectations.map(({ id }) => id));
    await expectAs(rajesh, { added: [['A wish', 'Tom Berg']] });
    const { id } = (await expectationsNow()).data.expectations.find((one) => !before.has(one.id));
    const requirements = each.map((one) => (typeof one === 'string' ? business(one, { user: 'PER-01' }) : one));
    await translateAs(rajesh, [item(id, 'Understood.', ...requirements)]);
    await confirmAs(rajesh, id, 'Tom Berg');
    return id;
  };
  /** Only a review can validate, and there is none yet. So it happens by the rules of the run service. */
  const validateChunk = (chunk) => {
    const { version } = runs.readChunk('SDC', 'RUN-002', DOCUMENT, chunk);
    const given = { run: 'RUN-002', document: DOCUMENT, chunk, status: 'validated', version };
    runs.change((transaction) => runs.setStatus(transaction, person(meera, 'Platform admin'), 'SDC', given));
  };
  return { journeysNow, journeyNow: chunkNow, packNow, draftAs, answersAs, agree, validateChunk, mockupNow, mockupAs };
};

/**
 * SDC with three confirmed requirements. drafted: the chunks that are saved already, in this order. requirements: others than the
 * three. id: who is at the browser, Tom (team member) if nobody else is named. at: the chunk whose page is open, or none.
 */
export async function journeySiteOf(t, { requirements = THREE, drafted = [], at, before = () => {}, ...given } = {}) {
  const site = await siteOf(t, {
    ...{ id: tom, part: at ? `${JOURNEYS}/${at}` : JOURNEYS },
    title: { PLAN: PLAN_TITLE, 'UJ-01': 'UJ-01: Apply for leave', 'UJ-02': 'UJ-02: Swap a day' }[at] ?? OVERVIEW,
    ...given,
    async before(place) {
      const tools = toolsOf(place);
      if (requirements.length > 0) await tools.agree(...requirements);
      for (const chunk of drafted) await tools.draftAs(rajesh, chunk);
      await before({ ...place, ...tools });
    },
  });
  const { read, until, text, texts, goTo, goOn } = site;
  /** One chunk, with its page there. In the page itself, because a save leads from one to the next. */
  const atJourney = (chunk) =>
    until(
      `location.hash.endsWith('/journeys/${chunk}') && document.querySelector('h1')?.textContent.startsWith('${chunk === 'PLAN' ? 'Plan' : chunk}:') && document.querySelector('.skel') === null`,
    );
  const openJourney = async (chunk) => {
    await goTo(`${JOURNEYS}/${chunk}`);
    await atJourney(chunk);
  };
  /** From the beginning, after a colleague did something. */
  const again = async (chunk) => {
    await goOn(JOURNEYS, OVERVIEW);
    await openJourney(chunk);
  };
  const written = () => read("document.querySelector('#text').value");
  const changes = () => text('[data-changes]');
  const checksOf = async (result) =>
    (await texts('.checks li')).filter((one) => one.includes(result)).map((one) => one.slice(1 + result.length).trim());
  const own = { atJourney, openJourney, again, written, changes, checksOf };
  return { ...site, ...toolsOf(site), ...own };
}
