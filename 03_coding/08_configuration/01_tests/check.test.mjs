// "What is checked" in the design: every kind of mistake is found, and named with its item and field.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mistakesIn } from '../02_code/sia/server/check.mjs';
import { packOf, small } from './place.mjs';

const NOW = new Date('2026-12-27T10:00:00Z');
const check = (edit) => mistakesIn(small(edit), NOW);

test('BR-CFG-02: a library without a mistake passes, also with everything that can be left out', () => {
  assert.deepEqual(check(), []);
  assert.deepEqual(
    check((library) => {
      library.regions[1].offered = false;
      packOf(library).offered = true;
      packOf(library).confirmed = { by: 'Data protection officer', on: '2026-12-27' };
      library.not_covered = [];
      library.packs[1].rules[0].stages = [0, 8];
    }),
    [],
  );
});

const WRONG = [
  [
    'a wrong name of a list',
    (l) => delete Object.assign(l, { domain: l.domains }).domains,
    ['The library: domains is missing', 'The library: the field "domain" is not known'],
  ],
  [
    'another format',
    (l) => {
      l.format = 2;
    },
    ['format: has to be 1'],
  ],
  [
    'a version that is no whole number',
    (l) => {
      l.version = 1.5;
    },
    ['version: has to be a whole number'],
  ],
  [
    'a list that is no list',
    (l) => {
      l.regions = 'in';
    },
    ['regions: has to be a list'],
  ],
  [
    'an empty name',
    (l) => {
      l.regions[0].name = '';
    },
    ['Region in, name: is empty'],
  ],
  [
    'a name that is too long',
    (l) => {
      l.domains[0].sub_domains[0].name = 'x'.repeat(81);
    },
    ['Domain it, sub-domain tools, name: has more than 80 characters'],
  ],
  [
    'a wrong form of an id',
    (l) => {
      packOf(l, 'iso').id = 'ISO';
    },
    ['Pack ISO, id: "ISO" has a wrong form'],
  ],
  [
    'an item without id',
    (l) => {
      delete l.regions[1].id;
    },
    ['Region number 2: id is missing'],
  ],
  [
    'a word with a capital letter',
    (l) => {
      l.domains[1].words.push('Webshop');
    },
    ['Domain retail, words, entry 2: "Webshop" has a wrong form'],
  ],
  [
    'a word that is there twice',
    (l) => {
      l.domains[1].words.push('shop');
    },
    ['Domain retail, words: names something twice'],
  ],
  [
    'a stage that does not exist',
    (l) => {
      packOf(l).rules[1].stages = [9];
    },
    ['Pack dpdp, rule DPDP-02, stages, entry 1: is above 8'],
  ],
  [
    'a document that does not exist',
    (l) => {
      packOf(l).rules[1].artifacts = ['prd'];
    },
    ['Pack dpdp, rule DPDP-02, artifacts, entry 1: "prd" is not one of vision, ux, brd, design, stories'],
  ],
  [
    'RULE-CFG-01: an id that is there twice',
    (l) => l.regions.push({ id: 'in', name: 'Inland' }),
    ['Region in: the id is there twice'],
  ],
  [
    'RULE-CFG-01: a sub-domain with the id of one in another domain',
    (l) => l.domains[1].sub_domains.push({ id: 'tools', name: 'Tools' }),
    ['Sub-domain tools: the id is there twice'],
  ],
  [
    'RULE-CFG-01: a rule id in two packs',
    (l) => {
      packOf(l, 'iso').rules[0].id = 'DPDP-01';
    },
    ['Rule DPDP-01: the id is there twice, in the packs dpdp and iso'],
  ],
  [
    'a region that does not exist',
    (l) => {
      packOf(l).regions = ['uae'];
    },
    ['Pack dpdp, regions: "uae" does not exist'],
  ],
  [
    'a domain of a notice that does not exist',
    (l) => {
      l.not_covered[0].domains = ['ai'];
    },
    ['Notice it, domains: "ai" does not exist'],
  ],
  [
    'RULE-CFG-03: a pack that nothing points to',
    (l) => {
      delete packOf(l).data_types;
    },
    ['Pack dpdp: needs either domains or data_types, or for_any_project'],
  ],
  [
    'RULE-CFG-03: a pack for any project that names a domain',
    (l) => {
      packOf(l, 'iso').domains = ['it'];
    },
    ['Pack iso: is for any project, so it names no domains'],
  ],
  [
    'RULE-CFG-03: a pack for any project that names a region',
    (l) => {
      packOf(l, 'iso').regions = ['in'];
    },
    ['Pack iso: is for any project, so it names no regions'],
  ],
  ['RULE-CFG-04: no "Other"', (l) => l.domains.pop(), ['Domain other: has to be there']],
  [
    'RULE-CFG-04: "Other" is not offered',
    (l) => {
      l.domains[2].offered = false;
    },
    ['Domain other: has to be offered always'],
  ],
  ['RULE-CFG-04: no "None of these"', (l) => l.data_types.pop(), ['Kind of data none: has to be there']],
  [
    'RULE-CFG-04: "None of these" is not offered',
    (l) => {
      l.data_types[1].offered = false;
    },
    ['Kind of data none: has to be offered always'],
  ],
  ['words of "Other"', (l) => l.domains[2].words.push('misc'), ['Domain other: has no words and no sub-domains']],
  [
    'a sub-domain of "Other"',
    (l) => l.domains[2].sub_domains.push({ id: 'x', name: 'X' }),
    ['Domain other: has no words and no sub-domains'],
  ],
  [
    '"none" that points to a pack',
    (l) => packOf(l).data_types.push('none'),
    ['Pack dpdp, data_types: "none" points to nothing, because it says that there is no sensitive data'],
  ],
  [
    'RULE-CFG-05: a confirmation without a date',
    (l) => {
      packOf(l).confirmed = { by: 'Officer' };
    },
    ['Pack dpdp, confirmed: on is missing'],
  ],
  [
    'RULE-CFG-05: a pack that does not say whether it is confirmed',
    (l) => {
      delete packOf(l).confirmed;
    },
    ['Pack dpdp: confirmed is missing'],
  ],
  [
    'RULE-CFG-05: a confirmation that is only a word',
    (l) => {
      packOf(l).confirmed = 'yes';
    },
    ['Pack dpdp, confirmed: has to be null, or have by and on'],
  ],
  [
    'RULE-CFG-05: a day that does not exist',
    (l) => {
      packOf(l).confirmed = { by: 'Officer', on: '2026-02-30' };
    },
    ['Pack dpdp, confirmed: 2026-02-30 is no date'],
  ],
  [
    'RULE-CFG-05: a day in the future',
    (l) => {
      packOf(l).confirmed = { by: 'Officer', on: '2026-12-29' };
    },
    ['Pack dpdp, confirmed: 2026-12-29 is in the future'],
  ],
  [
    'RULE-CFG-07: a notice about nothing',
    (l) => {
      l.not_covered[0] = { id: 'it', text: 'X', regions: ['in'] };
    },
    ['Notice it: needs domains or data_types'],
  ],
  [
    'a soft hyphen',
    (l) => {
      packOf(l).rules[0].text = 'Con\u00adsent';
    },
    ['Pack dpdp, rule DPDP-01, text: has more than one line, or characters that nobody can see'],
  ],
  [
    'a line break',
    (l) => {
      packOf(l).scope = 'a\nb';
    },
    ['Pack dpdp, scope: has more than one line, or characters that nobody can see'],
  ],
  [
    'a space at the end',
    (l) => {
      l.regions[0].name = 'India ';
    },
    ['Region in, name: has spaces at an end'],
  ],
];
for (const [name, edit, expected] of WRONG) {
  test(`BR-CFG-02: ${name} is named with its place, and nothing else is`, () => {
    assert.deepEqual(check(edit).sort(), expected.toSorted());
  });
}

test('RULE-CFG-09: all mistakes are named, also when the form is wrong too', () => {
  const found = check((library) => {
    library.regions[0].name = '';
    packOf(library).regions = ['uae'];
    packOf(library, 'iso').rules[0].id = 'DPDP-01';
    library.data_types.pop();
  });
  assert.equal(found.length, 4, found.join('\n'));
});

test('RULE-CFG-09: content that is something else entirely is refused, and stops nothing', () => {
  for (const content of [null, [], 'text', 7, {}, { domains: [null, 3], packs: [{ rules: [null], regions: [{}] }] }])
    assert.ok(mistakesIn(content, NOW).length > 0, JSON.stringify(content));
});

test('BR-CFG-02: a pack that says "for_any_project: false" is told what to write, and keeps its conditions', () => {
  for (const value of [false, null]) {
    assert.deepEqual(
      check((library) => {
        packOf(library).for_any_project = value;
      }),
      ['Pack dpdp, for_any_project: has to be true, or left out'],
    );
  }
});

test('BR-CFG-02: the messages say what the writer sees', () => {
  const found = check((library) => {
    library.regions[0].offered = 'no';
    packOf(library).scope = 'One line\n';
    packOf(library).rules[1].id = 'DPDP-01';
  });
  assert.deepEqual(found.sort(), [
    'Pack dpdp, scope: ends with a line break. After ">" YAML adds one, after ">-" it does not',
    'Region in, offered: has to be true or false',
    'Rule DPDP-01: the id is there twice, in the pack dpdp',
  ]);
});
