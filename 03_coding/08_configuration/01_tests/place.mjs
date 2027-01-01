// A small library of its own, and SIA with a real database and the library service. The real content of library/ is
// loaded only in start.test.mjs and library-file.test.mjs.

import { activityService } from '../../03_activity-log/02_code/sia/server/service.mjs';
import { emptyOf, insert } from '../../04_user-access/01_tests/place.mjs';
import { libraryService } from '../02_code/sia/server/service.mjs';

const rule = (id, more = {}) => ({
  id,
  title: `Title of ${id}`,
  text: `Text of ${id}`,
  stages: [2, 3],
  artifacts: ['brd'],
  ...more,
});

/** Always a new one, so a test can change it. edit(library) changes it, and more replaces whole parts. */
export function small(edit = () => {}) {
  const library = {
    format: 1,
    version: 1,
    domains: [
      {
        id: 'it',
        name: 'Information Technology',
        words: ['software', 'platform'],
        sub_domains: [
          { id: 'tools', name: 'Tools' },
          { id: 'cloud', name: 'Cloud' },
        ],
      },
      { id: 'retail', name: 'Retail', words: ['shop'], sub_domains: [{ id: 'retail-loyalty', name: 'Loyalty' }] },
      { id: 'other', name: 'Other', words: [], sub_domains: [] },
    ],
    regions: [
      { id: 'in', name: 'India' },
      { id: 'eu', name: 'European Union' },
    ],
    data_types: [
      { id: 'personal', name: 'Personal data' },
      { id: 'none', name: 'None of these' },
    ],
    not_covered: [{ id: 'it', text: 'There is no pack yet for artificial intelligence.', domains: ['it'] }],
    packs: [
      {
        id: 'dpdp',
        short_name: 'DPDP',
        name: 'DPDP Act',
        standard: 'The Act of 2023',
        scope: 'Personal data of people in India',
        reason: 'Personal data in India',
        data_types: ['personal'],
        regions: ['in'],
        confirmed: null,
        rules: [rule('DPDP-01'), rule('DPDP-02'), rule('DPDP-03')],
      },
      {
        id: 'iso',
        short_name: 'ISO',
        name: 'Information security',
        standard: 'Edition 2022',
        scope: 'Any solution',
        reason: 'Not tied to a domain',
        for_any_project: true,
        confirmed: null,
        rules: [rule('ISO-01')],
      },
    ],
    question_sets: [],
    templates: [],
  };
  edit(library);
  return library;
}

/** The prompts of a stage with everything that SIA fills in and reads, as short as possible. */
const information = (...names) => names.flatMap((name) => [`{{MARK}} ${name}`, `{{${name}}}`]).concat('{{MARK}} END');
const MISSING = [
  'What is missing in {{SECTION_LIST}}?',
  ...information('PROJECT', 'ANSWERS', 'VOLUMES', 'CLARIFICATIONS'),
  ...['=== SIA QUESTIONS ===', '[]', '=== SIA END ==='],
];
const DRAFT = [
  'Write {{SECTIONS}}. {{INSTRUCTIONS}}',
  ...information('PROJECT', 'ANSWERS', 'CLARIFICATIONS', 'EARLIER', 'OPEN_QUESTIONS', 'PACK_RULES', 'TEMPLATE'),
  ...['=== SIA TEXT ===', 'The sections', '=== SIA QUESTIONS ===', '[]', '=== SIA END ==='],
];

/** For small(): adds the questions and the template of a stage. */
export function withStage(library) {
  const question = (id, more) => ({ id, text: `Text of ${id}`, example: `Example of ${id}`, used_by: ['A'], ...more });
  library.question_sets.push({
    ...{ id: 'vision', name: 'Vision canvas', growth: 15, years: 5 },
    steps: [
      { id: 'idea', title: 'Your idea', questions: [question('Q01', { needed: true }), question('Q02')] },
      { id: 'size', title: 'How big', questions: [question('Q13', { answered_by_volume: 'VOL-01', used_by: ['B'] })] },
    ],
    volumes: [
      { id: 'VOL-01', name: 'Registered users' },
      { id: 'VOL-02', name: 'Users at the same time' },
    ],
  });
  library.templates.push({
    ...{ id: 'vision', name: 'Vision', stage: 0, artifact: 'vision' },
    ...{ missing: MISSING.join('\n'), draft: DRAFT.join('\n') },
    chunks: [
      {
        ...{ code: 'A', title: '§1–§2', sections: ['Purpose', 'Goals'], instructions: 'Be brief.' },
        text: '## 1. Purpose\n\n<why>\n\n### 1.1 More\n\n## 2. Goals\n\n<what>',
      },
      {
        ...{ code: 'B', title: '§3', first: 3, sections: ['Size'], instructions: 'Copy it.', earlier: ['A'] },
        text: '## 3. Size\n\n{{VOLUMES_FIRST_YEAR}}\n\n{{VOLUMES_FIVE_YEARS}}',
      },
    ],
  });
}

/** For small(): adds the template of a stage whose answer is a list. It has no questions, no chunks, and never asks what is missing. */
export function withItems(library) {
  library.templates.push({
    ...{ id: 'expectations', name: 'Expectations', stage: 1, artifact: 'ux', answer: 'items' },
    draft: [
      'Translate them.',
      ...information('PROJECT', 'VISION', 'REQUIREMENTS', 'EXPECTATIONS', 'PACK_RULES'),
      ...['=== SIA ITEMS ===', '[]', '=== SIA QUESTIONS ===', '[]', '=== SIA END ==='],
    ].join('\n'),
    chunks: [],
  });
}

/** The same with version 2, changed by each edit. */
export const next = (...edits) =>
  small((library) => {
    library.version = 2;
    for (const edit of edits) edit(library);
  });

export const newRule = rule;
export const packOf = (library, id = 'dpdp') => library.packs.find((pack) => pack.id === id);

const TABLES = {
  library_item: 'SELECT * FROM library_item ORDER BY id',
  library_item_revision: 'SELECT * FROM library_item_revision ORDER BY id',
  library_import: 'SELECT * FROM library_import ORDER BY id',
  activity: 'SELECT * FROM activity ORDER BY id',
};

/** hasOwner: whether the first person was made. It is 10:00 on 27 December 2026. */
export async function libraryOf(t, { hasOwner = true } = {}) {
  const place = await emptyOf(t);
  if (hasOwner) place.addOwner();
  const { database, now } = place;
  const lines = [];
  const note = (level) => (module, event, details) => lines.push({ level, module, event, ...details });
  const log = { info: note('info'), warn: note('warn'), error: note('error') };
  /** The service of a build that brings this library. */
  const serviceWith = (library, changes = {}) =>
    libraryService({
      ...{ database, now, log, library },
      activity: activityService({ now }),
      access: place.newAccess(),
      ...changes,
    });
  const rows = (table) => database.all(TABLES[table]).map((row) => ({ ...row }));
  /** Everything that a refused import must not change. */
  const everything = () => JSON.stringify(Object.keys(TABLES).map(rows));
  const item = (kind, code) => rows('library_item').find((row) => row.kind === kind && row.code === code);
  const revisions = (kind, code) => rows('library_item_revision').filter((row) => row.item_id === item(kind, code).id);
  const insertRow = (table, row) => place.change((transaction) => insert(transaction, table, row));
  return { ...place, serviceWith, lines, rows, everything, item, revisions, insertRow };
}
