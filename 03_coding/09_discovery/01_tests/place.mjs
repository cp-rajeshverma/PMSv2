// The expectations of a run, with the real modules of SIA and requests through the API. Everything is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readContracts } from '../../00_foundation/02_code/contract-files.mjs';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { draftsOf, FEATURE_ROWS, USER_ROWS, usersText } from '../../05_vision/01_tests/drafting.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const DESIGN = '02_design/';
const CONTRACTS = {
  common: `${DESIGN}00_foundation/05_contracts/common.yaml`,
  run: `${DESIGN}02_run/02_contracts/api.yaml`,
  vision: `${DESIGN}05_vision/02_contracts/api.yaml`,
  usage: `${DESIGN}06_usage/02_contracts/api-sia.yaml`,
  models: `${DESIGN}08_configuration/02_contracts/api-models.yaml`,
  journeys: `${DESIGN}09_discovery/02_contracts/api-journeys.yaml`,
  discovery: `${DESIGN}09_discovery/02_contracts/api-expectations.yaml`,
};
const documents = readContracts(ROOT);
const ajv = new Ajv({ strict: false });
for (const [id, file] of Object.entries(CONTRACTS)) {
  const text = Object.entries(CONTRACTS).reduce(
    (all, [name, path]) => all.replaceAll(`../../${path.slice(DESIGN.length)}`, `https://x/${name}`),
    JSON.stringify(documents.get(file))
      .replaceAll('"api-journeys.yaml#', '"https://x/journeys#')
      .replaceAll('"api-expectations.yaml#', '"https://x/discovery#'),
  );
  ajv.addSchema({ $id: `https://x/${id}`, ...JSON.parse(text) });
}
/** A check against one schema of a contract. */
export const fitsOf = (name, contract = 'discovery') =>
  ajv.compile({ $ref: `https://x/${contract}#/components/schemas/${name}` });
const FITS = {
  list: fitsOf('ExpectationsAnswer'),
  prompt: fitsOf('PromptAnswer'),
  check: fitsOf('CheckedTranslation'),
  error: fitsOf('Error', 'common'),
};

/** An example of the contract, for example readExpectations-empty. */
export const example = (name) =>
  JSON.parse(readFileSync(join(ROOT, `${DESIGN}09_discovery/02_contracts/examples`, `${name}.json`), 'utf8'));

/** Every table of this capability. */
export const TABLES = [
  ...['expectation_list', 'expectation', 'expectation_text', 'expectation_answer', 'requirement'],
  ...['expectation_requirement_map', 'requirement_number', 'discovery_draft'],
];
export const { meera, rajesh, elena, paul, tom } = PEOPLE;

/** A vision with two users and two features, so there is a choice. */
export const VISION = usersText({
  users: [...USER_ROWS, ['PER-02', 'Manager', 'Who leads a team', ...USER_ROWS[0].slice(3)]],
  features: [
    ...FEATURE_ROWS,
    ['FEAT-02', 'Approve leave', 'A manager decides', 'PER-02', 'OBJ-02', 'Must', 'First version'],
  ],
});

export const wish = (text, raised_by = 'Meera Shah') => ({ text, raised_by });
/** What a model says about one requirement. */
export const business = (text, more = {}) => ({
  action: 'new',
  kind: 'business',
  text,
  belongs_to: 'FEAT-01',
  ...more,
});
export const technical = (text, more = {}) => ({ action: 'new', kind: 'technical', text, ...more });
export const item = (expectation, requirements, understood = `Understood ${expectation}.`) => ({
  ...{ expectation, understood, requirements },
});
/** The whole answer of a model, as it gives it. */
export const answerOf = (items, questions = []) =>
  `Here you are:\n\`\`\`\n=== SIA ITEMS ===\n${typeof items === 'string' ? items : JSON.stringify(items)}\n=== SIA QUESTIONS ===\n${
    typeof questions === 'string' ? questions : JSON.stringify(questions)
  }\n=== SIA END ===\n\`\`\`\n`;
export const question = (expectation, text = 'Who may do it?', recommended = 'Everybody') => ({
  ...{ expectation, question: text, why: 'It changes the result.', recommended },
});

/**
 * SDC is approved, with RUN-001 as its active run and a vision with users and features. Rajesh is project admin, Tom team member,
 * Meera platform admin, Paul an architect, who only reads, and Elena has no role in it. Nobody is product owner.
 * hasVision: false for a run whose vision has no chunk C. given: as for siaOf.
 */
export async function discoveryOf(t, { hasVision = true, ...given } = {}) {
  const place = await draftsOf(t, { drafted: ['B'], ...given });
  const { send, cookies, database, draft, giveRole, projectId, everything: all, entries } = place;
  if (hasVision) await draft('C', { text: VISION });
  let forms = 0;
  const newKey = () => {
    forms += 1;
    return `key-of-an-expectation-${forms}`;
  };
  const WITH_KEY = /^\/expectations(?:|\/take-over|\/translation|\/EXP-\d+\/answers)$/;
  /** One request about the expectations of a run. path: behind the run. */
  const ask = (method, path, { by = tom, run = 'RUN-001', code = 'SDC', ...more } = {}) =>
    send(method, `/projects/${code}/runs/${run}${path}`, {
      cookie: cookies[by],
      ...(method === 'POST' && WITH_KEY.test(path) ? { key: newKey() } : {}),
      ...more,
    });
  const checked = (kind, wanted) => async (answer) => {
    const { status, body } = await answer;
    const fits = status === wanted ? FITS[kind] : FITS.error;
    const reason = status === 500 ? place.lines.findLast((line) => line.includes('request_failed')) : '';
    assert.ok(fits(body), JSON.stringify([status, body, fits.errors, reason]).slice(0, 3000));
    return { status, body };
  };
  const list = (wanted) => checked('list', wanted);
  const readList = (given, query = '') => list(200)(ask('GET', `/expectations${query}`, given));
  /** What somebody sees who opens the page. Has to work. */
  const open = async (given) => {
    const { status, body } = await readList(given);
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const one = async (id, given) => (await open(given)).data.expectations.find((each) => each.id === id);
  const post = (body, given) =>
    list(201)(
      ask('POST', '/expectations', {
        ...given,
        body: { as: 'update', seen: null, added: [], changed: [], removed: [], ...body },
      }),
    );
  const takeOver = (from, given) => list(201)(ask('POST', '/expectations/take-over', { ...given, body: { from } }));
  const readPrompt = (given) => checked('prompt', 200)(ask('GET', '/expectations/prompt', given));
  const checkIt = (body, given) => checked('check', 200)(ask('POST', '/expectations/prompt/check', { ...given, body }));
  const saveIt = (body, given) => list(201)(ask('POST', '/expectations/translation', { ...given, body }));
  const answer = (id, body, given) =>
    list(201)(
      ask('POST', `/expectations/${id}/answers`, { ...given, body: { explanation: '', answers: [], ...body } }),
    );
  const confirm = (id, body, given) =>
    list(200)(ask('POST', `/expectations/${id}/confirm`, { ...given, body: { on_behalf_of: '', ...body } }));
  const word = (id, body, given) => list(200)(ask('PUT', `/requirements/${id}`, { ...given, body }));
  const decide = (id, body, given) =>
    list(200)(ask('POST', `/requirements/${id}/decide`, { ...given, body: { reason: '', ...body } }));

  const good = async (work) => {
    const { status, body } = await work;
    const reason = () => place.lines.findLast((line) => line.includes('request_failed'));
    assert.ok(status < 300, `${JSON.stringify(body)} ${status === 500 ? reason() : ''}`);
    return body;
  };
  /* ---- Steps that have to work ---- */
  /** Writes these wishes down. Gives their ids. */
  const say = async (wishes, given) => {
    const before = new Set((await open(given)).data.expectations.map(({ id }) => id));
    const { data } = await good(
      post({ added: wishes.map((text) => (typeof text === 'string' ? wish(text) : text)) }, given),
    );
    return data.expectations
      .map(({ id }) => id)
      .filter((id) => !before.has(id))
      .sort();
  };
  const madeFrom = async (given) => (await good(readPrompt(given))).data.made_from;
  /** Takes over what a model says. Gives the answer. */
  const translate = async (items, questions, given) =>
    good(saveIt({ content: answerOf(items, questions), made_from: await madeFrom(given) }, given));
  /** What the button "Yes, confirm" sends. */
  const shownIn = (expectation) => ({
    version: expectation.version,
    requirements: expectation.requirements
      .filter(
        ({ waits, requirement, relation }) => waits && !(relation === 'brings' && requirement.place === 'new_feature'),
      )
      .map(({ requirement: { id, version } }) => ({ id, version })),
  });
  const yes = async (id, more = {}, given = {}) =>
    good(confirm(id, { ...shownIn(await one(id, given)), ...more }, given));
  /** One wish after the other, translated into these requirements and confirmed. Gives the codes of all in force. */
  const agreed = async (...wishes) => {
    for (const requirements of wishes) {
      const [id] = await say(['A wish']);
      await translate([item(id, requirements)]);
      await yes(id);
    }
    return (await open()).data.expectations.flatMap(({ requirements }) =>
      requirements.map((link) => link.requirement.id),
    );
  };
  /** Ravi joins the project: Elena with the role of the product owner. */
  const withOwner = () => giveRole(elena, 'product_owner', projectId('SDC'));

  const rows = (table) => {
    assert.ok(TABLES.includes(table));
    return database.all(`SELECT * FROM ${table} ORDER BY id`).map((row) => ({ ...row }));
  };
  const everything = () => [...all(), ...TABLES.map(rows)];
  /** A refused request changes nothing. Gives [status, code, message, fields]. */
  const refused = async (work) => {
    const before = everything();
    const { status, body } = await work();
    assert.ok(status >= 400, `accepted with ${status}`);
    assert.deepEqual(everything(), before);
    return [status, body.code, body.message, body.fields];
  };
  const ownEntries = () =>
    entries().filter(({ action }) => /^(?:expectation|requirement|feature|chunk_answers)_(?!update$)/.test(action));
  const own = {
    ...{ ask, readList, open, one, post, takeOver, readPrompt, checkIt, saveIt, answer, confirm, word, decide, good },
    ...{ say, madeFrom, translate, shownIn, yes, agreed, withOwner, ownRows: rows, everything, refused, ownEntries },
  };
  return { ...place, ...own };
}
