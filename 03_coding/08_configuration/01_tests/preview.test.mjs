// The text that a person reads before an import.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewText } from '../02_code/sia/server/service.mjs';
import { libraryOf, newRule, next, packOf, small } from './place.mjs';

async function textOf(t, library, { isLoaded = true } = {}) {
  const { serviceWith } = await libraryOf(t);
  if (isLoaded) serviceWith(small()).loadFirst();
  return previewText(serviceWith(library).previewLibrary());
}

test('RULE-CFG-13: the preview names every new, changed and no longer offered item, a pack down to each rule', async (t) => {
  const library = next((l) => {
    const pack = packOf(l);
    pack.rules = [pack.rules[0], { ...pack.rules[1], text: 'Another text' }, newRule('DPDP-04')];
    pack.confirmed = { by: 'Data protection officer', on: '2026-12-20' };
    pack.regions = ['in', 'eu'];
    pack.scope = 'New';
    l.domains[1].words = ['webstore'];
    l.domains[1].name = 'Retail and shops';
    l.domains[0].sub_domains[1].offered = false;
    l.regions = [{ id: 'uk', name: 'United Kingdom' }, l.regions[1], l.regions[0]];
  });
  assert.equal(
    await textOf(t, library),
    `Loaded is version 1, delivered is version 2.

Changed             Domain Retail and shops   r0.1 -> r0.2
                      name: Retail -> Retail and shops
                      words: webstore new, shop removed
                    Pack DPDP                 r0.1 -> r0.2
                      scope changed
                      regions: eu new
                      confirmed by: Data protection officer, 2026-12-20
                      rule DPDP-02 changed, rule DPDP-04 new, rule DPDP-03 removed
New                 Region United Kingdom
No longer offered   Sub-domain Cloud (cloud)  projects that have it keep it
Other order         Regions
Unchanged           10 items`,
  );
});

test('RULE-CFG-13: without anything loaded everything is new, and the same version is nothing to import', async (t) => {
  const first = await textOf(t, small(), { isLoaded: false });
  assert.doesNotMatch(first, /Unchanged/);
  assert.match(first, /^Nothing is loaded yet, delivered is version 1\.\n\nNew +Domain Information Technology\n/);
  assert.equal(await textOf(t, small()), 'Nothing to import. Version 1 is loaded already.');
});

test('RULE-CFG-13: a rule that only moved, and a pack that is for any project now, are named too', async (t) => {
  const text = await textOf(
    t,
    next((l) => {
      packOf(l).rules.reverse();
      const { data_types: _, regions: _r, ...pack } = packOf(l);
      l.packs[0] = { ...pack, for_any_project: true };
    }),
  );
  for (const line of ['other order of the rules', 'data types: personal removed', 'for any project now'])
    assert.ok(text.includes(line), text);
});

test('RULE-CFG-13: a new item that is not offered says so', async (t) => {
  const library = next((l) => l.regions.push({ id: 'uk', name: 'United Kingdom', offered: false }));
  assert.match(await textOf(t, library), /New +Region United Kingdom +not offered/);
});

test('RULE-CFG-13: another order of fields is not shown as a change', async (t) => {
  const { serviceWith } = await libraryOf(t);
  const confirmed = { by: 'Officer', on: '2026-12-01' };
  serviceWith(small((l) => Object.assign(packOf(l), { confirmed }))).loadFirst();
  const library = next((l) =>
    Object.assign(packOf(l), { confirmed: { on: confirmed.on, by: confirmed.by }, reason: 'New' }),
  );
  const text = previewText(serviceWith(library).previewLibrary());
  assert.match(text, /reason changed/);
  assert.doesNotMatch(text, /confirmed/);
});
