// The expectations of one run as the page gets them, and what this person may do now (AD-3).
import { revisionText, runCode } from '../../../../00_foundation/02_code/packages/words.mjs';
import { requirementCode } from './codes.mjs';
import { differsFrom } from './differs.mjs';
import { CONFIRM_FEATURE, DECIDE_FEATURE, SAVE_FEATURE } from './features.mjs';
import { chunksWith, textsOf } from './journey-state.mjs';
import { featureText, userText } from './prompts.mjs';
import { hasLed, lostTarget, mayExplain, openQuestion, stateOf, statusOf, successorOf, toTranslate } from './state.mjs';
import * as store from './store.mjs';
import { CHUNK, isGone, visionOf } from './vision.mjs';
import { codesWith } from './words.mjs';

/** The id of the template in the library, and the name of the stage for 08_configuration. */
export const EXPECTATIONS = 'expectations';
export const NOT_LOADED = 'The prompt for translating is not loaded yet.';
const NOT_LOADED_NOTICE = {
  ...{ kind: 'warn', text: `${NOT_LOADED} A platform admin imports the library first. Expectations can be written.` },
};
const ONLY_READS = 'Your role can read this. Ask a project admin if you need to write here.';
const HAS_OWN = 'This run has expectations already.';
export const NO_EARLIER = 'No earlier run has expectations.';
export const NO_FEATURES = `The vision has no users and features yet. They are in chunk ${CHUNK}. Draft it first.`;
const TRANSLATED = 'It has been translated. Write another expectation for what is different.';
const ALL_CONFIRMED = 'Everything is confirmed.';
const DECLINED = 'It was declined.';
const NOT_TRANSLATED = 'It is not translated yet.';
const MOST_WAITING = 20;
const ALONE = 'A new feature is confirmed alone.';
const NOT_NEW = 'This is no new feature.';
/** Why nothing can be done with a requirement in one of these states. */
const OVER = {
  ...{ confirmed: 'It is confirmed already.', declined: DECLINED },
  ...{ replaced: 'It was replaced.', ended: 'It is no longer wanted.' },
};

export const allowed = (why) => (why === undefined ? { ok: true } : { ok: false, why });
const ORDER = { to_confirm: 0, draft: 1, confirmed: 2, declined: 2 };
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** access, runs, vision, library: see service.mjs. */
export function reading({ database, access, runs, vision, library }) {
  const visionNow = (code, run) => visionOf(vision.visionContext(code, run).data);
  /** Undefined while an earlier library is loaded. project: its id. */
  const templateOf = (project) => library.template(EXPECTATIONS, project) ?? undefined;

  /** Why this person cannot use a feature in this run now, or undefined. Whoever only reads needs another role first. */
  const whyNot = (person, place, feature, text = ONLY_READS) =>
    access.mayUse(person.id, feature, { id: place.project_id, org_id: place.org_id }) ? place.why : text;

  /** RULE-DIS-16: who decides about a new feature, for everybody else. */
  const ownerText = ({ project_id: id, org_id }) => {
    const names = access.namesWith(DECIDE_FEATURE, { id, org_id });
    const who =
      names.length > 0
        ? `Ask ${names.join(' or ')}.`
        : 'This project has no product owner. A project admin can name one.';
    return `Only the product owner can decide about a new feature. ${who}`;
  };

  const whoConfirmed = ({ confirmed_at: at, confirmed_by: by, confirmed_role: role, confirmed_for: behalf }) =>
    at === null ? null : { at, by: access.nameOfUser(by), role, on_behalf_of: behalf };
  /** RULE-DIS-20, in words: who was faster, and when. */
  const blockedText = (state, lost) => {
    const code = requirementCode(lost);
    const next = successorOf(state, lost);
    const ended = next ? undefined : endOf(state, lost);
    const { confirmed_by: by, confirmed_at: at } = next ?? ended ?? {};
    const what = next ? `was replaced by ${requirementCode(next)}` : 'is no longer wanted';
    const who = at ? ` ${access.nameOfUser(by)} confirmed that on ${DAY.format(new Date(at))}.` : '';
    return `${code} ${what}.${who} Explain this expectation again, so it is translated anew.`;
  };
  /** The map row with which a requirement was ended, or undefined. */
  const endOf = ({ expectations }, { id }) =>
    expectations
      .flatMap(({ links }) => links)
      .find(({ map }) => map.relation === 'ends' && map.requirement_id === id && map.is_confirmed === 1)?.map;

  const shownRequirement = (state, one, seen) => {
    const next = one.state === 'replaced' ? successorOf(state, one) : undefined;
    return {
      ...{ id: requirementCode(one), kind: one.kind, text: one.text, state: one.state, place: one.place },
      ...{ feature: featureText(one), feature_is_gone: isGone(seen, one), user: userText(one) },
      confirmed: whoConfirmed(one),
      ended: one.state === 'ended' ? whoConfirmed(endOf(state, one) ?? { confirmed_at: null }) : null,
      reason: next ? `Replaced by ${requirementCode(next)}` : one.state_reason,
      version: one.version,
    };
  };

  /** RULE-DIS-19: what a confirmation would make outdated. texts(): of textsOf, read only when something waits. */
  const affectedBy = ({ map, requirement, target, waits }, texts) => {
    if (!waits || map.relation === 'covers' || requirement.kind !== 'business') return [];
    const earlier = map.relation === 'ends' ? requirement : target;
    return chunksWith(texts(), earlier && requirementCode(earlier));
  };

  /** whys: why this person cannot save, confirm or decide at all, or undefined. */
  const shownLink = (state, link, { seen, whys, texts }) => {
    const { map, requirement, target, waits, isNew } = link;
    const lost = lostTarget(link);
    const blocked = lost ? blockedText(state, lost) : '';
    const over = waits ? undefined : OVER[requirement.state];
    const isOwn = map.relation === 'brings';
    return {
      ...{ relation: map.relation, waits, requirement: shownRequirement(state, requirement, seen) },
      today:
        waits && target
          ? {
              ...{ id: requirementCode(target), text: target.text, confirmed: whoConfirmed(target) },
              differs: differsFrom(target.text, requirement.text),
            }
          : null,
      affects: affectedBy(link, texts),
      blocked,
      can: {
        confirm: allowed(over ?? (isNew ? (whys.decide ?? ALONE) : (whys.confirm ?? (blocked || undefined)))),
        decide: allowed(over ?? (isNew ? (whys.decide ?? (blocked || undefined)) : NOT_NEW)),
        change: allowed(over ?? (isOwn ? whys.save : TRANSLATED)),
      },
    };
  };

  const canOf = (one, links, whys) => {
    const waiting = links.filter(({ waits }) => waits);
    const status = statusOf(one);
    const nothing = { draft: NOT_TRANSLATED, declined: DECLINED, confirmed: ALL_CONFIRMED }[status];
    const own = one.links.filter(({ waits, isNew }) => waits && !isNew);
    const whyNoConfirm = () => {
      if (own.length === 0) return whys.decide ?? ALONE;
      return whys.confirm ?? (waiting.find(({ blocked }) => blocked)?.blocked || undefined);
    };
    return {
      change: allowed(whys.save ?? (hasLed(one) ? TRANSLATED : undefined)),
      confirm: allowed(nothing ?? whyNoConfirm()),
      explain: allowed(
        whys.save ?? (mayExplain(one) ? undefined : status === 'draft' ? NOT_TRANSLATED : ALL_CONFIRMED),
      ),
    };
  };

  /** Those that wait for an answer first, and among them what this person can decide. */
  const inOrder = (list) => {
    const mine = ({ shown }) => {
      if (shown.requirements.some(({ waits, can }) => waits && can.decide.ok)) return 0;
      return shown.can.confirm.ok ? 1 : 2;
    };
    const placeOf = (one) => [ORDER[one.shown.status], one.shown.status === 'to_confirm' ? mine(one) : 0, one.number];
    return list
      .map((one) => ({ ...one, place: placeOf(one) }))
      .sort((a, b) => a.place[0] - b.place[0] || a.place[1] - b.place[1] || a.place[2] - b.place[2]);
  };

  /** Why there is nothing to translate now, or undefined. */
  const whyNothing = (state) => {
    if (toTranslate(state).length > 0) return undefined;
    if (state.expectations.length === 0) return 'There is no expectation yet.';
    const open = state.expectations.filter(openQuestion).map(({ code }) => code);
    if (open.length === 0) return 'Every expectation is translated.';
    return `${codesWith(open, 'waits', 'wait')} for an answer to ${open.length === 1 ? 'its question' : 'their questions'}.`;
  };

  return {
    ...{ visionNow, templateOf, whyNot, whyNothing, blockedText, shownRequirement },

    /** See service.mjs. One whose earlier requirement is gone cannot be confirmed: it waits until somebody explains it again. */
    waitingOf(person, code, run) {
      const { id, project_id, org_id } = runs.placeOf(code, run);
      const project = { id: project_id, org_id };
      const [mayConfirm, mayDecide] = [CONFIRM_FEATURE, DECIDE_FEATURE].map((feature) =>
        access.mayUse(person.id, feature, project),
      );
      const found = new Map();
      for (const link of stateOf(database, id).expectations.flatMap(({ links }) => links)) {
        if (!link.waits) continue;
        const name = requirementCode(link.requirement);
        const isMine = (link.isNew ? mayDecide : mayConfirm) && !lostTarget(link);
        const is_mine = isMine || found.get(name)?.is_mine === true;
        found.set(name, { id: name, text: link.requirement.text, is_new_feature: link.isNew, is_mine });
      }
      const all = [...found.values()];
      const mine = all.filter(({ is_mine }) => is_mine);
      const first = [...mine, ...all.filter(({ is_mine }) => !is_mine)].slice(0, MOST_WAITING);
      return { mine: mine.length, all: all.length, first };
    },

    /** The answer of readExpectations, also inside the change that saved something. */
    readExpectations(person, code, run, { limit = 500 } = {}) {
      const place = runs.placeOf(code, run); // also says that there is no such run
      const state = stateOf(database, place.id);
      const seen = visionNow(code, run);
      const template = templateOf(place.project_id);
      const whys = {
        save: whyNot(person, place, SAVE_FEATURE),
        confirm: whyNot(person, place, CONFIRM_FEATURE),
        decide: whyNot(person, place, DECIDE_FEATURE, ownerText(place)),
      };
      let found;
      const texts = () => {
        found ??= textsOf(runs, code, run);
        return found;
      };
      const all = inOrder(
        state.expectations.map((one) => {
          const links = one.links.map((link) => shownLink(state, link, { seen, whys, texts }));
          const { text, raised_by, understood, version, number } = one.row;
          return {
            number,
            shown: {
              ...{ id: one.code, text, raised_by, status: statusOf(one), understood },
              answers: one.answers.map(({ question, answer }) => ({ question, answer })),
              ...{ requirements: links, version, can: canOf(one, links, whys) },
            },
          };
        }),
      ).map(({ shown }) => shown);
      const countOf = (status) => all.filter((one) => one.status === status).length;
      const { list } = state;
      const earlier = list
        ? undefined
        : store.earlierList(database, { project: place.project_id, number: place.number });
      return {
        data: {
          ...{ run, revision: list ? revisionText(list.revision) : null, version: list?.version ?? null },
          count: Object.fromEntries(Object.keys(ORDER).map((status) => [status, countOf(status)])),
          expectations: all.slice(0, limit),
          take_over: earlier
            ? {
                ...{ run: runCode(earlier.run_number), expectations: earlier.expectations },
                requirements: earlier.requirements,
              }
            : null,
          notices: [...place.notices, ...(template ? [] : [NOT_LOADED_NOTICE])],
        },
        more: all.length > limit,
        can: {
          save: allowed(whys.save),
          translate: allowed(
            whys.save ?? whyNothing(state) ?? (template ? (seen.hasFeatures ? undefined : NO_FEATURES) : NOT_LOADED),
          ),
          take_over: allowed(whys.save ?? (list ? HAS_OWN : earlier ? undefined : NO_EARLIER)),
        },
      };
    },
  };
}
