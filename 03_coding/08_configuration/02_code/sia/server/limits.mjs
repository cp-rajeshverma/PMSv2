// What a project may spend on calls in a month, and which models it allows (RULE-CFG-36 to 43, RULE-CFG-54).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { costOfTokens, costOrNone } from '../../../../06_usage/02_code/sia/server/service.mjs';
import { ALLOW_FEATURE, LIMIT_FEATURE } from './models-features.mjs';
import * as store from './models-store.mjs';

const LIMIT = 'call_limit';
const ALLOW = 'call_models';
export const LIMIT_ACTIONS = [
  { action: LIMIT, area: 'setup' },
  { action: ALLOW, area: 'setup' },
];
const DOLLAR = 1_000_000; // in millionths, as every amount here
const MORE_BYTES = 1000; // RULE-CFG-38: for what the provider adds to a prompt
const ONLY_LIMIT = 'Only a platform admin sets the limit.';
const ONLY_ALLOW = 'Only a project admin decides this.';
const ALL_PROJECTS = 100_000; // S03-7: every project, because a missing one could spend without anybody seeing it
/** Ends a change in which there is nothing to do. It would need an entry otherwise (AD-8). */
const NOTHING_TO_SAVE = new Error('Nothing was saved, because it is saved already');

/**
 * RULE-CFG-38: what a model can cost at most for this many bytes. price: of priceList of 06_usage. The prompt can have fewer
 * tokens than bytes, so each price that it can get counts, also when the one for long prompts is lower.
 */
export function highestCost({ prices }, { bytes, longest_answer: output }) {
  const input = bytes + MORE_BYTES;
  const possible = prices.filter(({ prompt_over: over }) => over === 0 || input > over);
  return Math.max(...possible.map((row) => costOfTokens([{ ...row, prompt_over: 0 }], { input, output })));
}

/** RULE-CFG-37: the month on the clock of the server: { name: 2026-12, from, to }, as times in UTC. */
export function monthOf(now) {
  const [year, month] = [now.getFullYear(), now.getMonth()];
  const first = (more) => timeText(new Date(year, month + more, 1));
  return { name: `${year}-${String(month + 1).padStart(2, '0')}`, from: first(0), to: first(1) };
}

const NOTHING_SAVED = {
  version: 0,
  monthly_limit: null,
  limit_set_at: null,
  limit_set_by: null,
  excluded_models: '[]',
};

/** configuration: of configuration.mjs. usage: the service of 06_usage. */
export function limits({ database, now, activity, access, projects, usage, configuration }) {
  const settingOf = (project, source = database) => store.findSetting(source, project) ?? NOTHING_SAVED;
  const excludedIn = (setting) => JSON.parse(setting.excluded_models);

  /** { limit: in dollars or null, spent, held } of now. project: its id. source: also a transaction. */
  const amountsOf = (project, source = database) => {
    const { from, to } = monthOf(now());
    return {
      limit: settingOf(project, source).monthly_limit,
      spent: usage.spentIn(project, { from, to }, source),
      held: store.heldOf(source, { project, from }),
    };
  };
  /** RULE-CFG-39. What this call holds for a model that writes now has to be released before. */
  const fits = ({ limit, spent, held }, highest) => limit !== null && spent + held + highest <= limit * DOLLAR;

  /** RULE-CFG-41, 42: off, on, warning or reached. prices: priceList. */
  const stateOf = (amounts, { content, prices }) => {
    if (amounts.limit === null) return 'off';
    const used = new Set(content.rules.flatMap(({ use }) => use));
    const cheapest = content.models
      .filter(({ id }) => used.has(id))
      .map((model) => ({ model, price: prices.find((one) => one.model === model.model) }))
      .filter(({ price }) => price?.prices.length > 0)
      .map(({ model, price }) => highestCost(price, { bytes: 0, longest_answer: model.longest_answer }));
    const hasReached = cheapest.length > 0 ? !fits(amounts, Math.min(...cheapest)) : !fits(amounts, 0);
    if (hasReached) return 'reached';
    return amounts.spent * 100 >= amounts.limit * DOLLAR * 80 ? 'warning' : 'on';
  };

  /** Every model that a rule can use or that the project excludes, by name. */
  const modelsOf = (excluded, { content, prices }) => {
    const used = new Set(content.rules.flatMap(({ use }) => use));
    const inRules = content.models.filter(({ id }) => used.has(id));
    const codes = new Set([...inRules.map(({ model }) => model), ...excluded]);
    return prices
      .filter(({ model }) => codes.has(model))
      .map(({ model, full_name: name, provider }) => ({
        ...{ model, name, provider },
        data_note: inRules.find((one) => one.model === model && one.data_note)?.data_note ?? '',
        allowed: !excluded.includes(model),
      }));
  };

  const answer = (person, code, source = database) => {
    const project = projects.findProject(code);
    const setting = settingOf(project.id, source);
    const about = { content: configuration.needed(source).content, prices: usage.priceList(source) };
    const amounts = amountsOf(project.id, source);
    const state = stateOf(amounts, about);
    const sees = access.seesCost(person.id, project); // RULE-CFG-43
    const closed = whyClosed(code);
    const may = (feature, why) => {
      const text = access.mayUse(person.id, feature, project) ? closed : why;
      return text ? { ok: false, why: text } : { ok: true };
    };
    return {
      data: {
        ...{ project: code, version: setting.version, month: monthOf(now()).name },
        state: !sees && state === 'warning' ? 'on' : state,
        limit: sees ? amounts.limit : null,
        limit_set:
          sees && setting.limit_set_at !== null
            ? { at: setting.limit_set_at, by: access.nameOfUser(setting.limit_set_by) }
            : null,
        ...{ spent: sees ? costOrNone(amounts.spent) : null, held: sees ? costOrNone(amounts.held) : null },
        models: modelsOf(excludedIn(setting), about),
      },
      can: { limit: may(LIMIT_FEATURE, ONLY_LIMIT), models: may(ALLOW_FEATURE, ONLY_ALLOW) },
    };
  };
  /** Why nothing about this project can change now, or undefined. */
  const whyClosed = (code) => {
    try {
      projects.requireApproved(code);
      return undefined;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return error.message;
    }
  };

  /** What both saves have in common. work({ setting, project, stamp }): gives the text of the entry, or null when it is saved already. */
  const save = (person, code, { version, feature, why, action, isSaved }, work) => {
    try {
      database.change((transaction) => {
        const role = access.roleWith(person.id, feature, projects.findProject(code)); // again (RULE-ACC-10)
        if (!role) throw new Refusal(403, 'not_allowed', why);
        const project = projects.requireApproved(code);
        const setting = settingOf(project.id, transaction);
        // Only the answer to the first request was lost (S03-4).
        if (isSaved(setting) && setting.version === version + 1 && setting.changed_by === person.id)
          throw NOTHING_TO_SAVE;
        if (setting.version !== version) throw conflict(setting, person);
        if (isSaved(setting)) throw NOTHING_TO_SAVE;
        const stamp = { project: project.id, at: timeText(now()), by: person.id };
        if (setting === NOTHING_SAVED) store.addSetting(transaction, { ...stamp, org: project.org_id });
        const text = work(transaction, { setting, stamp });
        activity.write(transaction, {
          ...{ action, person: { id: person.id, name: person.name, role }, text },
          project: { id: project.id, code },
        });
      });
    } catch (error) {
      if (error !== NOTHING_TO_SAVE) throw error;
    }
    return answer(person, code);
  };
  const conflict = ({ changed_at: at, changed_by: changedBy }, person) => {
    if (at === undefined) return new Refusal(409, 'changed', 'This changed in the meantime, so nothing was saved.');
    const by = access.nameOfUser(changedBy);
    const text = `${changedBy === person.id ? 'You' : by} changed this in the meantime, so nothing was saved.`;
    return new Refusal(409, 'changed', text, { changed: { at, by } });
  };

  return {
    amountsOf,
    fits,
    /** The codes of the models that a project does not allow. project: its id. */
    excludedOf: (project, source) => excludedIn(settingOf(project, source)),

    readProjectCalls: (person, code) => answer(person, code),

    /** limit: whole dollars in a month, or null: no calls (RULE-CFG-36). */
    saveLimit(person, code, { version, limit }) {
      const isSaved = ({ monthly_limit: saved }) => saved === limit;
      const about = { version, isSaved, feature: LIMIT_FEATURE, why: ONLY_LIMIT, action: LIMIT };
      return save(person, code, about, (transaction, { setting, stamp }) => {
        store.setLimit(transaction, { ...stamp, limit });
        // RULE-ACT-10: an entry has no amount. The page has it, with person and time.
        const { monthly_limit: before } = setting;
        if (limit === null) return 'switched off calls by SIA';
        const did = before === null ? 'set' : limit > before ? 'raised' : 'lowered';
        return `${did} the monthly limit for calls by SIA`;
      });
    },

    /** excluded: the whole list of codes (RULE-CFG-54). It counts from the next call on. */
    saveAllowedModels(person, code, { version, excluded }) {
      const wanted = excluded.toSorted();
      const isSaved = (setting) => JSON.stringify(excludedIn(setting)) === JSON.stringify(wanted);
      const about = { version, isSaved, feature: ALLOW_FEATURE, why: ONLY_ALLOW, action: ALLOW };
      return save(person, code, about, (transaction, { setting, stamp }) => {
        const names = new Map(usage.priceList(transaction).map(({ model, full_name: name }) => [model, name]));
        const unknown = wanted.find((model) => !names.has(model));
        if (unknown) {
          const text = 'This model does not exist.';
          throw new Refusal(422, 'RULE-CFG-21', text, { fields: { excluded: text } });
        }
        store.setExcluded(transaction, { ...stamp, excluded: wanted });
        const before = excludedIn(setting);
        const namesOf = (list) => list.map((model) => names.get(model)).join(', ');
        const [less, more] = [
          wanted.filter((one) => !before.includes(one)),
          before.filter((one) => !wanted.includes(one)),
        ];
        const parts = [less.length > 0 && `excluded ${namesOf(less)}`, more.length > 0 && `allowed ${namesOf(more)}`];
        return `${parts.filter(Boolean).join(' and ')} for the project`;
      });
    },

    /** For platform admins: every approved project, by customer and title. Without a customer it comes last. */
    listProjectCalls(person) {
      const about = { content: configuration.needed().content, prices: usage.priceList() };
      const compare = (a, b) => a.localeCompare(b, 'en');
      const { data } = projects.listProjects(person, { status: 'approved', limit: ALL_PROJECTS });
      return {
        data: data
          .map(({ code, title, customer }) => {
            const { id } = projects.findProject(code);
            const amounts = amountsOf(id);
            return {
              ...{ project: code, title, customer: customer || null, version: settingOf(id).version },
              ...{ state: stateOf(amounts, about), limit: amounts.limit },
              ...{ spent: costOrNone(amounts.spent), held: costOrNone(amounts.held) },
            };
          })
          .sort(
            (a, b) =>
              (a.customer === null) - (b.customer === null) ||
              compare(a.customer ?? '', b.customer ?? '') ||
              compare(a.title, b.title),
          ),
      };
    },
  };
}
