// Appends token usage of one activity to token-log.csv, measured from Claude Code session transcripts.
// One row per model used. cost_usd is the API list price from model-prices.json (empty when the model has no price there). The window runs from the session's last logged time (or --from) to now (or --to).
// Usage: node docs/usage/log-usage.mjs --type Planning --subtype Roadmap --text "..." [--customer X] [--application X]
//        [--use-case X] [--session <id>] [--from ISO] [--to ISO] [--note "..."] [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const log = path.join(here, 'token-log.csv');
const COLS = ['date', 'from', 'to', 'activity_type', 'activity_subtype', 'activity_text', 'provider', 'model', 'model_version',
  'customer', 'application', 'use_case', 'requests', 'input', 'cache_write', 'cache_read', 'output', 'tokens_consumed', 'cost_usd', 'source', 'session', 'note'];

const prices = JSON.parse(fs.readFileSync(path.join(here, 'model-prices.json'), 'utf8')).models;

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const key = process.argv[i].replace(/^--/, '');
  args[key] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : true;
}
for (const need of ['type', 'subtype', 'text']) if (typeof args[need] !== 'string') { console.error(`Missing --${need}`); process.exit(1); }

const transcripts = path.join(os.homedir(), '.claude', 'projects', root.replace(/[^a-zA-Z0-9]/g, '-').replace(/^./, c => c.toLowerCase()));
const sessions = fs.readdirSync(transcripts).filter(f => f.endsWith('.jsonl'))
  .sort((a, b) => fs.statSync(path.join(transcripts, b)).mtimeMs - fs.statSync(path.join(transcripts, a)).mtimeMs);
const session = args.session || sessions[0].replace('.jsonl', '');

const parseCsv = line => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m => (m[1] ?? m[2] ?? '').replace(/""/g, '"'));
const rows = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split(/\r?\n/).slice(1).map(parseCsv) : [];
const last = rows.filter(r => r[COLS.indexOf('session')] === session).map(r => r[COLS.indexOf('to')]).sort().pop();
const from = args.from || last || '';
const to = args.to || new Date().toISOString();

const files = [path.join(transcripts, `${session}.jsonl`)];
const sub = path.join(transcripts, session, 'subagents');
if (fs.existsSync(sub)) for (const f of fs.readdirSync(sub, { recursive: true })) if (String(f).endsWith('.jsonl')) files.push(path.join(sub, String(f)));

// A response is written as several lines sharing one message id: count it once, with its largest figures.
const messages = new Map();
for (const file of files) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
  let e; try { e = JSON.parse(line); } catch { continue; }
  const u = e.message?.usage;
  if (!u || !e.message.id || e.message.model === '<synthetic>') continue;
  const m = messages.get(e.message.id) || { at: e.timestamp, model: e.message.model, input: 0, cw: 0, cw1h: 0, cr: 0, out: 0 };
  if (e.timestamp < m.at) m.at = e.timestamp;
  m.input = Math.max(m.input, u.input_tokens || 0);
  m.cw = Math.max(m.cw, u.cache_creation_input_tokens || 0);
  m.cw1h = Math.max(m.cw1h, u.cache_creation?.ephemeral_1h_input_tokens || 0);
  m.cr = Math.max(m.cr, u.cache_read_input_tokens || 0);
  m.out = Math.max(m.out, u.output_tokens || 0);
  messages.set(e.message.id, m);
}

// Priced per request, because some models charge more for long prompts.
const costOf = m => {
  let p = prices[m.model];
  if (!p) return NaN;
  if (p.over_100k_prompt && m.input + m.cw + m.cr > 100000) p = p.over_100k_prompt;
  return (m.input * p.input + (m.cw - m.cw1h) * p.cache_write_5m + m.cw1h * p.cache_write_1h + m.cr * p.cache_read + m.out * p.output) / 1e6;
};

const byModel = new Map();
for (const m of messages.values()) {
  if ((from && m.at <= from) || m.at > to) continue;
  const t = byModel.get(m.model) || { n: 0, input: 0, cw: 0, cr: 0, out: 0, cost: 0, first: m.at };
  t.n++; t.input += m.input; t.cw += m.cw; t.cr += m.cr; t.out += m.out; t.cost += costOf(m);
  if (m.at < t.first) t.first = m.at;
  byModel.set(m.model, t);
}
if (!byModel.size) { console.error('No usage found in this window; nothing logged.'); process.exit(1); }

const quote = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
const out = [...byModel].map(([id, t]) => {
  const [, name, version] = id.match(/^claude-([a-z]+)-(\d+(?:-\d{1,2})?)(?:-|$)/) || [, id, ''];
  return [t.first.slice(0, 10), from || t.first, to, args.type, args.subtype, args.text, 'Anthropic', name === id ? id : `Claude ${name[0].toUpperCase()}${name.slice(1)}`,
    version.replace('-', '.'), args.customer || 'shiksharth.com', args.application || 'sdlcpipe', args['use-case'] || '', t.n, t.input, t.cw, t.cr, t.out,
    t.input + t.cw + t.cr + t.out, Number.isNaN(t.cost) ? '' : t.cost.toFixed(4), 'measured', session, args.note || ''].map(quote).join(',');
});
console.log(COLS.join(',') + '\n' + out.join('\n'));
if (!args['dry-run']) {
  if (!fs.existsSync(log)) fs.writeFileSync(log, COLS.join(',') + '\n');
  fs.appendFileSync(log, out.join('\n') + '\n');
}
