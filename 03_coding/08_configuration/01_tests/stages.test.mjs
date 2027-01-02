// The questions and templates of the stages in the library: their files, checks, preview, import, and what a stage gets.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { settings, start } from '../../00_foundation/01_tests/process.mjs';
import { PEOPLE, withFeatures } from '../../01_project/01_tests/place.mjs';
import { runsOf } from '../../02_run/01_tests/place.mjs';
import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import { mistakesIn } from '../02_code/sia/server/check.mjs';
import deliveredLibrary from '../02_code/sia/server/library.json' with { type: 'json' };
import { libraryService, previewText } from '../02_code/sia/server/service.mjs';
import { libraryOf, newRule, next, packOf, small, withItems, withStage } from './place.mjs';

const NOW = new Date('2026-12-27T10:00:00Z');
const REASON = 'Decided by the platform admin';
const set = (library) => library.question_sets[0];
const template = (library) => library.templates[0];

test('BR-CFG-02: questions and a template without a mistake pass, also with several lines and what can be left out', () => {
  assert.deepEqual(mistakesIn(small(withStage), NOW), []);
  const more = small(withStage);
  set(more).offered = false;
  Object.assign(set(more).steps[0], { note: 'Think of the first year.' });
  Object.assign(set(more).steps[0].questions[1], { may_not_apply: true, several: true, empty_means: 'None' });
  template(more).chunks[0].tables = { goals: { section: '2', id: 'OBJ', columns: ['Id', 'Objective'] } };
  assert.deepEqual(mistakesIn(more, NOW), []);
  assert.deepEqual(mistakesIn({ ...small(), templates: small(withStage).templates }, NOW), []); // a stage without questions
});

test('BR-CFG-02, DIS-02: a stage whose answer is a list has no chunks and no prompt for what is missing', () => {
  assert.deepEqual(mistakesIn(small(withItems), NOW), []);
  const edited = (edit) => {
    const library = small(withItems);
    edit(template(library));
    return mistakesIn(library, NOW);
  };
  const place = 'Template expectations';
  for (const [edit, wanted] of [
    [(one) => Object.assign(one, { missing: 'x' }), `${place}, missing: this stage never asks what is missing`],
    [
      (one) => one.chunks.push(small(withStage).templates[0].chunks[0]),
      `${place}, chunks: an answer that is a list has no chunks`,
    ],
    [
      (one) => Object.assign(one, { draft: one.draft.replace('{{VISION}}', '') }),
      `${place}, draft: {{VISION}} is missing`,
    ],
    [
      (one) => Object.assign(one, { draft: one.draft.replace('{{VISION}}', '{{VISION}} {{ANSWERS}}') }),
      `${place}, draft: SIA does not fill in "{{ANSWERS}}" here`,
    ],
    [
      (one) => Object.assign(one, { draft: one.draft.replace('SIA ITEMS', 'SIA TEXT') }),
      `${place}, draft: "=== SIA ITEMS ===", "=== SIA QUESTIONS ===", "=== SIA END ===" have to be there once, each in a line of its own and in this order`,
    ],
    [(one) => Object.assign(one, { id: 'others' }), 'Template others: no stage makes a prompt with it'],
    [(one) => Object.assign(one, { answer: 'x' }), `${place}, answer: "x" is not one of text, items, mockup`],
  ])
    assert.ok(edited(edit).includes(wanted), `${wanted}\n${edited(edit).join('\n')}`);
  // The vision needs both.
  const vision = small(withStage);
  delete template(vision).missing;
  assert.deepEqual(mistakesIn(vision, NOW), ['Template vision: missing is missing']);
  const empty = small(withStage);
  Object.assign(template(empty), { chunks: [] });
  assert.ok(mistakesIn(empty, NOW).includes('Template vision, chunks: is an empty list'));
});

const WRONG = [
  [
    'a question twice',
    (l) => set(l).steps[1].questions.push(set(l).steps[0].questions[0]),
    ['Questions vision, question Q01: the id is there twice'],
  ],
  [
    'a step twice',
    (l) => {
      set(l).steps[1].id = 'idea';
    },
    ['Questions vision, step idea: the id is there twice'],
  ],
  [
    'a prepared row twice',
    (l) => {
      set(l).volumes[1].id = 'VOL-01';
    },
    ['Questions vision, row VOL-01: the id is there twice'],
  ],
  [
    'a question for a chunk that is not there',
    (l) => {
      set(l).steps[0].questions[1].used_by = ['A', 'C'];
    },
    ['Questions vision, question Q02, used_by: the chunk "C" does not exist'],
  ],
  [
    'a question that a missing row answers',
    (l) => {
      set(l).steps[1].questions[0].answered_by_volume = 'VOL-09';
    },
    ['Questions vision, question Q13, answered_by_volume: the row "VOL-09" does not exist'],
  ],
  [
    'questions without their template',
    (l) => {
      l.templates = [];
    },
    ['Questions vision: there is no template vision with the chunks that use the answers'],
  ],
  [
    'a chunk twice',
    (l) => {
      template(l).chunks[1].code = 'A';
      set(l).steps[1].questions[0].used_by = ['A'];
      template(l).chunks[1].earlier = undefined;
      delete template(l).chunks[1].earlier;
    },
    ['Template vision, chunk A: the code is there twice'],
  ],
  [
    'a chunk that names itself as an earlier one',
    (l) => {
      template(l).chunks[1].earlier = ['B'];
    },
    ['Template vision, chunk B, earlier: "B" is no chunk before this one'],
  ],
  [
    'a chunk that names a later one',
    (l) => {
      template(l).chunks[0].earlier = ['B'];
    },
    ['Template vision, chunk A, earlier: "B" is no chunk before this one'],
  ],
  [
    'a heading that is not a section',
    (l) => {
      template(l).chunks[1].text += '\n\n## 4. Scope\n\nx';
    },
    ['Template vision, chunk B, text: has to have exactly these headings: ## 3. Size'],
  ],
  [
    'a section without its heading',
    (l) => {
      template(l).chunks[0].text = '## 1. Purpose';
    },
    ['Template vision, chunk A, text: has to have exactly these headings: ## 1. Purpose, ## 2. Goals'],
  ],
  [
    'headings in another order',
    (l) => {
      template(l).chunks[0].text = '## 2. Goals\n## 1. Purpose';
    },
    ['Template vision, chunk A, text: has to have exactly these headings: ## 1. Purpose, ## 2. Goals'],
  ],
  [
    'a placeholder with a typing mistake',
    (l) => {
      template(l).missing += '\n{{ANSWER}} {{mark}}';
    },
    [
      'Template vision, missing: SIA does not fill in "{{ANSWER}}" here',
      'Template vision, missing: SIA does not fill in "{{mark}}" here',
    ],
  ],
  [
    'a placeholder of the other prompt',
    (l) => {
      template(l).draft += '\n{{SECTION_LIST}}';
    },
    ['Template vision, draft: SIA does not fill in "{{SECTION_LIST}}" here'],
  ],
  [
    'a placeholder of a prompt in the text of a chunk',
    (l) => {
      template(l).chunks[0].text += '\n{{ANSWERS}}';
    },
    ['Template vision, chunk A, text: SIA does not fill in "{{ANSWERS}}" here'],
  ],
  [
    'a hidden character in a prompt',
    (l) => {
      template(l).missing += '\nTw\u00ado';
    },
    ['Template vision, missing, line 14: has characters that nobody can see'],
  ],
  [
    'a prompt without something that SIA fills in',
    (l) => {
      template(l).draft = template(l).draft.replace('{{PACK_RULES}}', 'None');
    },
    ['Template vision, draft: {{PACK_RULES}} is missing'],
  ],
  [
    'a placeholder in what is asked in particular',
    (l) => {
      template(l).chunks[0].instructions = 'Use {{ANSWERS}}.';
    },
    ['Template vision, chunk A, instructions: SIA does not fill in "{{ANSWERS}}" here'],
  ],
  [
    'information outside the mark',
    (l) => {
      template(l).draft = `{{ANSWERS}}\n${template(l).draft}`;
    },
    [
      'Template vision, draft: {{ANSWERS}} has to stand between two lines that begin with {{MARK}}, because it is information',
    ],
  ],
  [
    'a dividing line of the answer that is gone',
    (l) => {
      template(l).missing = template(l).missing.replace('\n=== SIA END ===', '');
    },
    [
      'Template vision, missing: "=== SIA QUESTIONS ===", "=== SIA END ===" have to be there once, each in a line of its own and in this order',
    ],
  ],
  [
    'an empty line at the end of a text',
    (l) => {
      template(l).chunks[0].text += '\n';
    },
    ['Template vision, chunk A, text: has spaces or empty lines at an end'],
  ],
  [
    'several lines in the instructions',
    (l) => {
      template(l).chunks[0].instructions = 'One\nTwo';
    },
    ['Template vision, chunk A, instructions: has more than one line, or characters that nobody can see'],
  ],
  [
    'several lines in a question',
    (l) => {
      set(l).steps[0].questions[0].text = 'One\nTwo';
    },
    ['Questions vision, step idea, question Q01, text: has more than one line, or characters that nobody can see'],
  ],
  [
    'a field that is not known',
    (l) => {
      set(l).steps[0].questions[0].require = true;
    },
    ['Questions vision, step idea, question Q01: the field "require" is not known'],
  ],
  [
    'a chunk without a text',
    (l) => {
      delete template(l).chunks[1].text;
    },
    ['Template vision, chunk B: text is missing'],
  ],
  [
    'another number of years',
    (l) => {
      set(l).years = 6;
    },
    ['Questions vision, years: has to be 5'],
  ],
];
for (const [name, edit, expected] of WRONG) {
  test(`BR-CFG-02: ${name} is named with its place, and nothing else is`, () => {
    const library = small(withStage);
    edit(library);
    assert.deepEqual(mistakesIn(library, NOW).sort(), [...expected].sort());
  });
}

test('BR-CFG-02, DIS-07: the template of the journeys has one chunk for the plan and one that stands for every journey', () => {
  const place = 'Template journeys';
  const needed = `${place}: it needs exactly two chunks, and only the second one has for_each: journey`;
  const found = (change) => {
    const library = structuredClone(deliveredLibrary);
    change(library.templates.find(({ id }) => id === 'journeys').chunks, library);
    return mistakesIn(library, NOW);
  };
  assert.deepEqual(
    found(() => {}),
    [],
  );
  assert.deepEqual(
    found((chunks) => chunks.reverse()),
    [needed],
  );
  assert.deepEqual(
    found((chunks) => chunks.pop()),
    [needed],
  );
  assert.deepEqual(
    found((chunks) => {
      delete chunks[1].for_each;
    }),
    [needed],
  );
  assert.deepEqual(
    found((_chunks, { templates }) => {
      templates.find(({ id }) => id === 'vision').chunks[0].for_each = 'journey';
    }),
    ['Template vision: no chunk of it can have for_each'],
  );
});

test('BR-CFG-02, DIS-08: the template of the mockups has one chunk without sections, which stands for every screen', () => {
  const place = 'Template mockups';
  const needed = `${place}: it needs exactly one chunk, and it has for_each: screen`;
  const found = (change, id = 'mockups') => {
    const library = structuredClone(deliveredLibrary);
    change(library.templates.find((one) => one.id === id));
    return mistakesIn(library, NOW);
  };
  for (const [change, wanted, id] of [
    [() => {}, []],
    [({ chunks }) => Object.assign(chunks[0], { for_each: 'journey' }), [needed]],
    [({ chunks }) => delete chunks[0].for_each, [needed]],
    [({ chunks }) => chunks.push({ ...chunks[0], code: 'OTHER' }), [needed]],
    [
      ({ chunks }) => Object.assign(chunks[0], { sections: ['A'], text: '## 1. A' }),
      [`${place}, chunk SCREEN, sections: a mockup has none`],
    ],
    [(one) => Object.assign(one, { chunks: [] }), [`${place}, chunks: is an empty list`, needed]],
    [
      (one) => Object.assign(one, { draft: one.draft.replace('{{ALLOWED}}', '') }),
      [`${place}, draft: {{ALLOWED}} is missing`],
    ],
    // Every other chunk needs its sections, although the schema lets them be empty.
    [
      ({ chunks }) => Object.assign(chunks[0], { sections: [], text: 'x' }),
      ['Template journeys, chunk PLAN, sections: is an empty list'],
      'journeys',
    ],
  ])
    assert.deepEqual(found(change, id), wanted);
});

test('BR-CFG-02: questions and templates with a completely wrong form are named, and nothing fails', () => {
  for (const wrong of [
    7,
    null,
    [7],
    [{}],
    [{ id: 'x', steps: 7, chunks: [7, { code: 7, text: 7, sections: 7, earlier: 7 }] }],
  ]) {
    const problems = mistakesIn({ ...small(), question_sets: wrong, templates: wrong }, NOW);
    assert.ok(problems.length > 0, JSON.stringify(wrong));
  }
});

/** The library as it was before these two lists. */
const without = (library) => {
  const { question_sets: _, templates: _t, ...earlier } = library;
  return earlier;
};
/** An installation that has loaded an earlier library, without its check: that one is of the earlier build. */
async function earlierOf(t, library = small()) {
  const place = await libraryOf(t);
  const service = place.serviceWith(library);
  service.loadFirst();
  return { ...place, service };
}

test('BR-CFG-08, RULE-CFG-10: another kind of item can join later: a list that an earlier library does not have counts as empty, and everything else stays', async (t) => {
  const { stateOf } = await import('../02_code/sia/server/items.mjs');
  assert.equal(stateOf(without(small())).hash, stateOf(small()).hash);
  const { serviceWith } = await earlierOf(t);
  const { changes } = serviceWith(next(withStage)).previewLibrary();
  assert.deepEqual(
    [changes.added.map(({ item }) => item.kind), changes.changed, changes.unchanged],
    [['question_set', 'template'], [], 13],
  );
});

test('RULE-CFG-11: a chunk of a template stays, because saved documents have it', async (t) => {
  const { serviceWith, everything } = await earlierOf(t, small(withStage));
  const before = everything();
  const gone = next(withStage, (l) => {
    template(l).chunks.pop();
    set(l).steps[1].questions[0].used_by = ['A'];
  });
  assert.throws(
    () => serviceWith(gone).importLibrary({ reason: REASON }),
    /Template vision, chunk B: has to stay, because saved documents have it/,
  );
  assert.throws(
    () => serviceWith(next()).previewLibrary(),
    /Questions vision: is not in the files.*Template vision: is not/s,
  );
  assert.equal(everything(), before);
  // A question can leave, and a chunk can come.
  const other = next(withStage, (l) => {
    set(l).steps[0].questions.pop();
    template(l).chunks.push({
      ...template(l).chunks[1],
      code: 'C',
      first: 4,
      sections: ['Risks'],
      text: '## 4. Risks',
    });
  });
  assert.equal(serviceWith(other).importLibrary({ reason: REASON }).changes.changed.length, 2);
});

test('RULE-CFG-13: the preview names steps, questions, rows and chunks, and shows no text of them', async (t) => {
  const { serviceWith } = await earlierOf(t, small(withStage));
  const library = next(withStage, (l) => {
    const [idea, size] = set(l).steps;
    idea.questions[0].example = 'Another';
    size.questions[0].used_by = ['A', 'B'];
    size.questions.push(idea.questions.pop()); // Q02 moves to another step
    size.title = 'Size';
    set(l).growth = 20;
    set(l).volumes = [{ id: 'VOL-03', name: 'Customers' }, set(l).volumes[0]];
    template(l).missing += '\nMore';
    template(l).chunks[0].instructions = 'Be very brief.';
    template(l).chunks[0].text += '\n\nMore';
  });
  assert.equal(
    previewText(serviceWith(library).previewLibrary()),
    `Loaded is version 1, delivered is version 2.

Changed             Questions Vision canvas   r0.1 -> r0.2
                      growth changed
                      question Q01 changed (example), step size changed (title), question Q13 changed (used by), question Q02 changed (step)
                      row VOL-03 new, row VOL-02 removed
                    Template Vision           r0.1 -> r0.2
                      missing changed
                      chunk A changed (instructions, text)
Unchanged           13 items`,
  );
  const turned = next(withStage, (l) => set(l).volumes.reverse());
  assert.match(previewText(serviceWith(turned).previewLibrary()), / {22}other order of the volumes\n/);
});

test('a stage gets its questions and template in their current revision, or null', async (t) => {
  const { serviceWith, database } = await earlierOf(t, small(withStage));
  const library = serviceWith(
    next(withStage, (l) => {
      set(l).name = 'Canvas';
    }),
  );
  const { id: _, ...content } = small(withStage).templates[0];
  assert.deepEqual(library.template('vision'), { id: 'vision', revision: 'r0.1', own: false, ...content });
  assert.deepEqual(
    [library.questionSet('vision').name, library.questionSet('vision').revision],
    ['Vision canvas', 'r0.1'],
  );
  library.importLibrary({ reason: REASON });
  assert.deepEqual([library.questionSet('vision').name, library.questionSet('vision').revision], ['Canvas', 'r0.2']);
  assert.deepEqual([library.questionSet('ux'), library.template('ux')], [null, null]);
  // The lists that a project chooses from do not have them, and do not read them: they are asked for all the time.
  const read = [];
  const listening = {
    ...database,
    all: (...given) => {
      const rows = database.all(...given);
      read.push(...rows.map(({ kind }) => kind));
      return rows;
    },
  };
  serviceWith(small(), { database: listening }).current();
  assert.ok(read.includes('pack') && !read.includes('template') && !read.includes('question_set'));
  const lists = Object.values(library.current()).flat();
  assert.deepEqual(
    lists.filter(({ id }) => id === 'vision'),
    [],
  );
});

test('GEN-09: a prompt gets only the rules of the chosen packs for its stage and its artifact', async (t) => {
  const library = small((l) => {
    packOf(l).rules = [
      newRule('DPDP-01', { stages: [0], artifacts: ['vision'] }),
      newRule('DPDP-02', { stages: [0, 1], artifacts: ['vision', 'ux'] }),
      newRule('DPDP-03', { stages: [0], artifacts: ['ux'] }),
      newRule('DPDP-04', { stages: [1], artifacts: ['vision'] }),
    ];
  });
  const { service, serviceWith } = await earlierOf(t, library);
  const about = { stage: 0, artifact: 'vision' };
  const rule = (id) => ({ id, title: `Title of ${id}`, text: `Text of ${id}` });
  const dpdp = { short_name: 'DPDP', revision: 'r0.1', rules: [rule('DPDP-01'), rule('DPDP-02')] };
  assert.deepEqual(service.rulesFor(null, ['iso', 'dpdp'], about), [dpdp]); // the other one has none for it
  assert.deepEqual(
    service.rulesFor(null, ['iso', 'dpdp'], { stage: 2, artifact: 'brd' }).map(({ short_name }) => short_name),
    ['ISO'],
  );
  assert.deepEqual([service.rulesFor(null, ['iso'], about), service.rulesFor(null, [], about)], [[], []]);
  // A pack that is no longer offered goes on counting for a project that has it (RULE-CFG-16).
  const later = structuredClone(library);
  later.version = 2;
  packOf(later).offered = false;
  packOf(later).rules[0].text = 'New text';
  serviceWith(later).importLibrary({ reason: REASON });
  const [pack] = service.rulesFor(null, ['dpdp'], about);
  assert.deepEqual([pack.revision, pack.rules[0].text], ['r0.2', 'New text']);
});

test('GEN-09: today only TOGAF has a rule for the vision', async (t) => {
  const { serviceWith } = await libraryOf(t);
  const service = serviceWith(deliveredLibrary);
  service.loadFirst();
  const all = deliveredLibrary.packs.map(({ id }) => id);
  const found = service.rulesFor(null, all, { stage: 0, artifact: 'vision' });
  assert.deepEqual(
    found.map(({ short_name, rules }) => [short_name, rules.map(({ id }) => id)]),
    [['TOGAF', ['TOGAF-01']]],
  );
});

/** What version 1 was: the lists of today without the questions and templates of the stages. */
const VERSION_1 = { ...without(deliveredLibrary), version: 1, question_sets: [], templates: [] };

test('RULE-CFG-17, RULE-RUN-11: after the import of version 2 projects keep their choice, and no run says that its configuration changed', async (t) => {
  const place = await runsOf(t, { earlierLibrary: VERSION_1 });
  const { save, started, get, vision, database, now, access, person, library, lines } = place;
  save({
    customer: 'AISMITH',
    description: 'Leave requests.',
    regions: ['in'],
    data_types: ['personal'],
    packs: ['dpdp', 'togaf'],
  });
  await started('One');
  assert.match(lines.join(''), /"library_waiting","loaded":1,"delivered":\d/);
  const rajesh = person(PEOPLE.rajesh);
  const chosen = () => database.all('SELECT * FROM project_choice ORDER BY id').map((one) => ({ ...one }));
  const before = [chosen(), library.current(), (await get('/RUN-001')).body.data.configuration];
  const empty = vision.readVision(rajesh, 'SDC', 'RUN-001');
  assert.deepEqual([empty.data.steps, empty.data.notices.length, empty.can.save.ok], [[], 1, false]);

  const activity = activityService({ now });
  libraryService({ database, now, activity, access: withFeatures(access) }).importLibrary({ reason: REASON });

  const { data } = vision.readVision(rajesh, 'SDC', 'RUN-001');
  assert.deepEqual([data.progress.questions, data.notices], [20, []]);
  const after = (await get('/RUN-001')).body.data;
  assert.deepEqual([chosen(), library.current(), after.configuration], before);
  assert.deepEqual([after.configuration.map(({ changed }) => changed), after.notices], [[false, false, false], []]);
});

const CODE = resolve(import.meta.dirname, '../../00_foundation/02_code/sia');
const command = (env, name, ...args) =>
  new Promise((done) => {
    const options = { env: { SystemRoot: process.env.SystemRoot, ...env } };
    execFile(process.execPath, [resolve(CODE, name), ...args], options, (error, stdout, stderr) =>
      done({ code: error?.code ?? 0, stdout, stderr }),
    );
  });

test('RULE-CFG-13, RULE-CFG-14: the command brings version 2 into an installation that has version 1', async (t) => {
  const { openDatabase, findScripts } = await import('../../00_foundation/02_code/packages/database.mjs');
  const env = settings(t, 'sia');
  const person = ['--email', 'ana@softsmith.example', '--name', 'Ana Ruiz'];
  assert.equal((await command(env, 'first-person.mjs', ...person)).code, 0);
  // As the build before did it at its first start.
  const log = { info() {}, warn() {}, error() {} };
  const scripts = findScripts({ root: resolve(import.meta.dirname, '../..'), app: 'sia' });
  const open = () =>
    openDatabase({ app: 'sia', file: env.DATABASE_FILE, backupFolder: env.BACKUP_DIR, scripts, now: () => NOW, log });
  const access = {
    ...{ ownOrganization: () => 1, nameOfOrganization: () => 'SOFTSMITH' },
    ...{ rolesInProject: [], declareFeatures() {} },
  };
  const serviceOn = (database, library) =>
    libraryService({ database, now: () => NOW, activity: activityService({ now: () => NOW }), access, log, library });
  const first = await open();
  serviceOn(first, VERSION_1).loadFirst();
  first.close();

  const sia = start('sia', env);
  await sia.line('library_waiting', { loaded: 1 });
  await sia.line('started');
  sia.child.send('stop');
  assert.equal(await sia.ended, 0);

  const preview = await command(env, 'library.mjs');
  assert.equal(preview.code, 0, preview.stderr);
  assert.match(
    preview.stdout,
    /New +Questions Vision canvas\n +Template Expectations\n +Template Journeys and screens\n +Template Mockups\n +Template Vision\nUnchanged +106 items/,
  );
  assert.equal((await command(env, 'library.mjs', '--import')).code, 1); // without a reason
  const done = await command(env, 'library.mjs', '--import', '--reason', REASON);
  assert.deepEqual([done.code, done.stderr], [0, ''], done.stderr);
  assert.match(done.stdout, new RegExp(`Version ${deliveredLibrary.version} is imported\\.`));

  const second = await open();
  const service = serviceOn(second, deliveredLibrary);
  assert.equal(service.questionSet('vision').steps.length, 7);
  assert.equal(service.template('vision').chunks.length, 5);
  second.close();
});
