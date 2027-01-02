// The plan and the journeys of a run as they are saved, with what they are made from. Their texts belong to the run module (ADR-007): this
// file asks for them, and each is read when it is needed and only once. Nothing here writes.
import { requirementCode } from './codes.mjs';
import { describedIn, readJourney, readPlan, screenOf } from './journey-texts.mjs';
import { inForce } from './state.mjs';
import * as store from './store.mjs';

export const PLAN = 'PLAN';
export const NOT_STARTED = 'not_started';
export const OUTDATED = 'needs_regeneration';
export const journeysDocument = (code) => `${code}-UXJ-001`;
export const mockupsDocument = (code) => `${code}-MOCKUP-001`;

/** The two chunks of the template: of the plan, and the one that stands for every journey (for_each). */
export const chunkFor = ({ chunks }, name) => chunks.find((one) => (one.for_each === undefined) === (name === PLAN));

/** How far every chunk of a document is, by its code: { revision, version, status, reason }. Empty: no document yet. */
const statesOf = (runs, code, run, document) =>
  new Map(runs.chunkStates(code, run, document).map(({ chunk, ...state }) => [chunk, state]));
const withText = (states, chunk) => (states.get(chunk)?.status ?? NOT_STARTED) !== NOT_STARTED;
export const statusIn = (states, chunk) => {
  const { status = NOT_STARTED, reason = '' } = states.get(chunk) ?? {};
  return { status, reason };
};

/**
 * { states, mockups: the same of the mockups, textOf(chunk): the saved text or null, plan: of readPlan, planText, readOf(journey): of
 * readJourney }. Also inside a change, and then as it sees it.
 */
export function textsOf(runs, code, run) {
  const document = journeysDocument(code);
  const states = statesOf(runs, code, run, document);
  const [texts, journeys] = [new Map(), new Map()];
  const textOf = (chunk) => {
    if (!withText(states, chunk)) return null;
    if (!texts.has(chunk)) texts.set(chunk, runs.readChunk(code, run, document, chunk).text);
    return texts.get(chunk);
  };
  const named = new Map();
  const planText = textOf(PLAN);
  return {
    ...{ code, run, states, textOf, planText, plan: readPlan(planText) },
    mockups: statesOf(runs, code, run, mockupsDocument(code)),
    hasText: (chunk) => withText(states, chunk),
    /** Whether its text names this requirement. A text is searched once, however many requirements are asked for. */
    names(chunk, requirement) {
      if (!named.has(chunk)) named.set(chunk, new Set(textOf(chunk)?.match(/NT-\d{4}/g)));
      return named.get(chunk).has(requirement);
    },
    readOf(journey) {
      if (!journeys.has(journey)) journeys.set(journey, readJourney(textOf(journey)));
      return journeys.get(journey);
    },
  };
}

/**
 * RULE-DIS-19, RULE-DIS-41: the chunks that a change of a business requirement makes outdated, in the order of the plan: the plan, and each
 * journey that names the earlier one. requirement: its code, or undefined for a new one.
 */
export function chunksWith({ plan, hasText, names }, requirement) {
  if (!hasText(PLAN)) return [];
  const mine = plan.journeys.filter(({ id }) => requirement !== undefined && names(id, requirement));
  return [PLAN, ...mine.map(({ id }) => id)];
}

/** What the run module has to know about the two documents (RULE-DIS-26). */
export const definitionOf = (template) => ({
  ...{ type: 'journeys', title: template.name, stage: template.stage, position: 1 },
  chunks: [{ code: PLAN, title: chunkFor(template, PLAN).title }],
});
export const chunksOfPlan = (template, { journeys }) => [
  ...definitionOf(template).chunks,
  ...journeys.map(({ id, name }) => ({ code: id, title: name })),
];
export const chunksOfMockups = ({ screens }) => screens.map(({ id, name }) => ({ code: id, title: name }));
export const definitionOfMockups = (template, plan) => ({
  ...{ type: 'mockups', title: template.name, stage: template.stage, position: 2 },
  chunks: chunksOfMockups(plan),
});

/** texts: of textsOf. More for a page: the requirements in force and the vision of now. source: the database or a transaction. */
export function stateWith(texts, { source, run, vision }) {
  const requirements = inForce({ requirements: store.requirementsOf(source, run) });
  const business = requirements.filter(({ kind }) => kind === 'business');
  const byCode = new Map(requirements.map((one) => [requirementCode(one), one]));
  const drafts = new Map(store.draftsOf(source, run).map((row) => [row.chunk, row]));
  const answersOf = (chunk) => JSON.parse(drafts.get(chunk)?.answers ?? '[]');
  return { ...texts, vision, business, byCode, drafts, answersOf };
}

/**
 * One part: { name, isPlan, journey: its row in the plan, or undefined, title, requirements: rows that its prompt gets, answers }, or
 * undefined when the plan does not have it.
 */
export function partOf(state, name) {
  const answers = state.answersOf(name);
  if (name === PLAN) return { name, isPlan: true, journey: undefined, requirements: state.business, answers };
  const journey = state.plan.journeys.find(({ id }) => id === name);
  if (!journey) return undefined;
  const requirements = journey.requirements.flatMap((code) => state.byCode.get(code) ?? []);
  return { name, isPlan: false, journey, title: journey.name, requirements, answers };
}

/**
 * RULE-DIS-33: the same for the mockup of one screen: { name, screen: its row in the plan, describing: the journey that describes it, summary,
 * additions: of screenOf, title, requirements: of every journey that uses it, answers }.
 */
export function screenPartOf(state, name) {
  const { plan, readOf } = state;
  const screen = plan.screens.find(({ id }) => id === name);
  if (!screen) return undefined;
  const codes = plan.journeys.filter(({ screens }) => screens.includes(name)).flatMap((one) => one.requirements);
  return {
    ...{ name, screen, title: screen.name, describing: describedIn(plan).get(name), ...screenOf(plan, name, readOf) },
    requirements: [...new Set(codes)].sort().flatMap((code) => state.byCode.get(code) ?? []),
    answers: state.answersOf(name),
  };
}

/** "PER-01 Employee", with the name that the vision has now. */
export const personText = ({ users }, id) => `${id} ${users.get(id) ?? ''}`.trim();
