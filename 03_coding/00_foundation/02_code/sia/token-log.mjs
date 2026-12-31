// Shows what a token log would add to the usage of a project, and loads it (RULE-USE-23). SIA has to be stopped.
// Usage: npm run sia:token-log -- --project SIARAM --file ../docs/usage/token-log.csv
//                 npm run sia:token-log -- --project SIARAM --file ... --import --reason "Decided by the platform admin"
import { readFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { previewText, readReason, readTokenLog } from '../../../06_usage/02_code/sia/server/service.mjs';
import { runCommand } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

const USAGE = `Which project, and which file: --project SIARAM --file ../docs/usage/token-log.csv
It shows what would be added. To add it: --import --reason "Why, and who decided"`;
const LARGEST = 20_000_000; // bytes

const given = readArguments();
if (given) await runCommand('sia', work, { needsDatabase: 'First make the first person' });

function work(parts) {
  const { usage } = modulesOf(parts);
  const { project, entries, isImport, reason } = given;
  if (!isImport) {
    const preview = usage.previewTokenLog(project, entries);
    const next = 'Nothing was changed. To add them, add --import and --reason "...".';
    return preview.added.length === 0 ? previewText(preview) : `${previewText(preview)}\n\n${next}`;
  }
  const done = usage.loadTokenLog(project, entries, { reason });
  const { length } = done.added;
  return `${previewText(done)}\n\n${length === 0 ? 'Nothing was added.' : `Added: ${length}.`}`;
}

/** Everything that can be wrong before the database is opened, because that can already update it. */
function readArguments() {
  let problem = USAGE;
  try {
    const text = { type: 'string' };
    const { values } = parseArgs({ options: { project: text, file: text, reason: text, import: { type: 'boolean' } } });
    if (values.project && values.file) {
      try {
        const reason = values.import ? readReason(values.reason) : undefined;
        return { project: values.project, entries: entriesOf(values.file), isImport: values.import === true, reason };
      } catch ({ message }) {
        problem = message;
      }
    }
  } catch {} // an argument that is unknown or stands alone, for example a reason without quotation marks
  process.stderr.write(`${problem}\n`);
  process.exitCode = 1;
  return undefined;
}

/** The lines of the file, or an error with every mistake in it. */
function entriesOf(file) {
  const { size } = statSync(file);
  if (size > LARGEST) throw new Error('The file has more than 20 MB');
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
  } catch (error) {
    if (error.code !== 'ERR_ENCODING_INVALID_ENCODED_DATA') throw error;
    throw new Error('The file is no text in UTF-8');
  }
  const { entries, mistakes } = readTokenLog(text);
  if (mistakes.length > 0) throw new Error(`Nothing can be loaded, because of these mistakes:\n${mistakes.join('\n')}`);
  return entries;
}
