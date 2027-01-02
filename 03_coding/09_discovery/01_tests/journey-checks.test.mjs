// Every check of the plan and of a journey (RULE-DIS-27 to 32, RULE-DIS-38), and that a text is read as people and models write it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import library from '../../08_configuration/02_code/sia/server/library.json' with { type: 'json' };
import { checksOfJourney, checksOfPlan } from '../02_code/sia/server/journey-checks.mjs';
import { describedIn, idsIn, readJourney, readPlan } from '../02_code/sia/server/journey-texts.mjs';
import { JOURNEYS, journeyText, planText, SCREENS, SECOND, screenText } from './planning.mjs';

const [PLAN, JOURNEY] = library.templates.find(({ id }) => id === 'journeys').chunks;
const IN_FORCE = new Map([
  ['NT-0001', { kind: 'business' }],
  ['NT-0002', { kind: 'business' }],
  ['T-0001', { kind: 'technical' }],
]);
const USERS = new Map([
  ['PER-01', 'Employee'],
  ['PER-02', 'Manager'],
]);
const textsOf = (checks, result) => checks.filter((one) => one.result === result).map(({ text }) => text);
const NOTHING_SAVED = readPlan(null);

const ofPlan = (text, more = {}) => {
  const given = { text, chunk: PLAN, inForce: IN_FORCE, users: USERS, saved: NOTHING_SAVED, ...more };
  return checksOfPlan(given).checks;
};
const plan = (given) => ofPlan(planText(given));
const SAVED = readPlan(planText());
const ofJourney = (text, name = 'UJ-01', more = {}) => {
  const given = { text, chunk: JOURNEY, plan: SAVED, inForce: IN_FORCE, users: USERS, ...more };
  return checksOfJourney({ ...given, journey: given.plan.journeys.find(({ id }) => id === name) }).checks;
};
/** One wrong thing gives exactly this blocking problem. */
const only = (checks, wanted) => {
  const found = textsOf(checks, 'blocking');
  assert.equal(found.length, 1, found.join('\n') || `nothing, instead of ${wanted}`);
  assert.match(found[0], wanted);
};
const journeyRow = (index, change) => JOURNEYS.map((row, at) => (at === index ? change([...row]) : row));
const withCell = (index, cell, value) =>
  journeyRow(index, (row) => {
    row[cell] = value;
    return row;
  });

test('BR-DIS-09, RULE-DIS-29: a complete plan passes and says so', () => {
  assert.deepEqual(plan(), [
    { result: 'passed', text: 'Sections 1 to 3 are complete.' },
    { result: 'passed', text: 'All 2 confirmed business requirements are in a journey, or have a reason why not.' },
    { result: 'passed', text: 'All 3 screens are used by a journey.' },
  ]);
  const one = { journeys: [JOURNEYS[0]], screens: SCREENS.slice(0, 2), without: [['NT-0002', 'Happens on paper']] };
  assert.deepEqual(textsOf(plan(one), 'blocking'), []);
});

test('RULE-DIS-27: an id has its form and is there once, and every journey and screen has a name', () => {
  only(plan({ journeys: withCell(1, 0, 'UJ-1') }), /^"UJ-1" is no id of a journey\. It has to look like UJ-01\.$/);
  only(plan({ journeys: withCell(1, 0, 'UJ-01') }), /^UJ-01 is there twice\. Each journey needs its own id\.$/);
  only(plan({ journeys: withCell(1, 1, '') }), /^UJ-02 needs a name of up to 200 characters/);
  only(plan({ journeys: withCell(1, 1, 'x'.repeat(201)) }), /^UJ-02 needs a name/);
  only(plan({ screens: [...SCREENS, SCREENS[0]] }), /^SCR-01 is there twice\. Each screen needs its own id\.$/);
  only(plan({ screens: SCREENS.map((row, at) => (at === 2 ? [row[0], '–', row[2]] : row)) }), /^SCR-03 needs a name/);
});

test('RULE-DIS-27: a plan has at most 50 journeys and 100 screens', () => {
  const many = (count, form) => Array.from({ length: count }, (_, index) => form(String(index + 1).padStart(2, '0')));
  const screens = (count) => many(count, (n) => [`SCR-${n}`, `Screen ${n}`, 'x']);
  const all = screens(100)
    .map(([id]) => id)
    .join(', ');
  const rows = (count, used) => many(count, (n) => [`UJ-${n}`, `Journey ${n}`, 'PER-01', 'NT-0001, NT-0002', used]);
  assert.deepEqual(textsOf(plan({ journeys: rows(50, all), screens: screens(100) }), 'blocking'), []);
  only(
    plan({ journeys: rows(51, 'SCR-01'), screens: screens(1) }),
    /^The plan has 51 journeys\. It can have up to 50\.$/,
  );
  const more = `${all}, SCR-101`;
  only(
    plan({ journeys: rows(1, more), screens: screens(101) }),
    /^The plan has 101 screens\. It can have up to 100\.$/,
  );
});

test('RULE-DIS-28: a plan names only business requirements in force and users of the vision', () => {
  only(
    plan({ journeys: withCell(0, 3, 'NT-0001, NT-0009') }),
    /^NT-0009 is not confirmed, or not in force any more\. Take it out\.$/,
  );
  only(
    plan({ journeys: withCell(0, 3, 'NT-0001, T-0001') }),
    /^T-0001 is technical\. Journeys show only business requirements/,
  );
  only(plan({ journeys: withCell(0, 2, 'PER-09') }), /^PER-09 is no user of the vision\. Use an id that it has\.$/);
  only(plan({ journeys: withCell(0, 2, 'Everybody') }), /^UJ-01 names no user of the vision in the column "Who"\.$/);
  only(
    plan({ journeys: withCell(0, 3, 'NT-0001, leave') }),
    /^"leave" in the row of UJ-01 is no id of a requirement\.$/,
  );
  only(plan({ journeys: withCell(0, 3, 'NT-0001, NT-1') }), /^NT-1 is no id of a requirement\.$/);
});

test('BR-DIS-09, RULE-DIS-29: each business requirement is in a journey or in section 3 with a reason, and not in both', () => {
  const left = { journeys: [JOURNEYS[0]], screens: SCREENS.slice(0, 2) };
  only(plan(left), /^NT-0002 is in no journey\. Add it to one, or to section 3 with a reason\.$/);
  only(plan({ ...left, without: [['NT-0002', '–']] }), /^NT-0002 has no reason in section 3/);
  only(
    plan({ without: [['NT-0002', 'Later']] }),
    /^NT-0002 is in a journey and also in section 3\. Keep only one of both\.$/,
  );
  const twice = ['NT-0002', 'On paper'];
  only(plan({ ...left, without: [twice, twice] }), /^NT-0002 is there twice in section 3\. Keep only one\.$/);
});

test('RULE-DIS-29, RULE-DIS-31: a journey has a requirement and a screen, and each screen is in both tables', () => {
  const both = [withCell(0, 3, 'NT-0001, NT-0002')[0], withCell(1, 3, '')[1]];
  only(plan({ journeys: both }), /^UJ-02 names no requirement\.$/);
  only(
    plan({ journeys: [withCell(0, 4, 'SCR-01, SCR-02, SCR-03')[0], withCell(1, 4, '')[1]] }),
    /^UJ-02 names no screen\.$/,
  );
  only(
    plan({ screens: SCREENS.slice(0, 2) }),
    /^SCR-03 is not in section 2\. Add it there, or take it out of the journey\.$/,
  );
  only(
    plan({ screens: [...SCREENS, ['SCR-04', 'Nobody', 'x']] }),
    /^SCR-04 is in no journey\. Add it to one, or take it out of section 2\.$/,
  );
});

test('RULE-DIS-27: an id with another name than in the saved plan is a warning, and capital letters and spaces do not count', () => {
  const renamed = (name) => textsOf(ofPlan(planText({ journeys: withCell(0, 1, name) }), { saved: SAVED }), 'warning');
  assert.deepEqual(renamed('apply  for LEAVE'), []);
  assert.match(renamed('Get a payslip')[0], /^UJ-01 was called "Apply for leave" and is called "Get a payslip" now\./);
  const screens = SCREENS.map((row, at) => (at === 0 ? [row[0], 'Other', row[2]] : row));
  assert.match(
    textsOf(ofPlan(planText({ screens }), { saved: SAVED }), 'warning')[0],
    /^SCR-01 was called "My requests"/,
  );
});

test('RULE-DIS-38: sections, tables, dividing lines and length are checked as in every stage, and AI tool names are only a warning', () => {
  const text = planText();
  only(
    ofPlan(text.replace('## 2. Screens', '## 2. Pages')),
    /^Section 2 is called "Pages"\. It has to be "Screens"\.$/,
  );
  assert.match(
    textsOf(ofPlan(text.replace('## 2. Screens', '## 7. Other')), 'blocking').join('\n'),
    /is no section of the plan/,
  );
  only(ofPlan(text.replace('| Id | Screen |', '| No. | Screen |')), /^The table in section 2 has other columns/);
  only(ofPlan(`${text}\n=== SIA END ===\n`), /does not belong into the text/);
  only(ofPlan(`${text}\n${'x'.repeat(60_000)}`), /It can have up to 60,000\.$/);
  const named = ofPlan(text.replace('Ask for days off', 'Ask ChatGPT for days off (assumed)'));
  assert.deepEqual(textsOf(named, 'blocking'), []);
  assert.deepEqual(
    textsOf(named, 'warning').map((one) => one.slice(0, 20)),
    ['An AI tool is named:', 'One thing is marked '],
  );
  // An application that is about it may say so.
  const own = ofPlan(text.replace('Ask for days off', 'Ask ChatGPT'), { own: 'People ask ChatGPT for a text.' });
  assert.deepEqual(textsOf(own, 'warning'), []);
});

test('BR-DIS-09, BR-DIS-10: a complete journey passes, also one that only adds to a screen', () => {
  assert.deepEqual(ofJourney(journeyText()), [
    { result: 'passed', text: 'Sections 1 to 4 are complete.' },
    { result: 'passed', text: 'NT-0001 is named by a step.' },
    { result: 'passed', text: 'All 2 screens have a purpose and actions that lead somewhere.' },
  ]);
  assert.deepEqual(textsOf(ofJourney(SECOND, 'UJ-02'), 'blocking'), []);
  assert.deepEqual(textsOf(ofJourney(SECOND, 'UJ-02'), 'warning'), []);
});

test('RULE-DIS-28: the person is the one of the plan, and a name behind the id does no harm', () => {
  only(ofJourney(journeyText({ who: 'PER-02' })), /^The person is "PER-02"\. In the plan it is PER-01\.$/);
  assert.deepEqual(textsOf(ofJourney(journeyText({ who: 'PER-01 Employee' })), 'blocking'), []);
  const about = [
    ['Who', 'PER-01'],
    ['Wants to', 'x'],
    ['Begins when', ''],
    ['Ends when', 'y'],
  ];
  only(ofJourney(journeyText({ about })), /^Section 1 does not say "Begins when"/);
});

const steps = (...rows) => rows.map((row, index) => [String(index + 1), 'Does', 'Shows', ...row]);
const BOTH = steps(['SCR-01', 'NT-0001'], ['SCR-02', '']);
test('BR-DIS-09, RULE-DIS-30: each requirement is in a step, a step names no other one, and its screen is one of the journey', () => {
  only(
    ofJourney(journeyText({ steps: steps(['SCR-01', ''], ['SCR-02', '']) })),
    /^NT-0001 is in no step\. Name it in the step that serves it\.$/,
  );
  only(
    ofJourney(journeyText({ steps: steps(['SCR-01', 'NT-0001, NT-0002'], ['SCR-02', '']) })),
    /^NT-0002 is in a step, but the plan does not give it to UJ-01\.$/,
  );
  only(
    ofJourney(journeyText({ steps: steps(['SCR-01', 'NT-0001'], ['SCR-02', ''], ['SCR-03', '']) })),
    /^Step 3 is on "SCR-03"\. Write a screen of UJ-01 \(SCR-01 and SCR-02\), or "Background"\.$/,
  );
  only(ofJourney(journeyText({ steps: steps(['SCR-01', 'NT-0001'], ['SCR-02', ''], ['', '']) })), /^Step 3 is on ""\./);
  only(
    ofJourney(journeyText({ steps: steps(['SCR-01', 'NT-0001'], ['SCR-02', 'all']) })),
    /^"all" in step 2 is no id of a requirement\.$/,
  );
  assert.deepEqual(
    textsOf(ofJourney(journeyText({ steps: [...BOTH, ['3', '', 'Works', 'background', '']] })), 'blocking'),
    [],
  );
  const unused = textsOf(ofJourney(journeyText({ steps: steps(['SCR-01', 'NT-0001']) })), 'warning');
  assert.deepEqual(unused, ['SCR-02 is used by no step.']);
});

test('BR-DIS-10, RULE-DIS-31: each screen of this journey is described once, and one of another journey not again', () => {
  const screens = (...list) => ofJourney(journeyText({ screens: list }));
  const [one, two] = [screenText('SCR-01'), screenText('SCR-02')];
  only(screens(one), /^SCR-02 is not described in section 4\. UJ-01 is the first journey that uses it\.$/);
  only(screens(one, two, two), /^SCR-02 is there twice in section 4\. Keep only one\.$/);
  only(
    screens(one, two, screenText('SCR-03')),
    /^SCR-03 is no screen of UJ-01 in the plan\. Take it out of section 4\.$/,
  );
  only(
    screens(one, screenText('SCR-02', { name: 'In addition' })),
    /^SCR-02 is described here, because no earlier journey uses it/,
  );
  const again = ofJourney(SECOND.replace('SCR-01 In addition', 'SCR-01 My requests'), 'UJ-02');
  assert.deepEqual(textsOf(again, 'blocking'), []);
  assert.match(
    textsOf(again, 'warning')[0],
    /^SCR-01 is described in an earlier journey\. Write only what UJ-02 needs in addition/,
  );
});

test('RULE-DIS-32: a screen has a purpose and actions, and each action says where it leads', () => {
  const second = (given) => ofJourney(journeyText({ screens: [screenText('SCR-01'), screenText('SCR-02', given)] }));
  only(second({ purpose: '' }), /^SCR-02 does not say what it is for\. Write one sentence under its heading\.$/);
  only(second({ actions: null }), /^SCR-02 has no action\./);
  only(second({ actions: [] }), /^SCR-02 has no action\./);
  only(
    second({ actions: [['Send', 'PER-01', 'SCR-09']] }),
    /^The action "Send" of SCR-02 leads to "SCR-09"\. Write the id of a screen of the plan, or "Stays"\.$/,
  );
  only(second({ actions: [['Send', 'PER-01', 'the list']] }), /leads to "the list"/);
  only(second({ actions: [['Send', 'PER-09', 'Stays']] }), /^PER-09 is no user of the vision/);
  assert.deepEqual(textsOf(second({ actions: [['Send', 'PER-01', 'SCR-03 One request']] }), 'blocking'), []); // of another journey
  assert.deepEqual(textsOf(second({ fields: null }), 'blocking'), []); // a screen can be without a field
  const broken = journeyText().replaceAll(
    '| Field | Control | Needed | Comes from |',
    '| Field | Kind | Needed | Comes from |',
  );
  assert.match(textsOf(ofJourney(broken), 'blocking')[0], /^A table of SCR-01 has other columns\./);
});

test('RULE-DIS-28: with a requirement or a user that is gone the plan comes first, so the mark cannot be ended with an outdated plan', () => {
  const inForce = new Map([['NT-0002', { kind: 'business' }]]);
  const lost = textsOf(ofJourney(journeyText(), 'UJ-01', { inForce }), 'blocking');
  assert.equal(
    lost[0],
    'The plan gives NT-0001 to this journey, which is not in force any more. Draft the plan first.',
  );
  const users = new Map([['PER-02', 'Manager']]);
  const gone = textsOf(ofJourney(journeyText(), 'UJ-01', { users }), 'blocking');
  assert.match(
    gone[0],
    /^The plan names PER-01 for this journey, and the vision does not have this user any more\. Draft the plan first\.$/,
  );
});

test('RULE-DIS-32: no row of a screen gets lost, and an action has a name', () => {
  const second = (given) => ofJourney(journeyText({ screens: [screenText('SCR-01'), screenText('SCR-02', given)] }));
  const apart = (row) => journeyText().replace('| Close | PER-01 | Stays |\n', (found) => `${found}\n${row}\n`);
  only(ofJourney(apart('| Open | PER-01 | SCR-77 |')), /^SCR-01 has a row apart from its table \(\| Open \|/);
  only(second({ actions: [['–', 'PER-01', 'Stays']] }), /^SCR-02 has an action without a name\.$/);
  const silent = [
    ['1', '', '', 'SCR-01', 'NT-0001'],
    ['2', 'x', '', 'SCR-02', ''],
  ];
  only(ofJourney(journeyText({ steps: silent })), /^Step 1 does not say what happens\.$/);
});

test('RULE-DIS-28: only one user goes through a journey', () => {
  only(plan({ journeys: withCell(0, 2, 'PER-01, PER-02') }), /^UJ-01 names more than one user\./);
});

test('RULE-DIS-32: a purpose may begin like a label, and a label is never taken for a purpose', () => {
  const first = (given, change = (text) => text) => {
    const text = change(screenText('SCR-01', given));
    return [readJourney(journeyText({ screens: [text, screenText('SCR-02')] })).screens[0], text];
  };
  for (const purpose of [
    'Actions that wait are listed here.',
    'States how many days are left.',
    'Fields for a request.',
  ])
    assert.equal(first({ purpose })[0].purpose, purpose);
  const [none, text] = first({ purpose: '' }, (all) => all.replace('**Fields**', '#### Fields'));
  assert.equal(none.purpose, '');
  only(ofJourney(journeyText({ screens: [text, screenText('SCR-02')] })), /^SCR-01 does not say what it is for/);
  const states = '**States:** Loading\n';
  const [moved] = first({}, (all) => all.replace(states, '').replace('**Fields**', `${states}\n**Fields**`));
  assert.deepEqual([moved.states, moved.fields.length, moved.actions.length], ['Loading', 1, 1]);
  for (const line of ['States: Loading', '**States** Loading', '#### States\nLoading'])
    assert.equal(first({}, (all) => all.replace('**States:** Loading', line))[0].states, 'Loading', line);
});

test('what is written around the tables of a screen is read as people and models write it', () => {
  const text = journeyText({ screens: [screenText('SCR-01'), screenText('SCR-02')] })
    .replaceAll('**States:** Loading', '**States**: Nothing there yet,\nloading')
    .replace('### SCR-02 Screen SCR-02', '### SCR-02: New request');
  const { screens, steps: read } = readJourney(text);
  assert.deepEqual(
    screens.map(({ id, name, states }) => [id, name, states]),
    [
      ['SCR-01', 'Screen SCR-01', 'Nothing there yet, loading'],
      ['SCR-02', 'New request', 'Nothing there yet, loading'],
    ],
  );
  assert.deepEqual(
    read.map(({ screen }) => screen),
    ['SCR-01', 'SCR-02', null],
  );
  assert.deepEqual(idsIn('NT-0001, NT-0002 and NT-0003; NT-0001'), {
    ids: ['NT-0001', 'NT-0002', 'NT-0003'],
    rest: '',
  });
  assert.equal(idsIn('NT-0001 (leave)').rest, '(leave)');
  assert.deepEqual(
    [...describedIn(SAVED)],
    [
      ['SCR-01', 'UJ-01'],
      ['SCR-02', 'UJ-01'],
      ['SCR-03', 'UJ-02'],
    ],
  );
  assert.deepEqual(readJourney(null).steps, []);
});

test('S05-5: a very long or strange text is read in a short time', () => {
  const from = performance.now();
  const rows = Array.from({ length: 2000 }, () => ['1', 'x', 'y', 'SCR-01', 'NT-0001']);
  ofJourney(journeyText({ steps: rows }));
  ofJourney(journeyText({ screens: Array.from({ length: 1500 }, () => '### SCR-01 x\n') }));
  ofPlan(`${planText()}${'NT-'.repeat(20_000)}`);
  ofPlan(`${planText()}\n${'| a '.repeat(15_000)}|`);
  assert.ok(performance.now() - from < 3000);
});
