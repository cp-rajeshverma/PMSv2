// What the module declares at its start, its tables, and what it does with all its rows.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACTIONS } from '../02_code/sia/server/decide.mjs';
import * as store from '../02_code/sia/server/store.mjs';
import { elena, meera, PO, paul, rajesh, reviewsOf, TABLES, tom, XD } from './place.mjs';

test('BR-REV-11, BR-ACT-01: each sending and each decision gives one entry with person, role, run and time', async (t) => {
  const { sent, decided, back, entries } = await reviewsOf(t);
  assert.deepEqual(
    ACTIONS.map(({ action }) => action),
    ['review_validate'],
  );
  const before = entries().length;
  await sent('SCR-02');
  await decided('SCR-02');
  await decided('SCR-02', { role: XD, decided_by: 'Nina Park' }, { by: paul });
  await back('SCR-02', 'No');
  const all = entries().slice(before);
  assert.deepEqual(
    all.map((row) => [row.action, row.user_name, row.role, row.run_number, row.area, row.item_code]),
    [
      ['chunk_send_for_review', 'Tom Berg', 'Team member', 1, 'stage_1', 'SDC-MOCKUP-001'],
      ['review_validate', 'Elena Rossi', 'Product owner', 1, 'stage_1', 'SDC-MOCKUP-001'],
      ['chunk_validate', 'Paul Weber', 'Architect', 1, 'stage_1', 'SDC-MOCKUP-001'],
      ['chunk_send_back', 'Elena Rossi', 'Product owner', 1, 'stage_1', 'SDC-MOCKUP-001'],
    ],
  );
  assert.ok(all.every(({ created_at }) => created_at));
});

test('RULE-ACT-10: the longest names leave room in every sentence of the log', async (t) => {
  const { sent, decided, back, change, last } = await reviewsOf(t);
  const title = 'x'.repeat(80); // the longest one of a template
  change((transaction) => transaction.run('UPDATE document SET title = ?', [title]));
  await sent('SCR-02');
  const decided_by = 'N'.repeat(60);
  await decided('SCR-02', { role: XD, decided_by });
  await decided('SCR-02');
  await back('SCR-02', 'y'.repeat(1000), { role: XD, decided_by });
  assert.ok(last().text.length > 190 && last().text.endsWith(decided_by));
});

test('S06-4: comments and names are in no line of the server log', async (t) => {
  const { sent, decided, back, postReview, refused, decisionFor, lines } = await reviewsOf(t);
  await sent('SCR-02');
  await decided('SCR-02', { comment: 'Secret praise', role: XD, decided_by: 'Secret Person' });
  await refused(async () => postReview('SCR-02', { ...(await decisionFor('SCR-02')), comment: 'Secret'.repeat(300) }));
  await refused(async () => postReview('SCR-02', { ...(await decisionFor('SCR-02')), version: 1, comment: 'Secret' }));
  await back('SCR-02', 'Secret complaint');
  assert.ok(lines.length > 8);
  assert.doesNotMatch(lines.join(''), /secret/i);
});

/** Two projects of AISMITH, each with rows in both tables. */
async function filled(t) {
  const place = await reviewsOf(t);
  const { sent, decided, create, approve, person, started, add, database } = place;
  await sent('SCR-02');
  await decided('SCR-02');
  create({ code: 'OTHER', title: 'Other', customer: 'AISMITH' }, person(meera, 'Platform admin'));
  approve('OTHER');
  await started('There', null, { by: meera, code: 'OTHER' });
  const other = database.get("SELECT r.id FROM run r JOIN project p ON p.id = r.project_id WHERE p.code = 'OTHER'").id;
  const request = {
    id: 77,
    org_id: 2,
    run_id: other,
    document_code: 'X',
    chunk_code: 'A',
    revision: 1,
    roles: '["qa"]',
  };
  add('review_request', request);
  add('review', { id: 77, org_id: 2, request_id: 77, role: 'qa', decision: 'validated', is_own_text: 0 });
  return { ...place, other };
}

test('BR-PRJ-04, S04-4: with another customer org_id changes in every row of the project, and in nothing else', async (t) => {
  const { saveProject, reviewRows, review, change } = await filled(t);
  change((transaction) =>
    transaction.run('UPDATE user_role_map SET is_active = 0 WHERE user_id IN (?, ?)', [elena, paul]),
  );
  const before = Object.fromEntries(TABLES.map((table) => [table, reviewRows(table)]));
  saveProject({ description: 'x', customer: 'SOFTSMITH' });
  for (const table of TABLES)
    assert.deepEqual(
      reviewRows(table),
      before[table].map((row) => (row.id === 77 ? row : { ...row, org_id: 1 })),
      table,
    );
  assert.deepEqual(review.lostRows(), []);
});

test('BR-RUN-12, RULE-RUN-19, RULE-REV-19: reviews go with their run in the same change, and the entries stay', async (t) => {
  const { runs, send, cookies, reviewRows, started, everything, entries } = await filled(t);
  await started('Attempt 2', 'RUN-001');
  const remove = () => send('DELETE', '/projects/SDC/runs/RUN-001?version=2', { cookie: cookies[rajesh] });
  const before = everything();
  let isBroken = true;
  runs.register({
    remove() {
      if (isBroken) throw new Error('disk full');
    },
  });
  assert.equal((await remove()).status, 500);
  assert.deepEqual(everything(), before);
  isBroken = false;
  assert.equal((await remove()).status, 200);
  assert.deepEqual(
    TABLES.map((table) => reviewRows(table).map(({ id }) => id)),
    [[77], [77]],
  );
  assert.ok(entries().some(({ action }) => action === 'review_validate'));
});

test('S04-2: every night the rows that point to nothing are named', async (t) => {
  const { review, change } = await filled(t);
  assert.deepEqual(review.lostRows(), []);
  const found = (...changes) => {
    let lost;
    const undo = new Error('undo');
    try {
      change((transaction) => {
        for (const sql of changes) transaction.run(sql);
        lost = review.lostRows();
        throw undo;
      });
    } catch (error) {
      if (error !== undo) throw error;
    }
    return lost.map(({ table, column, rows }) => `${table}.${column} ${rows}`);
  };
  for (const [table, column] of [
    ['review_request', 'run_id'],
    ['review', 'request_id'],
    ...TABLES.flatMap((name) => ['org_id', 'created_by', 'changed_by'].map((part) => [name, part])),
  ]) {
    const update = `UPDATE ${table} SET ${column} = 99 WHERE id = 1`;
    assert.deepEqual(found(update), [`${table}.${column} 1`]);
    assert.deepEqual(found(update, `UPDATE ${table} SET is_active = 0 WHERE id = 1`), [], `${table} ${column}`);
  }
});

test('S04-3: a role decides only once in the same way about one request', async (t) => {
  const { add, reviewRows } = await filled(t);
  const { id: _, ...row } = reviewRows('review')[0];
  assert.throws(() => add('review', row), /UNIQUE/);
  assert.throws(() => add('review', { ...row, role: XD, decision: 'maybe' }), /CHECK/);
});

test('S07-1, S07-2: with 2,000 chunks, 200 of them in review, and 5,000 decisions every operation is fast, with an index for every query', async (t) => {
  const { change, database, readWaiting, readSection, readList, one, sent, decided, good200 } = await reviewsOf(t);
  change((transaction) => {
    const { id: run } = database.get('SELECT id FROM run');
    for (let document = 1; document <= 20; document += 1) {
      const { lastInsertRowid: id } = transaction.run(
        "INSERT INTO document (org_id, run_id, code, stage, type, title, position, created_at, changed_at) VALUES (2, ?, ?, 1, 'journeys', 'Large', ?, 'x', 'x')",
        [run, `SDC-BIG-${document}`, document + 10],
      );
      for (let chunk = 1; chunk <= 100; chunk += 1) {
        const code = `UJ-${chunk}`;
        const status = chunk <= 10 ? 'in_review' : 'draft';
        transaction.run(
          "INSERT INTO document_chunk (org_id, document_id, code, title, position, status, created_at, changed_at) VALUES (2, ?, ?, 'Part', ?, ?, 'x', 'x')",
          [id, code, chunk, status],
        );
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          const at = '2026-12-27T10:00:00Z';
          const { lastInsertRowid: request } = transaction.run(
            "INSERT INTO review_request (org_id, run_id, document_code, chunk_code, revision, roles, created_at, created_by, changed_at) VALUES (2, ?, ?, ?, 1, ?, ?, 5, 'x')",
            [run, `SDC-BIG-${document}`, code, JSON.stringify([PO, XD]), at],
          );
          if (attempt < 3 || chunk > 50)
            transaction.run(
              "INSERT INTO review (org_id, request_id, role, decision, comment, is_own_text, created_at, created_by, changed_at) VALUES (2, ?, ?, 'sent_back', ?, 0, ?, 3, 'x')",
              [request, PO, 'What is missing. '.repeat(20), at],
            );
        }
      }
    }
  });
  assert.equal(database.get('SELECT count(*) AS rows FROM review').rows, 5000);
  const times = {};
  /** The best of three: other tests run beside this one. */
  const timed = async (name, work) => {
    const all = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const begun = performance.now();
      await work(attempt);
      all.push(performance.now() - begun);
    }
    times[name] = Math.min(...all);
  };
  await timed('waiting', () => good200(readWaiting({ by: elena })));
  await timed('section', () => good200(readSection({ by: elena })));
  await timed('list', () => good200(readList('?limit=100')));
  await timed('chunk', () => one('SCR-02'));
  await timed('send', (attempt) => sent(['C', 'PLAN', 'UJ-01'][attempt]));
  await timed('decide', (attempt) => decided(['C', 'PLAN', 'UJ-01'][attempt]));
  assert.equal((await good200(readWaiting({ by: tom }))).data.all, 400);
  for (const [name, time] of Object.entries(times)) assert.ok(time < 1000, `${name} took ${Math.round(time)} ms`);
  t.diagnostic(
    Object.entries(times)
      .map(([name, time]) => `${name} ${Math.round(time)} ms`)
      .join(', '),
  );

  const asked = [];
  const note = (sql, values) => void asked.push([sql, values]);
  const listening = { get: note, all: note, run: note };
  const where = { run: 1, document: 'X', chunk: 'A' };
  store.newestRequests(listening, 1);
  store.newestRequest(listening, where);
  store.reviewsOf(listening, [1]);
  store.listReviews(listening, { run: 1, before: null, limit: 100 });
  store.reviewsOfChunk(listening, where);
  // Changes are explained only inside a change, and find their rows in the same way.
  for (const [sql, values] of asked.filter(([text]) => /^\s*SELECT/.test(text))) {
    const steps = database.all(`EXPLAIN QUERY PLAN ${sql}`, values).map(({ detail }) => detail);
    assert.ok(!steps.some((step) => /^SCAN (?!value|json_each)/.test(step)), `${sql}\n${steps.join('\n')}`);
  }
});
