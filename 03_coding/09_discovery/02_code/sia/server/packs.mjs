// The requirement packs (BR-DIS-07, RULE-DIS-22 to 24): what is confirmed now, for people, for the next stages and for RAM. Never a copy.
import { runCode } from '../../../../00_foundation/02_code/packages/words.mjs';
import { numberOf, requirementCode } from './codes.mjs';
import { featureText, userText } from './prompts.mjs';
import schema from './requirements.schema.json' with { type: 'json' };
import { inForce, stateOf } from './state.mjs';
import { countOf } from './words.mjs';

const KINDS = ['business', 'technical'];
const OVER = ['replaced', 'ended', 'declined']; // RULE-DIS-23
const ofKind = (list, kind) => list.filter((one) => one.kind === kind).sort((a, b) => a.number - b.number);
const waits = ({ state }) => state === 'to_confirm';

/** database, access, runs: see service.mjs. reading: of read.mjs. */
export function packs({ database, access, runs, reading }) {
  /** Where a requirement came from, also when it was there already or was ended by it. */
  const expectationsOf = ({ expectations }, { id }) =>
    expectations
      .filter(({ links }) =>
        links.some(({ map, waits: isOpen }) => map.requirement_id === id && (map.relation === 'brings' || !isOpen)),
      )
      .map(({ code }) => code);

  return {
    /** given: { kind, which: in_force or all, after: a code, or left out, limit }. */
    readRequirements(_person, code, run, { kind, which = 'in_force', after, limit = 100 }) {
      const place = runs.placeOf(code, run); // also says that there is no such run
      const state = stateOf(database, place.id);
      const seen = reading.visionNow(code, run);
      const all = ofKind(state.requirements, kind);
      const counting = ofKind(inForce(state), kind);
      const shown =
        which === 'all' ? all.filter((one) => counting.includes(one) || OVER.includes(one.state)) : counting;
      const from = after === undefined ? shown : shown.filter(({ number }) => number > numberOf(after));
      const open = all.filter(waits).length;
      const used = new Set(counting.map((one) => one.feature_code));
      const features = kind === 'business' ? [...seen.features].filter(([id]) => !used.has(id)) : [];
      return {
        data: {
          ...{ run, kind, in_force: counting.length, to_confirm: open },
          requirements: from.slice(0, limit).map((one) => ({
            ...{ requirement: reading.shownRequirement(state, one, seen), expectations: expectationsOf(state, one) },
          })),
          features_without: features.map(([feature, name]) => ({ feature, name })),
          notices: [
            ...place.notices,
            ...(open === 0
              ? []
              : [
                  {
                    kind: 'info',
                    text: `${countOf(open, 'requirement')} ${open === 1 ? 'is' : 'are'} still to confirm. ${open === 1 ? 'It is' : 'They are'} not in this pack.`,
                  },
                ]),
          ],
        },
        more: from.length > limit,
      };
    },

    /** For stages 2 and 3: { business, technical: [{ id, text, feature, user, confirmed: { at, by, role, on_behalf_of } }], to_confirm }. */
    requirementPacks(code, run) {
      const state = stateOf(database, runs.placeOf(code, run).id);
      const pack = (kind) =>
        ofKind(inForce(state), kind).map((one) => ({
          ...{ id: requirementCode(one), text: one.text, feature: featureText(one), user: userText(one) },
          confirmed: {
            ...{ at: one.confirmed_at, by: access.nameOfUser(one.confirmed_by) },
            ...{ role: one.confirmed_role, on_behalf_of: one.confirmed_for },
          },
        }));
      return {
        ...Object.fromEntries(KINDS.map((kind) => [kind, pack(kind)])),
        to_confirm: state.requirements.filter(waits).length,
      };
    },

    /** The part of a published run (RULE-DIS-24). No words of an expectation, and nobody on whose behalf it was. */
    publish: {
      ...{ name: 'requirements', schema },
      freeze(transaction, { project, run }) {
        const state = stateOf(transaction, runs.placeOf(project.code, runCode(run)).id);
        const byId = new Map(state.requirements.map((one) => [one.id, one]));
        return {
          to_confirm: state.requirements.filter(waits).length,
          packs: KINDS.map((kind) => ({
            kind,
            requirements: ofKind(inForce(state), kind).map((one) => ({
              ...{ code: requirementCode(one), text: one.text, place: one.place },
              ...{ feature: one.feature_code, user: one.user_code },
              replaces: byId.has(one.replaces_id) ? requirementCode(byId.get(one.replaces_id)) : '',
              ...{ confirmed_at: one.confirmed_at, confirmed_by: access.nameOfUser(one.confirmed_by) },
              confirmed_role: one.confirmed_role,
            })),
          })),
        };
      },
    },
  };
}
