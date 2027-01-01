// The expectations of a run with everything that belongs to them, and what follows from it. Nothing here writes.
import { expectationCode, requirementCode } from './codes.mjs';
import * as store from './store.mjs';

const WAITS = 'to_confirm';
export const IN_FORCE = 'confirmed';
const NEW_FEATURE = 'new_feature';

/**
 * { list: its row or undefined, expectations: [{ row, code, answers, links }], requirements }. links: [{ map, requirement: its row,
 * target: the one that it would replace, or undefined, waits, isNew: a new feature that waits for the product owner }].
 * database: also a transaction. run: its id.
 */
export function stateOf(database, run) {
  const requirements = store.requirementsOf(database, run);
  const byId = new Map(requirements.map((one) => [one.id, one]));
  const answers = Map.groupBy(store.answersOf(database, run), (one) => one.expectation_id);
  const maps = Map.groupBy(store.mapsOf(database, run), (one) => one.expectation_id);
  return {
    list: store.findList(database, run),
    requirements,
    expectations: store.expectationsOf(database, run).map((row) => ({
      ...{ row, code: expectationCode(row.number), answers: answers.get(row.id) ?? [] },
      links: (maps.get(row.id) ?? []).map((map) => {
        const requirement = byId.get(map.requirement_id);
        const waits = map.relation === 'brings' ? requirement.state === WAITS : map.is_confirmed === 0;
        return {
          ...{ map, requirement, waits, target: byId.get(requirement.replaces_id) },
          isNew: waits && map.relation === 'brings' && requirement.place === NEW_FEATURE,
        };
      }),
    })),
  };
}

/** RULE-DIS-14: only these are in a prompt, in a check and in what later stages get. */
export const inForce = ({ requirements }) => requirements.filter(({ state }) => state === IN_FORCE);

export const openQuestion = ({ answers }) => answers.find(({ answer }) => answer === '');
const isDeclined = ({ requirement }) => requirement.state === 'declined';
/** Draft, to confirm, declined or confirmed, in this order. */
export function statusOf({ row, links, answers }) {
  if (row.is_to_translate === 1 || links.length === 0 || openQuestion({ answers })) return 'draft';
  if (links.some(({ waits }) => waits)) return 'to_confirm';
  return links.every(isDeclined) ? 'declined' : 'confirmed';
}

/** RULE-DIS-07: what the next prompt could have, the oldest first. One with an open question waits, and stops no other. */
export const toTranslate = ({ expectations }) =>
  expectations.filter((one) => one.row.is_to_translate === 1 && !openQuestion(one));

/** RULE-DIS-03: what came from it, apart from what was dropped. */
export const hasLed = ({ links }) => links.length > 0;
/** RULE-DIS-17: when everything is confirmed, another wish is another expectation. */
export const mayExplain = (one) =>
  openQuestion(one) !== undefined || one.links.some((link) => link.waits || isDeclined(link));

/** What somebody decided about an expectation, for the next prompt. */
export const decidedOf = ({ links }) => links.filter(({ waits }) => !waits).map(({ requirement }) => requirement);

/**
 * RULE-DIS-20: the requirement that this link would change or name, when it is not in force any more, or undefined. Then it
 * cannot be confirmed.
 */
export function lostTarget({ map, requirement, target, waits }) {
  if (!waits) return undefined;
  const wanted = map.relation === 'brings' ? target : requirement;
  return wanted && wanted.state !== IN_FORCE ? wanted : undefined;
}
/** What took its place: the one in force or replaced since that names it, or undefined when it just ended. */
export const successorOf = ({ requirements }, { id }) =>
  requirements.find((one) => one.replaces_id === id && one.confirmed_at !== null);

export const codeOf = ({ requirement }) => requirementCode(requirement);
