// "Needs regeneration" in stage 1 (BR-DIS-14, RULE-DIS-41 to 45): which chunks used something that changed, and why. The text stays, and
// every mark is set inside the change that made it necessary.
import { markOutdated } from '../../../../00_foundation/02_code/packages/outdated.mjs';
import { changedIn } from '../../../../00_foundation/02_code/packages/prompt.mjs';
import { together } from '../../../../00_foundation/02_code/packages/words.mjs';
import { requirementCode } from './codes.mjs';
import { inputsOfPart, planMark, screenMark } from './journey-prompts.mjs';
import {
  chunksWith,
  journeysDocument,
  mockupsDocument,
  NOT_STARTED,
  OUTDATED,
  PLAN,
  partOf,
  textsOf,
} from './journey-state.mjs';
import { codesWith } from './words.mjs';

const MOST = 8;
const AFTER = 'after this was drafted.';
/** A list of facts that can be long: a reason has at most 1,000 characters. */
const someFacts = (facts) =>
  together(facts.length <= MOST ? facts : [...facts.slice(0, MOST), `${facts.length - MOST} more changed`]);
const canBeMarked = ({ status = NOT_STARTED } = {}) => ![NOT_STARTED, OUTDATED].includes(status);

/**
 * What these links change once they are confirmed: { confirmed, replaced: [{ from, to }], ended }. links: of one expectation. kind: of the
 * requirements, or left out for both.
 */
export function changesOf(links, kind) {
  const ofMap = (relation) =>
    links.filter(({ map, requirement }) => map.relation === relation && (!kind || requirement.kind === kind));
  const code = ({ requirement }) => requirementCode(requirement);
  return {
    confirmed: ofMap('brings').map(code),
    replaced: ofMap('brings')
      .filter(({ target }) => target)
      .map((link) => ({ from: requirementCode(link.target), to: code(link) })),
    ended: ofMap('ends').map(code),
  };
}

/** RULE-DIS-41, in words. named: the earlier requirements that a journey names, or undefined for the plan, which needs all of them. */
function reasonOf({ confirmed, replaced, ended }, named) {
  const isHere = (code) => named === undefined || named.includes(code);
  const fresh = named ? [] : confirmed.filter((code) => !replaced.some(({ to }) => to === code));
  const facts = [
    ...replaced.filter(({ from }) => isHere(from)).map(({ from, to }) => `${to} replaced ${from}`),
    ...ended.filter(isHere).map((code) => `${code} was ended`),
    ...(fresh.length > 0 ? [codesWith(fresh, 'was confirmed', 'were confirmed')] : []),
  ];
  return `${someFacts(facts)} ${AFTER}`;
}

/** runs: the service of 02_run. */
export function marking({ runs }) {
  const mark = (transaction, { code, run, states }, document, outdated) =>
    markOutdated(transaction, runs, { code, run, document, states, outdated });

  return {
    /** RULE-DIS-41. change: of changesOf. */
    afterRequirements(transaction, { code, run }, change) {
      const { confirmed, replaced, ended } = change;
      if (confirmed.length + ended.length === 0) return;
      const texts = textsOf(runs, code, run);
      if (!texts.hasText(PLAN)) return;
      const earlier = [...replaced.map(({ from }) => from), ...ended];
      const naming = new Map(earlier.map((one) => [one, chunksWith(texts, one)]));
      const journeys = texts.plan.journeys
        .map(({ id }) => [id, earlier.filter((one) => naming.get(one).includes(id))])
        .filter(([, named]) => named.length > 0)
        .map(([id, named]) => [id, reasonOf(change, named)]);
      const outdated = Object.fromEntries([[PLAN, reasonOf(change)], ...journeys]);
      mark(transaction, texts, journeysDocument(code), outdated);
    },

    /** RULE-DIS-43: only when the plan was made with other names. stateOf(): of journey-read.mjs, inside the change. */
    afterNames(transaction, { code, parts }, stateOf) {
      const names = ['users', 'features'].filter((one) => parts.includes(one));
      if (names.length === 0) return;
      const state = stateOf();
      const marks = state.drafts.get(PLAN)?.input_marks;
      if (!marks || !state.hasText(PLAN)) return;
      const ids = changedIn(JSON.parse(marks), inputsOfPart({ ...state, ...partOf(state, PLAN) }));
      const changed = names.filter((one) => ids.includes(one));
      if (changed.length === 0) return;
      const reason = `The ${together(changed)} of the vision changed ${AFTER}`;
      mark(transaction, state, journeysDocument(code), { [PLAN]: reason });
    },

    /**
     * RULE-DIS-42, RULE-DIS-44: the other chunks that a saved plan or journey makes outdated: { journeys, mockups: each { chunk: reason } }.
     * before, after: { plan, readOf }. states, mockups: of every chunk, as they are or will be. Only what can be marked.
     */
    afterText(before, after, { states, mockups }) {
      const journeys = after.plan.journeys
        .filter(({ id }) => canBeMarked(states.get(id)))
        .filter(({ id }) => {
          const mark = planMark(before.plan, id);
          return mark !== undefined && mark !== planMark(after.plan, id);
        })
        .map(({ id }) => [id, `The plan of ${id} changed ${AFTER}`]);
      const was = new Set(before.plan.screens.map(({ id }) => id));
      const screens = after.plan.screens
        .filter(({ id }) => canBeMarked(mockups.get(id)) && was.has(id))
        .filter(({ id }) => screenMark(before.plan, id, before.readOf) !== screenMark(after.plan, id, after.readOf))
        .map(({ id }) => [id, `The UX summary of ${id} changed ${AFTER}`]);
      return { journeys: Object.fromEntries(journeys), mockups: Object.fromEntries(screens) };
    },

    /** Sets them. after: of textsOf, as the change sees it now. outdated: of afterText. */
    markAll(transaction, after, { journeys, mockups }) {
      mark(transaction, after, journeysDocument(after.code), journeys);
      mark(transaction, { ...after, states: after.mockups }, mockupsDocument(after.code), mockups);
    },
  };
}
