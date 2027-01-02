// The checks of the plan and of a journey (RULE-DIS-26 to 32, RULE-DIS-38). One function for a pasted answer, a corrected text and the
// save, so saving never accepts what the page refused. Pure functions.
import {
  asChecks,
  beforeSections,
  blockingIn,
  isOrAre,
  quoted,
  sectionsIn,
  twiceIn,
  warningsIn,
} from '../../../../00_foundation/02_code/packages/chunk-text.mjs';
import { partsIn, short } from '../../../../00_foundation/02_code/packages/tables.mjs';
import { keyOf, problemOf, saysSomething } from '../../../../00_foundation/02_code/packages/text.mjs';
import { someOf } from '../../../../00_foundation/02_code/packages/words.mjs';
import { BACKGROUND, readJourney, readPlan, rolesOf } from './journey-texts.mjs';
import { codesWith, countOf } from './words.mjs';

const MOST = { journeys: 50, screens: 100 }; // RULE-DIS-27
const LONGEST_NAME = 200; // as the run module keeps it
const FORM = { journey: /^UJ-\d{2}$/, screen: /^SCR-\d{2,3}$/ };
const LIKE = { journey: 'UJ-01', screen: 'SCR-01' };
const PLAN_FIRST = 'Draft the plan first.';

const shorts = (codes) => codes.map((code) => short(code) || 'A row without an id');
const without = (list, others) => [...new Set(list)].filter((one) => !others.includes(one));
const itOr = (list) => (list.length === 1 ? 'it' : 'them');
/** "NT-0001 is", said about ids that a person or a model wrote. */
const saying = (codes, one, many) => codesWith(shorts(codes), one, many);

/** RULE-DIS-27. rows: [{ id, name }]. what: journey or screen. */
function wrongRows(rows, what) {
  const ids = rows.map(({ id }) => id);
  const other = without(
    ids.filter((id) => !FORM[what].test(id)),
    [],
  );
  const twice = twiceIn(ids.filter((id) => FORM[what].test(id)));
  const nameless = rows.filter(({ name }) => problemOf(name, LONGEST_NAME)).map(({ id }) => id);
  const most = MOST[`${what}s`];
  return [
    other.length > 0 &&
      `${someOf(other.map(quoted))} ${isOrAre(other)} no id of a ${what}. It has to look like ${LIKE[what]}.`,
    twice.length > 0 && `${codesWith(twice, 'is', 'are')} there twice. Each ${what} needs its own id.`,
    nameless.length > 0 &&
      `${saying(nameless, 'needs', 'need')} a name of up to ${LONGEST_NAME} characters, with letters or numbers.`,
    rows.length > most && `The plan has ${rows.length} ${what}s. It can have up to ${most}.`,
  ];
}

/** RULE-DIS-28: what a text names anywhere. known: codes in force. users: a Map from id to name. */
function unknownNames(text, { known, users }) {
  const named = (form) => [...new Set([...text.matchAll(form)].map(([id]) => id))];
  const requirements = named(/(?<![\p{L}\p{N}_-])(?:NT|T)-\d{4}(?![\p{L}\p{N}_])/gu).filter((id) => !known.has(id));
  const people = named(/(?<![\p{L}\p{N}_-])PER-\d+(?![\p{L}\p{N}_])/gu).filter((id) => !users.has(id));
  return [
    requirements.length > 0 &&
      `${codesWith(requirements, 'is', 'are')} not confirmed, or not in force any more. Take ${itOr(requirements)} out.`,
    people.length > 0 && `${codesWith(people, 'is no user', 'are no users')} of the vision. Use an id that it has.`,
  ];
}

/** Which ids have another name than in the saved plan. Documents may name them. */
function renamed(rows, earlier) {
  const before = new Map(earlier.map(({ id, name }) => [id, name]));
  return rows
    .filter(({ id, name }) => before.has(id) && keyOf(before.get(id)) !== keyOf(name))
    .map(
      ({ id, name }) =>
        `${id} was called ${quoted(before.get(id))} and is called ${quoted(name)} now. Give something else an id of its own.`,
    );
}

/**
 * given: { text: of cleanDraft, isOther: what makes the answer one to another prompt, in words, own: what people wrote, chunk: of the template, inForce: a Map from the code of each requirement in force to { kind }, users: a Map
 * from id to name, saved: readPlan of the saved plan, startsRevision: of that text, a function that gives a sentence or undefined, changes,
 * warnings: in words }. Gives { checks, plan }.
 */
export function checksOfPlan({
  text,
  chunk,
  inForce,
  users,
  saved,
  startsRevision = () => undefined,
  own = '',
  changes = [],
  warnings = [],
  isOther = [],
}) {
  const parts = partsIn(text);
  const sections = sectionsIn(chunk);
  const { blocking: ofText, wrong } = blockingIn({ text, parts, sections, what: 'the plan' });
  const plan = readPlan(text);
  const { journeys, screens, without: left } = plan;
  const isReadable = wrong.length === 0 && plan.problems.length === 0;
  const wanted = [...inForce].filter(([, { kind }]) => kind === 'business').map(([code]) => code);
  const technical = [...inForce].filter(([, { kind }]) => kind === 'technical').map(([code]) => code);
  const placed = [...new Set(journeys.flatMap((one) => one.requirements))];
  const apart = left.map(({ requirement }) => requirement);
  const used = [...new Set(journeys.flatMap((one) => one.screens))];
  const there = screens.map(({ id }) => id);

  const named = [...new Set([...placed, ...apart])];
  const ofTechnology = named.filter((code) => technical.includes(code));
  const strange = named.filter((code) => !/^(?:NT|T)-\d{4}$/.test(code));
  const missing = wanted.filter((code) => !placed.includes(code) && !apart.includes(code));
  const inBoth = placed.filter((code) => apart.includes(code));
  const twice = twiceIn(apart);
  const noReason = left.filter(({ why }) => !saysSomething(why)).map(({ requirement }) => requirement);
  const nobody = journeys.filter(({ who }) => !who.startsWith('PER-')).map(({ id }) => id);
  const several = journeys.filter(({ people }) => people > 1).map(({ id }) => id);
  const noRequirement = journeys.filter((one) => one.requirements.length === 0).map(({ id }) => id);
  const noScreen = journeys.filter((one) => one.screens.length === 0).map(({ id }) => id);
  const unknown = without(used, there);
  const unused = without(there, used).filter((id) => FORM.screen.test(id));
  const covering = [
    missing.length > 0 &&
      `${codesWith(missing, 'is', 'are')} in no journey. Add ${itOr(missing)} to one, or to section 3 with a reason.`,
    inBoth.length > 0 && `${codesWith(inBoth, 'is', 'are')} in a journey and also in section 3. Keep only one of both.`,
    twice.length > 0 && `${saying(twice, 'is', 'are')} there twice in section 3. Keep only one.`,
    noReason.length > 0 && `${saying(noReason, 'has', 'have')} no reason in section 3. Write why no journey shows it.`,
  ].filter(Boolean);
  const ofScreens = [
    unknown.length > 0 &&
      `${saying(unknown, 'is', 'are')} not in section 2. Add ${itOr(unknown)} there, or take ${itOr(unknown)} out of the journey.`,
    unused.length > 0 &&
      `${saying(unused, 'is', 'are')} in no journey. Add ${itOr(unused)} to one, or take ${itOr(unused)} out of section 2.`,
  ].filter(Boolean);

  const blocking = [
    ...isOther,
    ...ofText,
    ...plan.problems,
    ...(isReadable
      ? [
          ...wrongRows(journeys, 'journey'),
          ...wrongRows(screens, 'screen'),
          ...unknownNames(text, { known: inForce, users }),
          ofTechnology.length > 0 &&
            `${codesWith(ofTechnology, 'is', 'are')} technical. Journeys show only business requirements, so take ${itOr(ofTechnology)} out.`,
          strange.length > 0 && `${saying(strange, 'is no id', 'are no ids')} of a requirement.`,
          nobody.length > 0 && `${saying(nobody, 'names', 'name')} no user of the vision in the column "Who".`,
          several.length > 0 &&
            `${saying(several, 'names', 'name')} more than one user. Write the one who goes through it in the column "Who".`,
          noRequirement.length > 0 && `${saying(noRequirement, 'names', 'name')} no requirement.`,
          noScreen.length > 0 && `${saying(noScreen, 'names', 'name')} no screen.`,
          ...covering,
          ...ofScreens,
        ].filter(Boolean)
      : []),
  ];
  const warning = [
    ...changes,
    ...warnings,
    ...beforeSections(parts),
    ...renamed(journeys, saved.journeys),
    ...renamed(screens, saved.screens),
    ...warningsIn({ text, template: chunk.text, own }),
    ...(blocking.length === 0 ? [startsRevision(plan)].filter(Boolean) : []),
  ];
  const passed = [
    wrong.length === 0 && 'Sections 1 to 3 are complete.',
    isReadable &&
      covering.length === 0 &&
      wanted.length > 0 &&
      (wanted.length === 1
        ? 'The confirmed business requirement is in a journey, or has a reason why not.'
        : `All ${wanted.length} confirmed business requirements are in a journey, or have a reason why not.`),
    isReadable &&
      ofScreens.length === 0 &&
      screens.length > 0 &&
      (screens.length === 1
        ? 'The screen is used by a journey.'
        : `All ${screens.length} screens are used by a journey.`),
  ].filter(Boolean);
  return { checks: asChecks({ blocking, warning, passed }), plan };
}

/**
 * RULE-DIS-28: why a journey has to wait for the plan, or undefined. journey: its row in the saved plan. inForce, users: see checksOfPlan.
 */
export function whyPlanFirst({ requirements, who }, { inForce, users }) {
  const lost = requirements.filter((code) => inForce.get(code)?.kind !== 'business');
  if (lost.length > 0)
    return `The plan gives ${codesWith(lost, 'to this journey, which is', 'to this journey, which are')} not in force any more. ${PLAN_FIRST}`;
  if (!users.has(who))
    return `The plan names ${who || 'nobody'} for this journey, and the vision does not have this user any more. ${PLAN_FIRST}`;
  return undefined;
}

/** plan: readPlan of the saved one. journey: its row there. The others: see checksOfPlan. Gives { checks, read }. */
export function checksOfJourney({
  text,
  chunk,
  plan,
  journey,
  inForce,
  users,
  own = '',
  changes = [],
  warnings = [],
  isOther = [],
}) {
  const parts = partsIn(text);
  const sections = sectionsIn(chunk);
  const { blocking: ofText, wrong } = blockingIn({ text, parts, sections, what: 'a journey' });
  const read = readJourney(text);
  const first = whyPlanFirst(journey, { inForce, users });
  const isReadable = wrong.length === 0 && read.problems.length === 0;
  const { describes, adds } = rolesOf(plan, journey);
  const { steps, screens } = read;
  const named = [...new Set(steps.flatMap(({ requirements }) => requirements))];
  const missing = journey.requirements.filter((code) => !named.includes(code));
  const strange = named.filter((code) => !journey.requirements.includes(code));
  const wrongStep = steps
    .map(({ screen, written }, index) => ({ screen, written, number: index + 1 }))
    .filter(({ screen }) => screen !== null && !journey.screens.includes(screen));
  const there = screens.map(({ id }) => id);
  const notDescribed = describes.filter((id) => !there.includes(id));
  const twice = twiceIn(there);
  const foreign = without(there, journey.screens);
  const mine = screens.filter(({ id }) => describes.includes(id));
  const asAddition = mine.filter(({ isAddition }) => isAddition).map(({ id }) => id);
  const noPurpose = mine.filter((one) => !one.isAddition && !saysSomething(one.purpose)).map(({ id }) => id);
  const noAction = mine.filter((one) => !one.isAddition && one.actions.length === 0).map(({ id }) => id);
  const known = plan.screens.map(({ id }) => id);
  const nowhere = screens.flatMap(({ id, actions }) =>
    actions
      .filter(({ screen }) => screen !== null && !known.includes(screen))
      .map(
        ({ action, written }) =>
          `The action ${quoted(action)} of ${id} leads to ${quoted(written)}. Write the id of a screen of the plan, or "Stays".`,
      ),
  );
  const again = screens.filter((one) => adds.includes(one.id) && !one.isAddition).map(({ id }) => id);
  const unused = journey.screens.filter((id) => !steps.some(({ screen }) => screen === id));
  const nameless = mine
    .filter(({ actions }) => actions.some(({ action }) => !saysSomething(action)))
    .map(({ id }) => id);
  const silent = steps.flatMap(({ person, application }, index) =>
    saysSomething(`${person}${application}`) ? [] : [`Step ${index + 1} does not say what happens.`],
  );
  const ofSteps = [
    ...silent,
    missing.length > 0 &&
      `${codesWith(missing, 'is', 'are')} in no step. Name ${missing.length === 1 ? 'it' : 'each'} in the step that serves it.`,
    strange.length > 0 &&
      `${saying(strange, 'is', 'are')} in a step, but the plan does not give ${itOr(strange)} to ${journey.id}.`,
  ].filter(Boolean);
  const ofScreens = [
    notDescribed.length > 0 &&
      `${codesWith(notDescribed, 'is', 'are')} not described in section 4. ${journey.id} is the first journey that uses ${itOr(notDescribed)}.`,
    twice.length > 0 && `${saying(twice, 'is', 'are')} there twice in section 4. Keep only one.`,
    foreign.length > 0 &&
      `${saying(foreign, 'is no screen', 'are no screens')} of ${journey.id} in the plan. Take ${itOr(foreign)} out of section 4.`,
    asAddition.length > 0 &&
      `${codesWith(asAddition, 'is', 'are')} described here, because no earlier journey uses ${itOr(asAddition)}. Write the name instead of "In addition", and everything about ${itOr(asAddition)}.`,
    noPurpose.length > 0 &&
      `${codesWith(noPurpose, 'does', 'do')} not say what ${noPurpose.length === 1 ? 'it is' : 'they are'} for. Write one sentence under its heading.`,
    noAction.length > 0 &&
      `${codesWith(noAction, 'has', 'have')} no action. Write what a person can do there, and where it leads.`,
    nameless.length > 0 && `${codesWith(nameless, 'has', 'have')} an action without a name.`,
    ...nowhere,
  ].filter(Boolean);

  const blocking = [
    first,
    ...isOther,
    ...ofText,
    ...read.problems,
    ...screens.flatMap(({ problems }) => problems),
    ...(isReadable
      ? [
          ...unknownNames(text, { known: inForce, users }),
          read.who !== journey.who && `The person is ${quoted(read.about.who)}. In the plan it is ${journey.who}.`,
          ...ofSteps,
          ...wrongStep.map(({ written, number }) => {
            const place = `Step ${number} is on ${quoted(written)}.`;
            return `${place} Write a screen of ${journey.id} (${someOf(journey.screens)}), or "${BACKGROUND}".`;
          }),
          ...ofScreens,
        ].filter(Boolean)
      : []),
  ].filter(Boolean);
  const warning = [
    ...changes,
    ...warnings,
    ...beforeSections(parts),
    ...(isReadable
      ? [
          again.length > 0 &&
            `${codesWith(again, 'is', 'are')} described in an earlier journey. Write only what ${journey.id} needs in addition, with "In addition" in the heading.`,
          unused.length > 0 && `${codesWith(unused, 'is', 'are')} used by no step.`,
        ].filter(Boolean)
      : []),
    ...warningsIn({ text, template: chunk.text, own }),
  ];
  const passed = [
    wrong.length === 0 && 'Sections 1 to 4 are complete.',
    isReadable &&
      ofSteps.length === 0 &&
      (journey.requirements.length === 1
        ? `${journey.requirements[0]} is named by a step.`
        : `All ${countOf(journey.requirements.length, 'requirement')} of this journey are named by a step.`),
    isReadable &&
      ofScreens.length === 0 &&
      describes.length > 0 &&
      (describes.length === 1
        ? `${describes[0]} has a purpose and actions that lead somewhere.`
        : `All ${describes.length} screens have a purpose and actions that lead somewhere.`),
  ].filter(Boolean);
  return { checks: asChecks({ blocking, warning, passed }), read };
}
