// The configuration that a run started with, and the one of now (RULE-RUN-05, RULE-RUN-11). Pure functions.
import { createHash } from 'node:crypto';

/** The parts that can be recorded, in the order in which people see them. */
const NAMES = { profile: 'Project profile', packs: 'Compliance packs', models: 'Models and routing' };
const day = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

/** 22 Dec 2026, on the clock of the server: this text is stored, so it cannot follow the browser of each reader. */
function dayOf(text) {
  const of = Object.fromEntries(day.formatToParts(new Date(text)).map(({ type, value }) => [type, value]));
  return `${of.day} ${of.month} ${of.year}`;
}

const CHANGED =
  'The configuration changed after this run started. New prompts use the latest one. Saved drafts keep what they were built with.';

/** The order of the packs says nothing, so another order in the library is no change. */
const markOfPacks = (packs) =>
  createHash('sha256')
    .update(JSON.stringify(packs.map(({ id, mark }) => [id, mark]).sort(([a], [b]) => (a < b ? -1 : 1))))
    .digest('hex');

/**
 * snapshot: of the project service. models: { revision, mark } of 08_configuration, or undefined when nothing is loaded there.
 * Without them it is what a prompt is made from: another model changes no text (RULE-RUN-05).
 * Gives [{ part, shown: what people read, mark }].
 */
export const partsOf = ({ revision, saved_at, mark, packs }, models) => [
  { part: 'profile', shown: `${revision}, saved ${dayOf(saved_at)}`, mark },
  {
    part: 'packs',
    shown: packs.map((pack) => `${pack.short_name} ${pack.revision}`).join(', ') || 'None',
    mark: markOfPacks(packs),
  },
  ...(models ? [{ part: 'models', shown: models.revision, mark: models.mark }] : []),
];

/** started: the rows of the run. now: partsOf the project as it is. */
export const comparedParts = (started, now) =>
  now
    .map((current) => ({ current, first: started.find(({ part }) => part === current.part) }))
    .filter(({ first }) => first) // a part that came later was never recorded for this run
    .map(({ current, first }) => ({
      ...{ part: current.part, name: NAMES[current.part] },
      ...{ at_start: first.shown, now: current.shown, changed: first.mark !== current.mark },
    }));

/** What a run started with, for people: [{ name, at_start }]. started: the rows of the run. */
export const startedWith = (started) =>
  Object.entries(NAMES).flatMap(([part, name]) =>
    started.filter((row) => row.part === part).map(({ shown }) => ({ name, at_start: shown })),
  );

/** RULE-RUN-11, RULE-RUN-12. parts: of comparedParts. */
export const noticesOf = (parts) => (parts.some(({ changed }) => changed) ? [{ kind: 'warn', text: CHANGED }] : []);
