// Makes a platform admin and shows the link once (RULE-ACC-28). The application has to be stopped.
// Usage: npm run sia:first-person, or ram:first-person, -- --email ana@example.com --name "Ana Ruiz" --reason "Why, if there is one already"
import { parseArgs } from 'node:util';
import { runCommand } from '../../../../00_foundation/02_code/packages/application.mjs';
import { readPerson } from './first-person.mjs';

const USAGE = `Needed: --email, and --name for a person who has no account yet.
Also --reason "...", when another person is platform admin already.
Example: --email ana@example.com --name "Ana Ruiz"`;
const text = { type: 'string' };

/** app: sia or ram. modulesOf(parts): all modules of this application, with their features declared. Gives { access }. */
export async function firstPersonCommand(app, modulesOf) {
  const given = readArguments();
  if (!given) return;
  await runCommand(app, (parts) => {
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
