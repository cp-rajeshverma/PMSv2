// Makes a platform admin and shows the link once (RULE-ACC-28). SIA has to be stopped.
// Usage: npm run sia:first-person -- --email ana@example.com --name "Ana Ruiz" --reason "Why, if there is one already"
import { parseArgs } from 'node:util';
import { readPerson } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { runCommand } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

const USAGE = `Needed: --email, and --name for a person who has no account yet.
Also --reason "...", when another person is platform admin already.
Example: --email ana@example.com --name "Ana Ruiz"`;
const text = { type: 'string' };

const given = readArguments();
if (given) {
  await runCommand('sia', (parts) => {
    const { link, name, email, organization, did } = modulesOf(parts).access.firstPerson(given);
    return `${did}

  Name          ${name}
  Email         ${email}
  Organization  ${organization}
  Database      ${parts.settings.DATABASE_FILE}

This link works once, for 72 hours. It is shown only now, so give it to the person directly:

${link}
`;
  });
}

function readArguments() {
  let problem = USAGE;
  try {
    const { values } = parseArgs({ options: { email: text, name: text, reason: text } });
    if (values.email) {
      try {
        return readPerson(values); // before the database is opened, because that can make or update it
      } catch ({ message }) {
        problem = message;
      }
    }
  } catch {} // an argument that is unknown or stands alone, for example a name without quotation marks
  process.stderr.write(`${problem}\n`);
  process.exitCode = 1;
  return undefined;
}
