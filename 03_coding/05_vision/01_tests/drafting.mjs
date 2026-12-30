// A vision that is drafted: the texts of an invented application, and what the page of a chunk does with them.
import assert from 'node:assert/strict';
import { example, STAFFDESK, visionOf } from './place.mjs';

const table = (columns, ...rows) =>
  [columns, columns.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');

const GOALS = ['Id', 'Objective', 'How it is measured', 'Target', 'Priority'];
const USERS = [
  ...['Id', 'User', 'Who they are', 'Main goals', 'Problems today'],
  ...['Comfort with technology', 'How often', 'Devices'],
];
const FEATURES = ['Id', 'Feature', 'In plain words', 'Users', 'Objectives', 'Priority', 'Phase'];

export const goalsText = (...rows) =>
  [
    ...['## 5. Objectives', table(GOALS, ...rows)],
    ...['## 6. Products and services', 'Not applicable: for internal use only.'],
    ...['## 7. Market', 'Not applicable: for internal use only.'],
  ]
    .join('\n\n')
    .concat('\n');
export const GOAL_ROWS = [
  ['OBJ-01', 'Salaries are ready faster', 'Working days from month-end to payment', '1 day instead of 4', 'Must'],
  ['OBJ-02', 'No paper registers for leave', 'Leave requests on paper', 'Open', 'Must'],
];
export const USER_ROWS = [
  [
    ...['PER-01', 'Employee', 'Everybody in the company', 'Apply for leave', 'Paper forms', 'medium', 'Every day'],
    'Phone',
  ],
];
export const FEATURE_ROWS = [
  ['FEAT-01', 'Apply for leave', 'An employee asks for days off', 'PER-01', 'OBJ-02', 'Must', 'First version'],
];
export const usersText = ({ users = USER_ROWS, features = FEATURE_ROWS } = {}) =>
  [
    ...['## 8. Users', '### 8.1 Kinds of users', table(USERS, ...users)],
    ...['### 8.2 Who uses what', table(['Feature', 'PER-01'], ['FEAT-01', 'Uses'])],
    ...['## 9. Key features', table(FEATURES, ...features)],
  ]
    .join('\n\n')
    .concat('\n');

/** What an assistant writes for each chunk, from the answers of STAFFDESK. That of B is the one of the contract. */
export const TEXTS = {
  A: [
    ...['## 1. Document control', table(['Item', 'Value'], ['Document', 'StaffDesk: vision'])],
    ...['Revisions and reviews are kept with the document.', '## 2. Introduction', '### 2.1 Purpose'],
    ...['Why StaffDesk is built.', '### 2.2 How to read it', 'Sections 3 and 5 matter to a sponsor.'],
    ...['## 3. Vision statement', 'StaffDesk replaces the spreadsheet of HR.'],
    ...['## 4. Business domain and context', '### 4.1 Business domain', table(['Item', 'Value'], ['Domain', 'HR'])],
    ...['### 4.2 Situation today', 'HR keeps a spreadsheet.', '### 4.3 Why now', 'Not stated'],
  ]
    .join('\n\n')
    .concat('\n'),
  B: example('readVisionChunk').data.text,
  C: usersText(),
  D: [
    ...['## 10. Volumes and growth', '### 10.1 First year'],
    `| Id | What | Who or which | Normal | Busiest | When is it busiest |
| --- | --- | --- | --- | --- | --- |
| VOL-01 | Registered users | Employees, managers, HR | 330 | | |
| VOL-02 | Users at the same time | | 60 | 200 | 9 to 10 on the last working day |
| VOL-05 | Actions in a day | Attendance | 300 | 330 | Mondays |
| VOL-06 | Actions in a week | Leave requests | 60 | 150 | Before holidays |
| VOL-07 | Actions in a month | Payslips | 300 | 300 | Last working day |`,
    ...['### 10.2 Five years', 'Growth: 15% a year.'],
    `| Id | What | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
| --- | --- | --- | --- | --- | --- | --- |
| VOL-01 | Registered users | 330 | 380 | 436 | 502 | 577 |
| VOL-02 | Users at the same time | 60 | 69 | 79 | 91 | 105 |
| VOL-05 | Actions in a day | 300 | 345 | 397 | 456 | 525 |
| VOL-06 | Actions in a week | 60 | 69 | 79 | 91 | 105 |
| VOL-07 | Actions in a month | 300 | 345 | 397 | 456 | 525 |`,
    ...['### 10.3 Notes', 'None'],
  ]
    .join('\n\n')
    .concat('\n'),
  E: [
    ...['## 11. Expectations', table(['Id', 'Expectation, in the words of the person', 'Raised by'])],
    ...['Not applicable: none were named.', '## 12. Constraints and givens', '### 12.1 Business constraints'],
    ...['Not applicable: none were named.', '### 12.2 Technical givens'],
    table(['Id', 'Statement', 'Area'], ['TG-01', 'It must use the sign-in of our company.', 'security']),
    ...['## 13. Scope', table(['In the first version', 'Later', 'Not included, and why'], ['FEAT-01', '', ''])],
    ...['## 14. Assumptions, risks and dependencies', 'Not applicable: none were named.'],
    ...[
      '## 15. Forward traceability',
      table(['Objective', 'Feature', 'Journey', 'Requirement'], ['OBJ-02', 'FEAT-01', '', '']),
    ],
    ...['## 16. Open questions', 'The open questions of this document are records of their own.'],
  ]
    .join('\n\n')
    .concat('\n'),
};
export const CHUNKS = Object.keys(TEXTS);

/** The whole answer of an assistant. */
export const answerOf = (text, questions = []) =>
  `=== SIA TEXT ===\n${text}=== SIA QUESTIONS ===\n${typeof questions === 'string' ? questions : JSON.stringify(questions)}\n=== SIA END ===`;

/**
 * SDC with the answers of STAFFDESK in the active run RUN-001, and these chunks drafted. given: as for visionOf.
 */
export async function draftsOf(t, { drafted = [], ...given } = {}) {
  const place = await visionOf(t, given);
  const { put, prompt, readChunk, putChunk, check, everything, runs, person, change, database } = place;
  assert.equal((await put(STAFFDESK)).status, 200);

  /** What the page sends when somebody saves the text of a chunk whose prompt was made now. more: what differs. */
  const chunkForm = async (chunk, more = {}, where = {}) => {
    const [page, asked] = [await readChunk(chunk, where), more.made_from ? undefined : await prompt(where, chunk)];
    assert.equal(asked?.status ?? 200, 200, JSON.stringify(asked?.body));
    const { seen } = page.body.data;
    return {
      as: 'update',
      seen,
      text: TEXTS[chunk],
      made_from: asked?.body.data.made_from,
      open_questions: [],
      ...more,
    };
  };
  /** Drafts one chunk. Has to work. Gives the answer. */
  const draft = async (chunk, more, where = {}) => {
    const { status, body } = await putChunk(chunk, await chunkForm(chunk, more, where), where);
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
  const statuses = async (where) => (await place.open(where)).data.document.chunks.map(({ status }) => status);
  /** The codes of the chunks that need regeneration, with the reason of each. */
  const outdated = async (where) =>
    Object.fromEntries(
      (await place.open(where)).data.document.chunks
        .filter(({ status }) => status === 'needs_regeneration')
        .map(({ code, reason }) => [code, reason]),
    );
  /** The checks of a text, in lists: { blocking, warning, passed }. Reading changes nothing. */
  const checks = async (chunk, text, { kind = 'text', made_from, ...where } = {}) => {
    const marks = made_from ?? (await prompt(where, chunk)).body.data.made_from;
    const before = everything();
    const { status, body } = await check(text, { kind, name: chunk, made_from: marks, ...where });
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual(everything(), before);
    const lists = Object.groupBy(body.data.checks, ({ result }) => result);
    const textsOf = (result) => (lists[result] ?? []).map((one) => one.text);
    // Blocking first, then warnings.
    const order = body.data.checks.map(({ result }) => ['blocking', 'warning', 'passed'].indexOf(result));
    assert.deepEqual(order, order.toSorted());
    assert.equal(body.can.save.ok, !lists.blocking);
    return { ...body.data, blocking: textsOf('blocking'), warning: textsOf('warning'), passed: textsOf('passed') };
  };
  /** Sets a status as 10_review will do it. No page can yet. */
  const setStatus = (chunk, status, { run = 'RUN-001', reason } = {}) => {
    const document = 'SDC-VISION-001';
    const { version } = runs.readChunk('SDC', run, document, chunk);
    const who = status === 'needs_regeneration' ? null : person(2);
    runs.change((transaction) =>
      runs.setStatus(transaction, who, 'SDC', { run, document, chunk, status, reason, version }),
    );
  };
  /** Replaces the saved text of a chunk without any rule, as a later template would find it. */
  const breakText = (chunk, text) =>
    change((transaction) =>
      transaction.run(
        'UPDATE chunk_text SET text = ? WHERE chunk_id = (SELECT id FROM document_chunk WHERE code = ? LIMIT 1)',
        [text, chunk],
      ),
    );
  const questionRows = () => database.all('SELECT * FROM open_question ORDER BY id').map((row) => ({ ...row }));
  for (const chunk of drafted) await draft(chunk);
  const own = { chunkForm, draft, statuses, outdated, checks, setStatus, breakText, questionRows };
  return { ...place, ...own };
}
