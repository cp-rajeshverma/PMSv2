// Makes a platform admin and shows the link once (RULE-ACC-28). SIA has to be stopped.
// Usage: npm run sia:first-person -- --email ana@example.com --name "Ana Ruiz" --reason "Why, if there is one already"
import { parseArgs } from 'node:util';
import { runCommand } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

const USAGE = `Needed: --email, and --name for a person who has no account yet.
Also --reason "...", when another person is platform admin already.
Example: --email ana@example.com --name "Ana Ruiz"`;
const text = { type: 'string' };

const given = readArguments();
if (given) {
  await runCommand('sia', (parts) => {
    const link = modulesOf(parts).access.firstPerson(given);
    return `This link works once, for 72 hours. It is shown only now, so give it to the person directly:\n\n${link}\n`;
  });
}

function readArguments() {
  try {
    const { values } = parseArgs({ options: { email: text, name: text, reason: text } });
    if (values.email) return values;
  } catch {} // an argument that is unknown or stands alone, for example a name without quotation marks
  process.stderr.write(`${USAGE}\n`);
  process.exitCode = 1;
  return undefined;
}
