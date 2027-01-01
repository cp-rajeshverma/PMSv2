// Models with their use, and the rules that choose one (RULE-CFG-18 to 24). Both are saved together and have one revision.
import { createHash } from 'node:crypto';
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { STAGES } from '../../../../00_foundation/02_code/packages/stages.mjs';
import { cleanLine, problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { choose, modelOf, warningsOf, whyNotCallable } from './choose.mjs';
import firstConfiguration from './first-configuration.json' with { type: 'json' };
import { revisionText } from './items.mjs';
import { CONFIGURE_FEATURE } from './models-features.mjs';
import * as store from './models-store.mjs';

const LOAD = 'routing_load';
const SAVE = 'routing_save';
const REVISION = 'Revision';
const [ADDED, CHANGED, REMOVED, RULES] = ['New models', 'Changed models', 'Removed models', 'Rules'];
export const CONFIGURATION_ACTIONS = [
  { action: LOAD, area: 'platform' },
  { action: SAVE, area: 'platform', fields: [REVISION, ADDED, CHANGED, REMOVED, RULES] },
];
const FIRST_REASON = 'The first models with their use and rules, which came with SIA';
const ONLY_ADMINS = 'Only a platform admin changes models and routing.';
const LONGEST_ID = 40;
/** How a key of a provider begins, and any long text without a space that mixes letters and digits as keys do. */
const LIKE_A_KEY = /\bsk-\S{6}|(?=[\w-]*[a-z])(?=[\w-]*[A-Z])(?=[\w-]*\d)[\w-]{32}/;
const NO_KEY_HERE = 'This looks like a key. Never enter one here, and replace this key at the provider.';
/** Ends a change in which there is nothing to do. It would need an entry otherwise (AD-8). */
const NOTHING_TO_SAVE = new Error('Nothing was saved, because it is saved already');

const KEY_TEXTS = {
  works: 'The provider accepts this key, and the model is there.',
  not_set: 'The key is not set on the server.',
  not_accepted: 'The provider does not accept this key.',
  no_model: 'The provider accepts this key, but does not have this model for our account.',
  no_answer: 'The provider did not answer. Try again in a moment.',
};

/** The texts of a model as they are saved. */
const cleaned = ({ models, rules }) => ({
  models: models.map((one) => ({
    ...one,
    ...{ name: cleanLine(one.name), use: cleanLine(one.use), data_note: cleanLine(one.data_note) },
  })),
  rules: rules.map((rule) => ({ ...rule, use: rule.use.map(cleanLine) })),
});

/** Everything that the contract cannot say: { 'models.0.name': text }, named as the frame names them. known: the ids of the saved models. */
function mistakesIn({ models, rules }, { known, prices }) {
  const found = {};
  const add = (place, text) => {
    found[place] ??= text;
  };
  const ids = models.map(({ id }) => id).filter((id) => id !== null);
  models.forEach((one, index) => {
    const at = `models.${index}`;
    for (const field of ['name', 'use', 'data_note', 'key_name'])
      if (LIKE_A_KEY.test(one[field])) add(`${at}.${field}`, NO_KEY_HERE); // RULE-CFG-26
    if (problemOf(one.name, 60)) add(`${at}.name`, 'Enter a name in one line, with letters or numbers.');
    for (const [field, most] of [
      ['use', 200],
      ['data_note', 200],
    ])
      if (one[field] !== '' && problemOf(one[field], most))
        add(`${at}.${field}`, 'Enter one line with letters or numbers.');
    if (one.id !== null && !known.includes(one.id))
      add(`${at}.name`, 'This model is not there any more. Add it again.');
    if (one.id !== null && ids.indexOf(one.id) !== ids.lastIndexOf(one.id))
      add(`${at}.name`, 'This model is there twice.');
    const isTaken = models.some(
      (other, place) =>
        place !== index && (other.name.toLowerCase() === one.name.toLowerCase() || other.id === one.name),
    );
    if (isTaken) add(`${at}.name`, 'There is a model with this name already.');
    if (!prices.some(({ model }) => model === one.model)) add(`${at}.model`, 'This model is not in the price list.');
  });
  rules.forEach(({ smallest, largest, use }, index) => {
    const at = `rules.${index}`;
    if (smallest !== null && largest !== null && smallest > largest)
      add(`${at}.smallest`, 'The smallest size is above the largest one.');
    const unknown = use.findIndex((name) => !modelOf({ models }, name));
    if (unknown >= 0) add(`${at}.use.${unknown}`, 'This model does not exist. Choose another one.');
    const places = use.map((name) => models.indexOf(modelOf({ models }, name)));
    const again = places.findIndex((place, order) => place >= 0 && places.indexOf(place) < order);
    if (again >= 0) add(`${at}.use.${again}`, 'This model is there already.');
  });
  return found;
}

/** "Drafting, second choice" is drafting-second-choice. taken: ids that are there. */
function idFor(name, taken) {
  const plain = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, LONGEST_ID - 4)
    .replace(/^-|-$/g, '');
  const first = plain || 'model';
  for (let number = 1; ; number += 1) {
    const id = number === 1 ? first : `${first}-${number}`;
    if (!taken.includes(id)) return id;
  }
}
/** Every model with an id, and every rule with ids. */
function withIds({ models, rules }) {
  const taken = models.map(({ id }) => id).filter((id) => id !== null);
  const done = models.map((one) => {
    if (one.id !== null) return one;
    const id = idFor(one.name, taken);
    taken.push(id);
    return { ...one, id };
  });
  const idOf = (name) => done[models.indexOf(modelOf({ models }, name))].id;
  return { models: done, rules: rules.map((rule) => ({ ...rule, use: rule.use.map(idOf) })) };
}

/** What two contents have in common when only ids of new models differ. */
const withoutIds = ({ models, rules }) =>
  JSON.stringify({
    models: models.map(({ id: _id, ...one }) => one),
    rules: rules.map((rule) => ({ ...rule, use: rule.use.map((name) => modelOf({ models }, name)?.name) })),
  });
const markOf = (content) => createHash('sha256').update(content).digest('hex');

/**
 * usage: the service of 06_usage. sender: of send.mjs. notAccepted: the names of the keys that a provider refused since the
 * start. stages(): what the stages give, see calls.mjs. excludedOf(code): the models that a project does not allow.
 */
export function configuration({ database, now, activity, access, usage, sender, notAccepted, stages, excludedOf }) {
  /** { row, revision: its row, content }, or undefined before the first start with an owner. source: also a transaction. */
  const current = (source = database) => {
    const row = store.findConfiguration(source);
    if (!row) return undefined;
    const revision = store.findRevision(source, row.id, row.revision);
    return { row, revision, content: JSON.parse(revision.content) };
  };
  const needed = (source) => {
    const found = current(source);
    if (!found) throw new Refusal(422, 'not_loaded', 'No models are loaded yet. They come with the next start of SIA.');
    return found;
  };
  const savedBy = ({ changed_at: at, changed_by: by }) => ({ at, by: by === null ? null : access.nameOfUser(by) });

  const stateOf = (model, prices) => {
    const price = prices.find((one) => one.model === model.model);
    const why = whyNotCallable(model, { price, isSet: sender.isSet });
    const isSet = sender.isSet(model.key_name);
    return {
      ...{ id: model.id, model_name: price?.full_name ?? model.model, provider: price?.provider ?? '' },
      key: isSet ? (notAccepted.has(model.key_name) ? 'not_accepted' : 'set') : 'not_set',
      can_be_called: why ? { ok: false, why } : { ok: true },
    };
  };

  /** number: of an earlier revision, or undefined for the current one. */
  const answer = (number, source = database) => {
    const { row } = needed(source);
    const shown = store.findRevision(source, row.id, number ?? row.revision);
    if (!shown) throw new Refusal(404, 'not_found', 'This revision does not exist.');
    const content = JSON.parse(shown.content);
    const prices = usage.priceList(source);
    const isEarlier = shown.number !== row.revision;
    return {
      data: {
        ...{ revision: revisionText(shown.number), version: row.version, locked: shown.first_used_at !== null },
        saved: savedBy(shown),
        revisions: store
          .allRevisions(source, row.id)
          .map((one) => ({ revision: revisionText(one.number), saved: savedBy(one) })),
        content,
        states: content.models.map((model) => stateOf(model, prices)),
        warnings: warningsOf(content),
        choices: {
          models: prices
            .filter(({ model, offered }) => offered || content.models.some((one) => one.model === model))
            .map(({ model, full_name: name, provider, prices: rows }) => ({
              ...{ model, name, provider, has_price: rows.length > 0 },
            })),
          // Several templates can belong to one stage. Who writes a rule chooses the stage once.
          stages: [...Map.groupBy(stages(), ({ stage }) => stage)]
            .sort(([a], [b]) => a - b)
            .map(([stage, list]) => ({ stage, name: STAGES[stage], chunks: list.flatMap(({ chunks }) => chunks()) })),
        },
      },
      can: {
        save: isEarlier
          ? { ok: false, why: 'This is an earlier revision. Only the current one can change.' }
          : { ok: true },
      },
    };
  };

  /** Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10). */
  const withRole = (person) => {
    const role = access.roleWith(person.id, CONFIGURE_FEATURE);
    if (!role) throw new Refusal(403, 'not_allowed', ONLY_ADMINS);
    return { id: person.id, name: person.name, role };
  };
  const refuseMistakes = (content, known, prices) => {
    const fields = mistakesIn(content, { known, prices });
    const [first] = Object.values(fields);
    if (first) throw new Refusal(422, 'RULE-CFG-18', 'Some fields are not filled in correctly.', { fields });
  };
  const conflict = ({ changed_at: at, changed_by: changedBy }, person) => {
    const by = changedBy === null ? 'SIA' : access.nameOfUser(changedBy);
    const text = `${changedBy === person.id ? 'You' : by} changed this in the meantime, so nothing was saved.`;
    return new Refusal(409, 'changed', text, { changed: { at, by } });
  };

  return {
    current,
    /** For calls: that of now, or a refusal. */
    needed,

    /** At a start: what comes with SIA. After that the file means nothing any more. No project has a limit then. */
    loadFirst() {
      const org = access.ownOrganization();
      if (org === undefined || current()) return; // a start follows the first person
      database.change((transaction) => {
        const stamp = { org, at: timeText(now()), by: null };
        const id = store.addConfiguration(transaction, stamp);
        const content = JSON.stringify(firstConfiguration);
        store.addRevision(transaction, { ...stamp, configuration: id, number: 1, content });
        const { models, rules } = firstConfiguration;
        activity.write(transaction, {
          ...{ action: LOAD, person: null, reason: FIRST_REASON },
          text: `loaded ${models.length} models with their use and ${rules.length} rules`,
        });
      });
    },

    /** RULE-RUN-05: { revision, mark } for the configuration of a run, or undefined while nothing is loaded. */
    configurationOf() {
      const found = current();
      return found && { revision: revisionText(found.row.revision), mark: markOf(found.revision.content) };
    },

    /** revision: r0.1, or undefined for the current one. */
    readModelConfiguration: (revision) => answer(revision && Number(revision.slice('r0.'.length))),

    /** given: { version, as_revision, content }, as in the contract. */
    saveModelConfiguration(person, { version, as_revision: asRevision, content: given }) {
      const content = cleaned(given);
      try {
        database.change((transaction) => {
          const by = withRole(person);
          const { row, revision, content: before } = needed(transaction);
          const isSame = withoutIds(content) === withoutIds(before);
          // Only the answer to the first request was lost (S03-4).
          if (isSame && row.version === version + 1 && row.changed_by === person.id) throw NOTHING_TO_SAVE;
          if (row.version !== version) throw conflict(row, person);
          refuseMistakes(
            content,
            before.models.map(({ id }) => id),
            usage.priceList(transaction),
          );
          if (isSame && !asRevision) throw NOTHING_TO_SAVE;
          // RULE-CFG-24: a revision that was used for a call never changes.
          const startsNext = asRevision || revision.first_used_at !== null;
          const number = startsNext ? row.revision + 1 : row.revision;
          const after = withIds(content);
          const text = JSON.stringify(after);
          const stamp = { at: timeText(now()), by: person.id };
          if (startsNext)
            store.addRevision(transaction, { ...stamp, org: row.org_id, configuration: row.id, number, content: text });
          else store.updateRevision(transaction, { ...stamp, id: revision.id, content: text });
          store.updateConfiguration(transaction, { ...stamp, id: row.id, revision: number });
          activity.write(transaction, {
            ...{ action: SAVE, person: by, text: `changed models and routing, ${revisionText(number)}` },
            changed: changesOf(before, after, [row.revision, number]),
          });
        });
      } catch (error) {
        if (error !== NOTHING_TO_SAVE) throw error;
      }
      return answer();
    },

    /** BR-CFG-11: with rules that are not saved. given: as in the contract. Sends and saves nothing. */
    tryPrompt({ content: given, kind, stage, chunk, characters, project }) {
      const content = cleaned(given);
      const prices = usage.priceList();
      refuseMistakes(
        content,
        needed().content.models.map(({ id }) => id),
        prices,
      );
      if (project !== null && !excludedOf(project))
        throw new Refusal(422, 'not_found', 'This project does not exist.', {
          fields: { project: 'This project does not exist.' },
        });
      const { rule, order } = choose(
        { kind, stage, chunk, characters },
        { content, prices, excluded: project === null ? [] : excludedOf(project), isSet: sender.isSet },
      );
      return {
        data: {
          rule,
          order: order.map(({ model, price, state, why }) => ({
            ...{ name: model.name, model_name: price.full_name, provider: price.provider, state, why },
          })),
        },
      };
    },

    /** Asks the provider about a key and a model. Nothing of a project is sent, and nothing is stored. */
    async checkKey({ key_name: name, model }) {
      if (!usage.priceList().some((one) => one.model === model)) {
        const text = 'This model is not in the price list.';
        throw new Refusal(422, 'RULE-CFG-18', text, { fields: { model: text } });
      }
      const result = await sender.checkKey(name, model);
      if (result === 'not_accepted') notAccepted.add(name);
      if (['works', 'no_model'].includes(result)) notAccepted.delete(name);
      return { data: { result, text: KEY_TEXTS[result] } };
    },
  };
}

/** For the entry: which models, and never a key name or a price. */
function changesOf(before, after, [from, to]) {
  const named = (list) => list.map(({ name }) => name).join(', ');
  const earlier = new Map(before.models.map((one) => [one.id, one]));
  const isOther = (one) => earlier.has(one.id) && JSON.stringify(earlier.get(one.id)) !== JSON.stringify(one);
  const count = ({ rules }) => `${rules.length} ${rules.length === 1 ? 'rule' : 'rules'}`;
  const hasOtherRules = JSON.stringify(before.rules) !== JSON.stringify(after.rules);
  return [
    { field: REVISION, before: revisionText(from), after: revisionText(to) },
    { field: ADDED, before: '', after: named(after.models.filter(({ id }) => !earlier.has(id))) },
    { field: CHANGED, before: '', after: named(after.models.filter(isOther)) },
    {
      field: REMOVED,
      before: named(before.models.filter(({ id }) => !after.models.some((one) => one.id === id))),
      after: '',
    },
    { field: RULES, before: hasOtherRules ? count(before) : '', after: hasOtherRules ? count(after) : '' },
  ].filter((one) => one.before !== one.after);
}
