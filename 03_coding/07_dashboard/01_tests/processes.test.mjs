// RAM as it is started on a server: from an installation without anybody to the first published project.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Database } from 'node:sqlite';
import { test } from 'node:test';
import { code, settings, start } from '../../00_foundation/01_tests/process.mjs';
import { createExchange } from '../../00_foundation/02_code/packages/exchange.mjs';
import { example, ROOT, runFile, SDC, SIARAM, USAGE } from './place.mjs';

const schema = (name) => ({ 1: JSON.parse(readFileSync(join(ROOT, '02_design', name), 'utf8')) });
const LIST = schema('01_project/02_contracts/project-list.schema.json');
const RUN = schema('02_run/02_contracts/published-run.schema.json');
const QUIET = { info() {}, warn() {}, error() {} };

test('BR-DSH-01, RULE-ACC-28, S08-5: started before the first person RAM does nothing, then the command works, and the next start takes over', async (t) => {
  const env = settings(t, 'ram', { ADDRESS: 'https://ram.example.com' });
  const sia = createExchange({ folder: env.EXCHANGE_DIR, app: 'sia', log: QUIET });
  const list = { ...example('01_project', 'project-list'), projects: [SIARAM, SDC] };
  await sia.write(list, LIST);
  await sia.write(runFile('SDC', 1, { usage: USAGE }), RUN);
  const run = async (work) => {
    const ram = start('ram', env);
    await ram.line('started');
    await work(ram);
    ram.child.send('stop');
    assert.equal(await ram.ended, 0);
    assert.equal(ram.lines.at(-1).event, 'stopped');
    return ram.lines;
  };
  const read = (sql) => {
    const database = new Database(env.DATABASE_FILE, { readOnly: true });
    try {
      return database
        .prepare(sql)
        .all()
        .map((row) => Object.values(row));
    } finally {
      database.close();
    }
  };
  const first = await run((ram) => ram.line('job_done', { kind: 'foundation_backup' }));
  assert.ok(!first.some(({ event }) => /taken_over|failed/.test(event)));
  assert.deepEqual(read('SELECT name FROM organization UNION ALL SELECT code FROM project'), []);

  const said = await new Promise((done) => {
    const args = [join(code, 'ram/first-person.mjs'), '--email', 'ana@x.example', '--name', 'Ana Ruiz'];
    const options = { env: { SystemRoot: process.env.SystemRoot, ...env } };
    execFile(process.execPath, args, options, (error, stdout, stderr) =>
      done({ code: error?.code ?? 0, stdout, stderr }),
    );
  });
  assert.equal(said.code, 0, said.stderr);
  assert.match(said.stdout, /https:\/\/ram\.example\.com\/link#\/welcome\/[\w-]{43}/);

  const lines = await run((ram) => ram.line('run_taken_over', { project: 'SDC', number: 1, run: 'RUN-003' }));
  assert.deepEqual(read('SELECT code FROM project ORDER BY id'), [['SIARAM'], ['SDC']]);
  assert.deepEqual(read('SELECT name FROM organization ORDER BY id'), [['SOFTSMITH'], ['AISMITH']]);
  assert.deepEqual(read('SELECT count(*) FROM published_usage'), [[7]]);
  // Nothing of a project is in the log (S06-4).
  for (const secret of [SDC.title, 'AISMITH', 'Rajesh V', 'ana@x.example'])
    assert.ok(!JSON.stringify(lines).includes(secret), secret);
});
