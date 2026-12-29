// Shows what an import of the delivered library would change, and imports it (RULE-CFG-13, RULE-CFG-14). SIA has to be
// stopped. Usage: npm run sia:library
//                 npm run sia:library -- --import --reason "DPDP rules confirmed. Decided by the platform admin"
import { parseArgs } from 'node:util';
import { checkDelivered, previewText, readReason } from '../../../08_configuration/02_code/sia/server/service.mjs';
import { runCommand } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

const USAGE = `Without anything it shows what an import would change.
To import: --import --reason "Why, and who decided"`;

const given = readArguments();
if (given) {
  await runCommand('sia', work, { needsDatabase: 'First make the first person' });
}

function work(parts) {
  const { library } = modulesOf(parts);
  if (!given.import) {
    const preview = library.previewLibrary();
    const next = 'Nothing was changed. To import it, add --import and --reason "...".';
    return preview.isSame ? previewText(preview) : `${previewText(preview)}\n\n${next}`;
  }
  const done = library.importLibrary({ reason: given.reason });
  return done.isSame ? previewText(done) : `${previewText(done)}\n\nVersion ${done.delivered} is imported.`;
}

/** Everything that can be wrong before the database is opened, because that can already update it. */
function readArguments() {
  let problem = USAGE;
  try {
    const { values } = parseArgs({ options: { import: { type: 'boolean' }, reason: { type: 'string' } } });
    try {
      checkDelivered(new Date());
      return values.import ? { import: true, reason: readReason(values.reason) } : { import: false };
    } catch ({ message }) {
      problem = message;
    }
  } catch {} // an argument that is unknown or stands alone, for example a reason without quotation marks
  process.stderr.write(`${problem}\n`);
  process.exitCode = 1;
  return undefined;
}
