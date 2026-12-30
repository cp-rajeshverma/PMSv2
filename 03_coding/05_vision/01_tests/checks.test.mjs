// The checks of a draft (BR-VIS-07): what blocks, what only warns, and what is right. Through the API, as the page asks.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  answerOf,
  CHUNKS,
  draftsOf,
  FEATURE_ROWS,
  GOAL_ROWS,
  goalsText,
  TEXTS,
  USER_ROWS,
  usersText,
} from './drafting.mjs';
import { answersOf, example, formOf, row, STAFFDESK } from './place.mjs';

const QUESTION = {
  ...{ section: '5', question: 'By when should there be no more paper registers?', why: 'The goal has no date.' },
  recommended: 'With the first version, in March.',
};
const SECTIONS_OF_B = 'All 3 sections are there, in the right order.';
const EACH_GOAL = 'Each goal has its own id.';
const FINE = { blocking: [], warning: [] };
const only = ({ blocking, warning }) => ({ blocking, warning });
const blocks = (...blocking) => ({ blocking, warning: [] });
const warns = (...warning) => ({ blocking: [], warning });

test('BR-VIS-07: a good answer gives exactly the check of the contract, with its text and its questions', async (t) => {
  const { checks, prompt, save } = await draftsOf(t);
  const { made_from } = (await prompt({}, 'B')).body.data;
  await save({ answers: STAFFDESK.answers.map((one) => (one.id === 'Q09' ? { ...one, text: 'New' } : one)) });
  const wanted = example('checkAnswer');
  const {
    text,
    questions,
    checks: list,
  } = await checks('B', answerOf(TEXTS.B, [QUESTION]), {
    ...{ kind: 'answer', made_from },
  });
  assert.deepEqual({ text, questions, checks: list }, wanted.data);
});

test('BR-VIS-07: the right text of every chunk passes, pasted and corrected by hand, with one line for each kind of check', async (t) => {
  const { checks } = await draftsOf(t, { drafted: ['B', 'C'] });
  const passed = {
    A: ['All 4 sections are there, in the right order.'],
    B: [SECTIONS_OF_B, EACH_GOAL],
    C: [
      ...['All 2 sections are there, in the right order.', 'Each user has its own id.', 'Each feature has its own id.'],
      'Everything that is named by its id exists.',
    ],
    D: ['Section 10 is there.', 'All 5 volumes and their five years are as typed.'],
    E: [
      ...['All 6 sections are there, in the right order.', 'Each technical given has its own id.'],
      'Everything that is named by its id exists.',
    ],
  };
  for (const chunk of CHUNKS)
    for (const [kind, content] of [
      ['text', TEXTS[chunk]],
      ['answer', answerOf(TEXTS[chunk])],
    ]) {
      const found = await checks(chunk, content, { kind });
      assert.deepEqual(
        [only(found), found.passed, found.text],
        [FINE, passed[chunk], TEXTS[chunk]],
        `${chunk} ${kind}`,
      );
    }
});

test('RULE-VIS-14: an answer to a chunk without its beginning, middle or end, or with one of them twice, is refused', async (t) => {
  const { checks } = await draftsOf(t);
  const whole = answerOf(TEXTS.B, [QUESTION]);
  const [begin, middle, end] = ['=== SIA TEXT ===', '=== SIA QUESTIONS ===', '=== SIA END ==='];
  for (const [name, content] of Object.entries({
    'only a word': 'x',
    'without the end': whole.replace(end, ''),
    'cut in the end': whole.slice(0, -1),
    'without the beginning': whole.replace(begin, ''),
    'without the middle': whole.replace(middle, ''),
    'the text alone': TEXTS.B,
    'in another order': whole.replace(begin, 'x').replace(middle, begin).replace('x', middle),
    'the end twice': `${whole}\n${end}`,
    'two answers': `${whole}\n${whole}`,
    'only spaces': ' \n ',
  })) {
    const found = await checks('B', content, { kind: 'answer' });
    const { blocking, checks: list, text, questions } = found;
    assert.deepEqual({ data: { text, checks: list, questions } }, { data: example('checkAnswer-blocking').data }, name);
    assert.equal(blocking.length, 1);
  }
  // The assistant's page was copied: its headings are only larger letters there.
  const page = TEXTS.B.replaceAll('## ', '');
  const [text] = (await checks('B', page, { kind: 'answer' })).blocking;
  assert.match(
    text,
    /^The answer is not complete\..* The headings have no "#", so the page of the assistant was copied/,
  );
});

test('RULE-VIS-14: what stands around the answer does not count, and frames around its parts neither', async (t) => {
  const { checks } = await draftsOf(t);
  const whole = answerOf(TEXTS.B, [QUESTION]);
  for (const [name, content] of Object.entries({
    'in a code block': `\`\`\`markdown\n${whole}\n\`\`\``,
    'with polite sentences': `Sure! Here it is:\n\n${whole}\nTell me more.`,
    'with line breaks of Windows': whole.replaceAll('\n', '\r\n'),
    'with spaces around the dividing lines': whole
      .replaceAll('\n=== SIA', '\n \t=== SIA')
      .replace('TEXT ===', 'TEXT ===  '),
    'with hidden characters': `\ufeff${whole.replace('=== SIA QUESTIONS', '\u200b=== SIA QUESTIONS').replace('Must', 'Mu\u00adst')}`,
    'with empty lines around the text': whole
      .replace('=== SIA TEXT ===\n', '=== SIA TEXT ===\n\n \n')
      .replace('\n=== SIA Q', '\n\n\n=== SIA Q'),
    'with a frame around each part': answerOf(
      `\`\`\`markdown\n${TEXTS.B}\`\`\`\n`,
      `\`\`\`json\n${JSON.stringify([QUESTION])}\n\`\`\``,
    ),
  })) {
    const found = await checks('B', content, { kind: 'answer' });
    assert.deepEqual([found.text, found.questions, only(found)], [TEXTS.B, [QUESTION], FINE], name);
  }
});

test('RULE-VIS-11, RULE-VIS-12: of more than four questions four count, one without a section of the chunk gets its first, and unreadable ones only warn', async (t) => {
  const { checks } = await draftsOf(t);
  const read = (questions) => checks('B', answerOf(TEXTS.B, questions), { kind: 'answer' });
  const six = await read(
    Array.from({ length: 6 }, (_, index) => ({ ...QUESTION, question: `Question ${index + 1}?` })),
  );
  assert.deepEqual(only(six), warns('The answer has 6 questions. Only the first 4 count.'));
  assert.deepEqual(
    six.questions.map(({ question }) => question),
    [1, 2, 3, 4].map((number) => `Question ${number}?`),
  );
  const placed = await read(
    [['§6', 7, '12', 'Market', undefined].map((section) => ({ ...QUESTION, section }))].flat().slice(0, 4),
  );
  assert.deepEqual(
    placed.questions.map(({ section }) => section),
    ['6', '7', '5', '5'],
  );
  for (const questions of ['None', '[{"section": "5", }]', '[{}]', '[{"question": "..."}]', '{}']) {
    const found = await read(questions);
    assert.deepEqual([found.text, found.questions], [TEXTS.B, []], questions);
    assert.deepEqual(
      only(found),
      warns('The questions could not be read. Copy the answer again, or ask the assistant to repeat it.'),
    );
  }
});

test('RULE-VIS-15: a chunk has exactly its own sections, each once, in order and with its title', async (t) => {
  const { checks } = await draftsOf(t);
  const [five, six, seven] = TEXTS.B.split(/^(?=## )/m);
  const market = seven.trimEnd();
  for (const [text, ...wanted] of [
    [`${five}${seven}`, 'Section 6 is missing. Add the heading and its text.'],
    [five, 'Sections 6 and 7 are missing. Add the heading and its text.'],
    [`${five}${six}${seven}${six}`, 'Section 6 is there twice. Keep only one.'],
    [`${five}${seven}\n${six}`, 'The sections are in another order. They have to be 5, 6 and 7.'],
    [`${TEXTS.B}\n## 8. Users\n\nEmployees\n`, 'Section 8 belongs to chunk C. Take it out here.'],
    [
      `${TEXTS.B}\n## 11. X\n\nx\n\n## 12. Y\n\ny\n\n## 1. Z\n\nz\n`,
      'Sections 11 and 12 belong to chunk E. Take it out here.',
      'Section 1 belongs to chunk A. Take it out here.',
    ],
    [`${TEXTS.B}\n## Summary\n\nx\n`, '"Summary" is no section of the vision. A part of a section has three "#".'],
    [`${TEXTS.B}\n## 17. More\n\nx\n`, '"17. More" is no section of the vision. A part of a section has three "#".'],
    [
      TEXTS.B.replace('7. Market', '7. Markets and more'),
      'Section 7 is called "Markets and more". It has to be "Market".',
    ],
    [TEXTS.B.replace('## 7.', '# 7.'), 'The heading of a section has one "#". It needs two.'],
    [
      TEXTS.B.replaceAll('## ', ''),
      'The headings have no "#", so the page of the assistant was copied and not its code block. Copy it again with the copy button of the code block.',
    ],
    [`${five}${six}## 7. Market\n`, 'Section 7 has no text. Write it, or "Not applicable:" with the reason.'],
    [
      `${five}## 6. Products and services\n\n### Part\n\n| | |\n\n${market}\n`,
      'Section 6 has no text. Write it, or "Not applicable:" with the reason.',
    ],
  ]) {
    const found = await checks('B', text);
    assert.deepEqual([...found.blocking].sort(), [...wanted].sort(), wanted[0]);
    // The text comes back, so a person can correct it.
    assert.equal(found.text, `${text.trimEnd()}\n`);
  }
  for (const same of [
    TEXTS.B.replace('## 7. Market', '##  7  MARKET '),
    TEXTS.B.replace('## 6. Products', '## 6.   Products'),
    `${TEXTS.B}\n### More\n\nA part of section 7.\n`,
  ])
    assert.deepEqual(only(await checks('B', same)), FINE, same);
  assert.deepEqual(
    only(await checks('B', `Here is it:\n\n${TEXTS.B}`)),
    warns('There is text before the first section. Take it out if it does not belong to the document.'),
  );
});

test('RULE-VIS-15: a text of more than 60,000 characters, or with a dividing line in it, is blocked', async (t) => {
  const { checks } = await draftsOf(t);
  const filled = (length) => `${TEXTS.B}${'x'.repeat(length - TEXTS.B.length - 1)}\n`;
  // The line break at the end is of SIA, and does not count.
  assert.deepEqual(only(await checks('B', filled(60_001))), FINE);
  assert.deepEqual(
    only(await checks('B', filled(60_002))),
    blocks('The text has 60,001 characters. It can have up to 60,000.'),
  );
  assert.deepEqual(
    only(await checks('B', `${TEXTS.B}\n === SIA END === \n`)),
    blocks('The line "=== SIA END ===" does not belong into the text. Take it out.'),
  );
});

test('RULE-VIS-16: each cell of both tables has to be as typed or calculated, and the check names what differs', async (t) => {
  const { checks } = await draftsOf(t);
  const find = async (from, to) => {
    assert.ok(TEXTS.D.includes(from), from);
    return only(
      await checks(
        'D',
        TEXTS.D.replace(from, () => to),
      ),
    );
  };
  for (const [from, to, ...wanted] of [
    ['HR | 330 |', 'HR | 331 |', 'VOL-01, Normal in section 10.1: the draft says "331", and 330 was typed.'],
    ['| 60 | 200 |', '| 60 | |', 'VOL-02, Busiest in section 10.1: the draft says nothing, and 200 was typed.'],
    [
      '| 330 | | |',
      '| 330 | – | 0 |',
      'VOL-01, Busiest in section 10.1: the draft says "–", and nothing was typed.',
      'VOL-01, When is it busiest in section 10.1: the draft says "0", and nothing was typed.',
    ],
    ['| 330 | | |', '| 330 | 0 | |', 'VOL-01, Busiest in section 10.1: the draft says "0", and nothing was typed.'],
    [
      'Mondays',
      'Sundays',
      'VOL-05, When is it busiest in section 10.1: the draft says "Sundays", and "Mondays" was typed.',
    ],
    [
      '| Payslips |',
      '| Pay \\| slips |',
      'VOL-07, Who or which in section 10.1: the draft says "Pay | slips", and "Payslips" was typed.',
    ],
    ['| 330 | 380 |', '| 330 | 379 |', 'VOL-01, Year 2 in section 10.2: the draft says "379", and 380 was calculated.'],
    [
      '| 330 | 380 |',
      '| 330 | 38,0 |',
      'VOL-01, Year 2 in section 10.2: the draft says "38,0", and 380 was calculated.',
    ],
    [
      '| 330 | 380 |',
      '| 330 | 380.0 |',
      'VOL-01, Year 2 in section 10.2: the draft says "380.0", and 380 was calculated.',
    ],
    ['Growth: 15%', 'Growth: 20%', 'The growth in section 10.2: the draft says 20%, and 15% was typed.'],
    [
      '| VOL-06 | Actions in a week | Leave requests | 60 | 150 | Before holidays |\n',
      '',
      'VOL-06 is missing in the table of section 10.1.',
    ],
    [
      '| VOL-06 | Actions in a week | 60 | 69 | 79 | 91 | 105 |\n',
      '| VOL-09 | Actions in a week | 60 | 69 | 79 | 91 | 105 |\n',
      '"VOL-09" in section 10.2 is not in the volume table. Take it out.',
      'VOL-06 is missing in the table of section 10.2.',
    ],
    [
      '| VOL-02 | Users at the same time | 60 |',
      '| VOL-01 | Users at the same time | 60 |',
      'VOL-01 is there twice in section 10.2.',
      'VOL-02 is missing in the table of section 10.2.',
    ],
    ['| 330 | | |', '| 330 | |', 'VOL-01 in section 10.1 has 5 cells and not 6. Write "\\|" for a "|" inside a text.'],
    [
      '| Normal | Busiest |',
      '| Busiest | Normal |',
      'The table in section 10.1 has other columns. It needs the columns Id, What, Who or which, Normal, Busiest, When is it busiest.',
    ],
    [
      '### 10.1 First year',
      '### First year',
      'Section 10.1 is missing. Write its heading and its table as in the template.',
    ],
    ['### 10.3 Notes', '### 10.2 Notes', 'Section 10.2 is there twice.'],
    [
      '### 10.3 Notes',
      '| Id | What |\n| --- | --- |\n| VOL-01 | 999 |\n\n### 10.3 Notes',
      'Section 10.2 has more than one table. Keep only the one that SIA gave.',
    ],
  ]) {
    const { blocking, warning } = await find(from, to);
    const wrong = wanted.filter((text) => !blocking.includes(text));
    assert.deepEqual([wrong, warning], [[], []], `${to}: ${blocking.join('\n')}`);
    if (!wanted[0].includes('twice')) assert.equal(blocking.length, wanted.length, blocking.join('\n'));
  }
  // The same rows in another order say the same.
  const [first, second] = [/^\| VOL-01.*HR \| 330.*\n/m, /^\| VOL-02.*200.*\n/m].map((one) => one.exec(TEXTS.D)[0]);
  assert.deepEqual(await find(`${first}${second}`, `${second}${first}`), FINE);
});

test('RULE-VIS-16: another growth is found however its line is written, and the figure with the sign counts', async (t) => {
  const { checks } = await draftsOf(t);
  const line = (text) => TEXTS.D.replace('Growth: 15% a year.', text);
  for (const text of [
    ...['Growth: 20% a year.', '**Growth: 20% a year.**', '**Growth:** 20% a year.', '- Growth: 20 % a year.'],
    ...['> Growth: 20% a year', 'GROWTH in 5 years: 20%', 'Growth: 20 percent'],
  ])
    assert.deepEqual(
      only(await checks('D', line(text))),
      blocks('The growth in section 10.2: the draft says 20%, and 15% was typed.'),
      text,
    );
  for (const text of ['**Growth:** 15% a year.', 'Growth in 5 years: 15%', 'Growth: as typed'])
    assert.deepEqual(only(await checks('D', line(text))), FINE, text);
});

test('RULE-VIS-15, RULE-VIS-16: a code block is text and nothing else, and has to have an end', async (t) => {
  const { checks } = await draftsOf(t);
  const block = '```sh\n# a comment\n## 5. Objectives\n| a |\n```';
  assert.deepEqual(only(await checks('B', `${TEXTS.B}\n${block}\n`)), FINE);
  assert.deepEqual(only(await checks('B', `${TEXTS.B}\n~~~\n\`\`\`\n# a\n~~~\n`)), FINE);
  assert.deepEqual(only(await checks('B', TEXTS.B.replace('## 5. Objectives', '## 5. Objectives ##'))), FINE);
  assert.deepEqual(
    only(await checks('B', `${TEXTS.B}\n\`\`\`\nopen\n`)),
    blocks('A code block has no end. Close it with a line of its own that has ```, or take its first line out.'),
  );
  // Readers show such a table as code, so it is none.
  const hidden = TEXTS.D.replace(/(### 10\.1 First year\n\n)((?:\|.*\n)+)/, '$1```\n$2```\n');
  assert.notEqual(hidden, TEXTS.D);
  assert.match((await checks('D', hidden)).blocking[0], /^Section 10\.1 has no table that can be read\./);
});

test('RULE-VIS-14, S07-1: no answer keeps the server busy, whatever is repeated in it', async (t) => {
  const { check, prompt } = await draftsOf(t);
  const { made_from } = (await prompt({}, 'B')).body.data;
  const filled = (text) => text.repeat(Math.ceil(190_000 / text.length)).slice(0, 190_000);
  const contents = [
    ...[' ', '§ ', '§', '0'].map((text) => answerOf(TEXTS.B, [{ ...QUESTION, section: `${filled(text)}x` }])),
    ...[' ', '|', '| ', '# ', '## 5 ', '```\n', '~~~\n', 'OBJ-1 ', 'OBJ-', 'GPT-4.', 'Growth 1', ' #', '\\|'].map(
      (text) => answerOf(`${TEXTS.B}${filled(text)}\n`),
    ),
  ];
  for (const content of contents) {
    const start = performance.now();
    const { status } = await check(content, { name: 'B', made_from });
    // Far above what it needs, and far below what a pattern with two repetitions side by side took: 12 seconds.
    assert.ok(performance.now() - start < 3000, content.slice(-250, -230));
    assert.equal(status, 200);
  }
});

test('RULE-VIS-16: another value in any single cell of the two tables is found, and only there', async (t) => {
  const { checks } = await draftsOf(t);
  const lines = TEXTS.D.split('\n');
  let count = 0;
  for (const [index, line] of lines.entries()) {
    if (!line.startsWith('| VOL-')) continue;
    const cells = line.split('|');
    // The id is the first cell. Without it the row is another one, which has its own message.
    for (let place = 2; place < cells.length - 1; place += 1) {
      const text = lines.with(index, cells.with(place, ' 7 ').join('|')).join('\n');
      const { blocking } = await checks('D', text);
      assert.equal(blocking.length, 1, text);
      assert.ok(blocking[0].startsWith(`${cells[1].trim()}, `), blocking[0]);
      count += 1;
    }
  }
  assert.equal(count, 5 * 5 + 5 * 6);
});

test('RULE-VIS-16: signs between thousands make no difference, and a text with "|" or "\\\\" is compared as it was typed', async (t) => {
  const { checks, save, prompt } = await draftsOf(t);
  const rows = [
    row('VOL-01', 'Users | guests', { who: 'C:\\', normal: 1000, busiest: 1_234_567, when: 'a \\| b' }),
    row('VOL-02', 'Nothing yet'),
  ];
  await save({ volumes: rows, growth: 0 });
  const { text: asked } = (await prompt({}, 'D')).body.data;
  const given = asked.slice(asked.indexOf('## 10. Volumes'), asked.indexOf('<Seasons')).concat('None\n');
  assert.ok(given.includes('| VOL-01 | Users \\| guests | C:\\\\ | 1000 | 1234567 | a \\\\\\| b |'));
  const said = await checks('D', given);
  assert.deepEqual([only(said), said.passed.at(-1)], [FINE, 'The volume and its five years are as typed.']);
  for (const figure of ['1,000', '1 000', '1.000', '1\u00a0000', '1’000'])
    assert.deepEqual(only(await checks('D', given.replaceAll(' 1000 ', ` ${figure} `))), FINE, figure);
  for (const figure of ['1,234,567', '1 234 567', '1.234.567', '12,34,567'])
    assert.deepEqual(only(await checks('D', given.replace('1234567', figure))), FINE, figure);
  for (const figure of ['1,234.567', '1234,567', '1,2345,67', '1234568'])
    assert.equal((await checks('D', given.replace('1234567', figure))).blocking.length, 1, figure);
  // A line that is not protected ends the cell, so the row has one cell more.
  const [text] = (await checks('D', given.replace('Users \\| guests', 'Users | guests'))).blocking;
  assert.match(text, /^VOL-01 in section 10\.1 has 7 cells and not 6\./);
});

test('RULE-VIS-16: a long text is shown from the place where it differs', async (t) => {
  const { checks, save, prompt } = await draftsOf(t);
  const long = 'a word '.repeat(25);
  await save({ volumes: [row('VOL-01', `${long}and the end`, { normal: 1 })] });
  const { text } = (await prompt({}, 'D')).body.data;
  const given = text.slice(text.indexOf('## 10. Volumes'), text.indexOf('<Seasons')).concat('None\n');
  const { blocking } = await checks('D', given.replace('and the end', 'and no end'));
  assert.match(
    blocking[0],
    /^VOL-01, What in section 10\.1: the draft says "….{10,30} and no end", and "….{10,30} and the end" was typed\.$/,
  );
});

test('RULE-VIS-16: without any figure the draft says so, and has no table', async (t) => {
  const { checks, save } = await draftsOf(t);
  const answers = [...STAFFDESK.answers, ...answersOf({ Q13: 'About 300' })];
  await save({ volumes: STAFFDESK.volumes.map((one) => ({ ...one, normal: null, busiest: null })), answers });
  const none =
    '## 10. Volumes and growth\n\n### 10.1 First year\n\nNo figures were given.\n\n### 10.2 Five years\n\nGrowth: 15% a year.\n\nNo figures were given.\n';
  const found = await checks('D', none);
  assert.deepEqual([only(found), found.passed.at(-1)], [FINE, 'No figures were given, and the draft says so.']);
  const invented = await checks('D', TEXTS.D);
  assert.deepEqual(
    only(invented),
    blocks(
      ...['10.1', '10.2'].map((section) => `Section ${section} has to say "No figures were given.", without a table.`),
    ),
  );
  // Only a busiest figure: it has no five years.
  await save({ volumes: [row('VOL-01', 'Users', { busiest: 7 })] });
  const busiest = none.replace(
    'No figures were given.',
    '| Id | What | Who or which | Normal | Busiest | When is it busiest |\n|---|---|---|---|---|---|\n| VOL-01 | Users | | | 7 | |',
  );
  assert.deepEqual(only(await checks('D', busiest)), FINE);
});

test('RULE-VIS-16: when everything differs the check names the first ones and how many more there are', async (t) => {
  const { checks } = await draftsOf(t);
  const { blocking } = await checks('D', TEXTS.D.replaceAll(/(?<=\|) \d+ (?=\|)/g, ' 7 '));
  assert.equal(blocking.length, 13);
  assert.match(blocking.at(-1), /^There are \d+ more differences in the tables\.$/);
});

test('RULE-VIS-18: goals, users, features and technical givens have each id once, and in its form', async (t) => {
  const { checks } = await draftsOf(t, { drafted: ['B', 'C'] });
  const [first, second] = GOAL_ROWS;
  const other = (id) => [id, ...second.slice(1)];
  for (const [chunk, text, ...wanted] of [
    ['B', goalsText(first, other('OBJ-01')), 'OBJ-01 is there twice in section 5. Each goal needs its own id.'],
    ['B', goalsText(first, other('Goal 2')), '"Goal 2" in section 5 is no id of a goal. It has to look like OBJ-01.'],
    ['B', goalsText(first, other('OBJ-2')), '"OBJ-2" in section 5 is no id of a goal. It has to look like OBJ-01.'],
    [
      'B',
      goalsText(first, other('**OBJ-02**')),
      '"**OBJ-02**" in section 5 is no id of a goal. It has to look like OBJ-01.',
    ],
    ['B', goalsText(first, other('')), '"" in section 5 is no id of a goal. It has to look like OBJ-01.'],
    [
      'C',
      usersText({ users: [...USER_ROWS, ...USER_ROWS] }),
      'PER-01 is there twice in section 8.1. Each user needs its own id.',
    ],
    [
      'C',
      usersText({ features: [...FEATURE_ROWS, ...FEATURE_ROWS] }),
      'FEAT-01 is there twice in section 9. Each feature needs its own id.',
    ],
    [
      'E',
      TEXTS.E.replace('TG-01', 'T1'),
      '"T1" in section 12.2 is no id of a technical given. It has to look like TG-01.',
    ],
  ])
    assert.deepEqual(only(await checks(chunk, text)), blocks(...wanted), wanted[0]);
  assert.deepEqual(only(await checks('B', goalsText(first, other('OBJ-100')))), FINE);
});

test('BR-VIS-11, RULE-VIS-18: a table that stage 1 needs has to be there, with its columns and rows', async (t) => {
  const { checks } = await draftsOf(t, { drafted: ['B', 'C'] });
  const needs = 'It needs the columns Id, Objective, How it is measured, Target, Priority.';
  for (const [text, wanted] of [
    [TEXTS.B.replace(/^\|.*\n/gm, 'Faster.\n'), `Section 5 has no table that can be read. ${needs}`],
    [TEXTS.B.replace(/^\| --- .*\n/m, ''), `Section 5 has no table that can be read. ${needs}`],
    [
      TEXTS.B.replace('| Target | Priority |', '| Goal | Priority |'),
      `The table in section 5 has other columns. ${needs}`,
    ],
    [goalsText(), 'The table in section 5 has no row.'],
    [
      goalsText([...GOAL_ROWS[0].slice(0, 4)]),
      'Row 1 (OBJ-01) of the table in section 5 has 4 cells and not 5. Write "\\|" for a "|" inside a text.',
    ],
    [
      goalsText(GOAL_ROWS[0], ['OBJ-02', 'a | b', 'x', 'x', 'x']),
      'Row 2 (OBJ-02) of the table in section 5 has 6 cells and not 5. Write "\\|" for a "|" inside a text.',
    ],
  ])
    assert.deepEqual(only(await checks('B', text)), blocks(wanted), wanted);
  // A row after an empty line belongs to no table, and neither does a second table. Stage 1 would miss both.
  const apart = (first) =>
    `Section 5 has a row or a table apart from its table (${first}). Put all rows into one table, without an empty line between them.`;
  const two = goalsText(...GOAL_ROWS);
  for (const [text, first] of [
    [two.replace('| OBJ-02', '\n| OBJ-02'), 'OBJ-02'],
    [two.replace('| OBJ-02', '\nAnd also:\n\n| Id | Objective |\n| --- | --- |\n| OBJ-02'), 'Id'],
    [two.replace('## 5. Objectives', '## 5. Objectives\n\n| OBJ-09 | Lost |\n'), 'OBJ-09'],
  ])
    assert.ok((await checks('B', text)).blocking.includes(apart(first)), first);
  assert.deepEqual(only(await checks('B', two.replace('## 6. ', '### Notes\n\n| a |\n| --- |\n\n## 6. '))), FINE);
  for (const same of [
    TEXTS.B.replace('| Target | Priority |', '| target | PRIORITY |'),
    TEXTS.B.replace(/^\| --- .*$/m, '|:-|:-:|-:|---|---|'),
    TEXTS.B.replace(/ \|$/gm, ' | '),
    goalsText(GOAL_ROWS[0], ['OBJ-02', 'a \\| b', 'C:\\\\', 'x', 'x']),
  ])
    assert.deepEqual(only(await checks('B', same)), FINE, same);
  const users = await checks('C', TEXTS.C.replace('### 8.1 Kinds of users', '### Kinds of users'));
  assert.deepEqual(users.blocking, ['Section 8.1 is missing. Write its heading and its table as in the template.']);
});

test('RULE-VIS-18: technical givens can be missing, when the text says so', async (t) => {
  const { checks } = await draftsOf(t, { drafted: ['B', 'C'] });
  const from = TEXTS.E.indexOf('| Id | Statement');
  const without = (line) => `${TEXTS.E.slice(0, from)}${line}\n\n${TEXTS.E.slice(TEXTS.E.indexOf('## 13.'))}`;
  for (const line of [
    'Not applicable: no technology was named.',
    'Not stated',
    '*Not applicable:* none.',
    '- not stated.',
  ]) {
    const found = await checks('E', without(line));
    assert.deepEqual([only(found), found.passed.includes('No technical given is named.')], [FINE, true], line);
  }
  const needs = 'Section 12.2 has no table that can be read. It needs the columns Id, Statement, Area.';
  assert.deepEqual((await checks('E', without('Our cloud.'))).blocking, [needs]);
  assert.deepEqual((await checks('E', without('It is not stated.'))).blocking, [needs]);
  // Section 12 as a whole does not apply.
  const whole = TEXTS.E.replace(/## 12\..*?(?=## 13\.)/s, '## 12. Constraints and givens\n\nNot applicable: none.\n\n');
  assert.deepEqual(only(await checks('E', whole)), FINE);
  const part = TEXTS.E.replace(/### 12\.2.*?(?=## 13\.)/s, '');
  assert.deepEqual((await checks('E', part)).blocking, [
    'Section 12.2 is missing. Write its heading and its table as in the template.',
  ]);
});

test('RULE-VIS-18: C and E name only ids that exist, wherever they stand', async (t) => {
  const { checks } = await draftsOf(t, { drafted: ['B', 'C'] });
  const feature = (users, goals) => [...FEATURE_ROWS[0].slice(0, 3), users, goals, ...FEATURE_ROWS[0].slice(5)];
  for (const [chunk, text, ...wanted] of [
    [
      'C',
      usersText({ features: [feature('PER-01', 'OBJ-02, OBJ-07')] }),
      'OBJ-07 is no goal in chunk B. Correct the id, or add the goal there first.',
    ],
    [
      'C',
      usersText({ features: [feature('PER-01, PER-02', 'OBJ-1')] }),
      'OBJ-1 is no goal in chunk B. Correct the id, or add the goal there first.',
      'PER-02 is no user in the table of section 8.1. Correct the id, or add the user there first.',
    ],
    [
      'C',
      TEXTS.C.replace('| FEAT-01 | Uses |', '| FEAT-09 | Uses |'),
      'FEAT-09 is no feature in the table of section 9. Correct the id, or add the feature there first.',
    ],
    [
      'E',
      TEXTS.E.replace('| OBJ-02 | FEAT-01 |', '| OBJ-03 | FEAT-02 |'),
      'OBJ-03 is no goal in chunk B. Correct the id, or add the goal there first.',
      'FEAT-02 is no feature in chunk C. Correct the id, or add the feature there first.',
    ],
    [
      'E',
      TEXTS.E.replace('of their own.', 'of PER-05 and TG-02.'),
      'PER-05 is no user in chunk C. Correct the id, or add the user there first.',
      'TG-02 is no technical given in the table of section 12.2. Correct the id, or add the technical given there first.',
    ],
  ])
    assert.deepEqual(only(await checks(chunk, text)), blocks(...wanted), wanted[0]);
  // Small letters or another hyphen: nobody would find such an id later.
  for (const [name, wanted] of [
    ['obj-88', 'obj-88 is no goal in chunk B.'],
    ['Feat-01', 'Feat-01 is no feature in chunk C.'],
    ['OBJ\u201101', 'OBJ\u201101 is no goal in chunk B.'],
  ]) {
    const { blocking } = await checks('E', TEXTS.E.replace('of their own.', `of ${name}.`));
    assert.equal(blocking.length, 1, name);
    assert.ok(blocking[0].startsWith(wanted), blocking[0]);
  }
  assert.deepEqual(only(await checks('E', TEXTS.E.replace('of their own.', 'at 5 rupees per-100 pages.'))), FINE);
  // A part of a longer word is no id.
  assert.deepEqual(
    only(await checks('E', TEXTS.E.replace('of their own.', 'of SUPER-77, X-OBJ-77 and OBJ-77x.'))),
    FINE,
  );
});

test('RULE-VIS-18: a feature without a user or a goal is said, and can be saved', async (t) => {
  const { checks, draft } = await draftsOf(t, { drafted: ['B'] });
  const [id, name, words] = FEATURE_ROWS[0];
  const text = usersText({
    features: [
      ...FEATURE_ROWS,
      ['FEAT-02', name, words, '', 'OBJ-01', 'Must', 'Later'],
      ['FEAT-03', name, words, 'Not stated', '', 'Must', 'Later'],
    ],
  });
  assert.equal(id, 'FEAT-01');
  assert.deepEqual(only(await checks('C', text)), warns('FEAT-02 and FEAT-03 name no user.', 'FEAT-03 names no goal.'));
  assert.equal((await draft('C', { text })).data.status, 'draft');
});

test('RULE-VIS-17: an AI tool that is named warns and never blocks, and not when the answers use the word', async (t) => {
  const { checks, save, draft, addLater } = await draftsOf(t);
  const naming = (words) => `${TEXTS.A}\n${words}\n`;
  const said = async (words) => (await checks('A', naming(words))).warning;
  const warning = (names) => [`An AI tool is named: ${names}. Take it out if the document is not about it.`];
  for (const word of [
    ...[
      'ChatGPT',
      'GPT-4',
      'GPT-4o',
      'gpt 5',
      'Claude',
      'Copilot',
      'Gemini',
      'OpenAI',
      'Anthropic',
      'Llama',
      'Mistral',
    ],
    ...['language model', 'language models', 'LLM', 'LLMs', 'AI assistant', 'as an AI', 'CLAUDE'],
  ])
    assert.deepEqual(await said(`Written by ${word}.`), warning(`"${word}"`), word);
  for (const fine of ['Claudette', 'Geminis', 'copilots', 'GPT', 'Llamas', 'a language', 'has an AI', 'x-GPTs'])
    assert.deepEqual(await said(fine), [], fine);
  assert.deepEqual(await said('Claude, claude, GPT-4 and GPT-5'), warning('"claude" and "GPT-5"'));
  assert.equal((await draft('A', { text: naming('Claude') })).data.status, 'draft');
  const answers = STAFFDESK.answers.map((one) =>
    one.id === 'Q01' ? { ...one, text: 'A helper with GPT-4 in it.' } : one,
  );
  await save({ answers });
  await addLater(2, [{ section: '3', question: 'Which one?', answer: 'claude' }]);
  assert.deepEqual(await said('Claude, GPT-5 and Gemini'), warning('"Gemini"'));
});

test('BR-VIS-07: what is left from the template, what was assumed and what changed since is said', async (t) => {
  const { checks, prompt, draft, save, addLater } = await draftsOf(t, { drafted: ['B', 'C'] });
  assert.deepEqual(
    (await checks('B', TEXTS.B.replace('| Open |', '| <value and date, or Open> |').replace('internal use', '<name>')))
      .warning,
    ['Something from the template was not replaced: <value and date, or Open> and <name>.'],
  );
  assert.deepEqual((await checks('B', TEXTS.B.replace('| Open |', '| <b>Open</b> |'))).warning, []);
  assert.deepEqual((await checks('B', TEXTS.B.replace('Open', 'May (assumed)'))).warning, [
    'One thing is marked with "(assumed)". Read it with care.',
  ]);
  assert.deepEqual((await checks('B', TEXTS.B.replaceAll('only.', 'only (Assumed).'))).warning, [
    '2 things are marked with "(assumed)". Read them with care.',
  ]);
  const marks = {};
  for (const chunk of CHUNKS) ({ made_from: marks[chunk] } = (await prompt({}, chunk)).body.data);
  const since = (what) => `${what} changed since this prompt was made.`;
  await save({
    growth: 16,
    answers: STAFFDESK.answers
      .filter(({ id }) => id !== 'Q20')
      .map((one) => (one.id === 'Q12' ? { ...one, text: 'New' } : one)),
  });
  await addLater(2, [{ section: '9', question: 'On a phone?', answer: 'Yes.' }]);
  const other = ['OBJ-02', 'Less paper', 'x', 'Open', 'Must'];
  await draft('B', { text: goalsText(GOAL_ROWS[0], other) });
  await draft('C', { text: TEXTS.C.replace('| Employee |', '| Worker |') });
  const said = async (chunk) => (await checks(chunk, TEXTS[chunk], { made_from: marks[chunk] })).warning;
  assert.deepEqual(await said('A'), []);
  assert.deepEqual(await said('B'), []);
  assert.deepEqual(await said('C'), [
    since('The answers to Q12 and Q20'),
    since('What was answered later'),
    since('The goals in chunk B'),
  ]);
  assert.deepEqual(await said('E'), [
    since('The answers to Q12 and Q20'),
    since('The goals in chunk B'),
    since('The users in chunk C'),
  ]);
  // The volumes block by themselves when a figure differs, and here also the growth.
  const D = await checks('D', TEXTS.D, { made_from: marks.D });
  assert.deepEqual(D.warning, [since('The volumes')]);
  assert.ok(D.blocking.includes('The growth in section 10.2: the draft says 15%, and 16% was typed.'));
});

test('S05-6: script text in an answer is only text, and starts nothing', async (t) => {
  const { checks, draft, readChunk } = await draftsOf(t);
  const text = TEXTS.A.replace(
    'HR keeps',
    '<script>alert(1)</script><img src=x onerror=alert(1)> javascript:alert(1) HR keeps',
  );
  assert.deepEqual([(await checks('A', text)).text, only(await checks('A', text))], [text, FINE]);
  await draft('A', { text });
  assert.equal((await readChunk('A')).body.data.text, text);
});

test('RULE-VIS-13, RULE-VIS-01: a text cannot be checked while something that it needs is missing', async (t) => {
  const { check, refused, put, open } = await draftsOf(t);
  assert.deepEqual((await refused(() => check(TEXTS.C, { kind: 'text', name: 'C' }))).slice(0, 3), [
    ...[422, 'RULE-VIS-13', 'Chunk B has no text yet. Draft it first.'],
  ]);
  await put(formOf(await open(), { answers: STAFFDESK.answers.filter(({ id }) => id !== 'Q04') }));
  assert.deepEqual((await refused(() => check(TEXTS.A, { kind: 'text', name: 'A' }))).slice(0, 3), [
    ...[422, 'RULE-VIS-01', 'Answer Q04 first.'],
  ]);
});
