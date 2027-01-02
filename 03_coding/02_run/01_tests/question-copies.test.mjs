// Where open questions go besides their page: the file of the document, and the published run (BR-VIS-10).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import Ajv from 'ajv/dist/2020.js';
import { PEOPLE } from '../../01_project/01_tests/place.mjs';
import { contentOf, filesOf } from './filing.mjs';
import { publishesOf } from './publishing.mjs';

const { meera, tom } = PEOPLE;
const WHERE = { section: '4', text: 'Do employees outside India use it?', answer: 'Not known yet.' };
const WHO = { section: '9', text: 'Who approves?', answer: '' };
const DESIGN = resolve(import.meta.dirname, '../../../02_design/02_run/02_contracts');
const read = (name) => JSON.parse(readFileSync(resolve(DESIGN, name), 'utf8'));

const SECTION = `
## Open questions

### OQ-002: Who approves?

- **State:** Open
- **Section:** §9
- **Answer used for now:** None yet
- **Blocks:** Not said yet
- **Who answers:** Nobody yet

### OQ-001: Do employees outside India use it?

- **State:** Answered
- **Section:** §4
- **Answer:** No.
  Only India.
- **Blocks:** Laws
- **Who answers:** Anil Rao
`;

test('BR-VIS-10, RULE-VIS-25: the file of the current revision ends with its questions, also after one was changed', async (t) => {
  const { save, runJobs, read: readFile, changeQuestion, said, jobsOf } = await filesOf(t);
  save('A', 'One');
  await runJobs();
  assert.equal(readFile(), contentOf(['One', null, null])); // without any question no section
  save('B', 'Two', { questions: [WHERE, WHO] });
  await runJobs();
  assert.match(
    readFile(),
    /### OQ-001: Do employees outside India use it\?\n\n- \*\*State:\*\* Open\n.*Not known yet\./s,
  );
  const change = { owner: 'Anil Rao', blocks: 'Laws', answer: 'No.\nOnly India.', state: 'answered' };
  const jobs = jobsOf().length;
  assert.equal((await changeQuestion('OQ-001', change)).status, 200);
  assert.deepEqual([await said(), jobsOf().length], ['waiting', jobs + 1]);
  await runJobs();
  assert.equal(readFile(), `${contentOf(['One', 'Two', null])}${SECTION}`);
  assert.equal(await said(), 'written');
});

test('BR-VIS-10, GEN-05: a question of a part without sections, such as a mockup, names none', async (t) => {
  const { save, runJobs, read: readFile } = await filesOf(t);
  save('A', 'One', { questions: [{ ...WHO, section: '' }] });
  await runJobs();
  assert.match(readFile(), /### OQ-001: Who approves\?\n\n- \*\*State:\*\* Open\n- \*\*Answer used for now:/);
  assert.ok(!readFile().split('## Open questions')[1].includes('§'));
});

test('BR-VIS-10: only the file of the current revision has questions, and an earlier one stays as it was written', async (t) => {
  const { save, runJobs, read: readFile, changeQuestion, night } = await filesOf(t);
  save('A', 'One', { questions: [WHO] });
  await runJobs();
  const first = readFile();
  assert.match(first, /## Open questions/);
  save('A', 'Two', { as: 'revision' });
  await runJobs();
  await changeQuestion('OQ-001', { answer: 'Anil Rao', state: 'answered' });
  night();
  await runJobs();
  assert.equal(readFile(), first);
  assert.match(
    readFile({ revision: 'r0.2' }),
    /\n## Open questions\n\n### OQ-001: Who approves\?\n\n- \*\*State:\*\* Answered/,
  );
});

test('BR-VIS-10: a file of an earlier revision that is written later has no questions', async (t) => {
  const { save, runJobs, read: readFile } = await filesOf(t);
  save('A', 'One', { questions: [WHO] });
  save('A', 'Two', { as: 'revision' }); // before the job has written the first one
  await runJobs();
  assert.equal(readFile(), contentOf(['One', null, null]));
  assert.match(readFile({ revision: 'r0.2' }), /\n## Open questions\n/);
});

test('BR-VIS-10, BR-RUN-09: a published run has all questions as they are at that moment, in the form that RAM reads', async (t) => {
  const { save, published, changeQuestion, ofRam, listQuestions, later } = await publishesOf(t);
  const check = new Ajv({ strict: false }).compile(read('open-questions.schema.json'));
  await published();
  assert.deepEqual((await ofRam()).parts['open-questions'], { questions: [] });
  save('B', 'Two', { questions: [WHERE, WHO] });
  later(5);
  await changeQuestion('OQ-001', { owner: 'Anil Rao', answer: 'No.', state: 'answered' });
  await published();
  const { parts, documents } = await ofRam();
  const part = parts['open-questions'];
  assert.ok(check(part), JSON.stringify(check.errors));
  const { data } = (await listQuestions()).body;
  assert.deepEqual(
    part.questions,
    data.map(({ raised_by: _by, version: _version, ...question }) => question),
  );
  assert.deepEqual(
    part.questions.map(({ question, state }) => [question, state]),
    [
      ['OQ-002', 'open'],
      ['OQ-001', 'answered'],
    ],
  );
  assert.deepEqual(Object.keys(part.questions[0]), Object.keys(read('examples/open-questions.json').questions[0]));
  assert.ok(documents.some(({ code }) => code === part.questions[0].document));
  // What is changed afterwards is not there before the next publish.
  await changeQuestion('OQ-002', { owner: 'Meera Shah' });
  assert.deepEqual((await ofRam()).parts['open-questions'], part);
});

test('BR-RUN-10, BR-VIS-10: a changed question can be published, and who changed one since the dialog opened is named', async (t) => {
  const { save, published, said, changeQuestion, publish, refused, get, later } = await publishesOf(t);
  save('B', 'Two', { questions: [WHO] });
  await published('RUN-001', { by: meera });
  assert.equal((await said()).publish.ok, false); // nothing has changed
  const { changes } = (await get('/RUN-001')).body.data;
  later(1);
  await changeQuestion('OQ-001', { owner: 'Anil Rao', by: meera });
  assert.deepEqual([(await said()).publish.ok, (await said()).changes_since], [true, 1]);
  const conflict = async (seen) => {
    const [status, code, message] = await refused(() => publish('RUN-001', { changes: seen }));
    assert.deepEqual([status, code], [409, 'changed']);
    return message;
  };
  assert.equal(
    await conflict(changes),
    'Meera Shah changed an open question of RUN-001 in the meantime, so nothing was done.',
  );
  later(1);
  save('C', 'Three', { by: tom });
  assert.equal(await conflict(changes), 'Tom Berg changed a chunk of RUN-001 in the meantime, so nothing was done.');
  await published();
});
