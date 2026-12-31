// The models that people can name, and what each costs (RULE-USE-11, 12, 14, 15).
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';
import { cleanLine, problemOf } from '../../../../00_foundation/02_code/packages/text.mjs';
import { amountOf, dollarsText, perTenOf, perTokenText } from './calculate.mjs';
import { PRICE_FEATURE } from './features.mjs';
import firstModels from './first-models.json' with { type: 'json' };
import * as store from './store.mjs';

const LOAD = 'model_load';
const ADD = 'model_add';
const UPDATE = 'model_update';
const PRICE = 'Price';
const OFFERED = 'Offered';
const CHARACTERS = 'Characters for one token';
const FIELDS = [PRICE, OFFERED, CHARACTERS]; // no amounts (RULE-ACT-10): the price list has them, with person and time
export const MODEL_ACTIONS = [
  { action: LOAD, area: 'platform' },
  { action: ADD, area: 'platform', fields: FIELDS },
  { action: UPDATE, area: 'platform', fields: FIELDS },
];
const FIRST_REASON = 'The first price list, which came with SIA';
const ONLY_ADMINS = 'Only a platform admin changes models and prices.';
const LONGEST = { provider: 40, name: 40, model_version: 20 };
const RATES = ['input', 'output', 'cache_read', 'cache_write_5m', 'cache_write_1h'];
/** Ends a change in which there is nothing to do. It would need an entry otherwise (AD-8). */
const NOTHING_TO_SAVE = new Error('Nothing was saved, because it is saved already');

/** Claude Opus 5.6. Some models have no version. */
export const modelName = ({ name, model_version: version }) => (version ? `${name} ${version}` : name);
const yes = (isActive) => (isActive === 1 ? 'Yes' : 'No');

/** A price of the contract as its rows. */
const rowsOf = ({ rates, long_prompt: long }) => {
  const row = (over, given) => ({
    prompt_over: over,
    ...Object.fromEntries(RATES.map((name) => [name, given[name] === null ? null : amountOf(given[name])])),
  });
  return [row(0, rates), ...(long ? [row(long.over, long.rates)] : [])];
};
const ratesOf = (row) =>
  Object.fromEntries(RATES.map((name) => [name, row[name] === null ? null : dollarsText(row[name])]));
const isSamePrice = (before, after) =>
  before.length === after.length &&
  after.every((row, index) => ['prompt_over', ...RATES].every((name) => row[name] === before[index][name]));

/** requireCost(person): refuses whoever may not see tokens and cost. */
export function models({ database, now, activity, access, requireCost }) {
  const savedPrice = (rows) => {
    const [normal, long] = rows;
    return {
      ...{ number: normal.number, since: normal.created_at },
      by: normal.created_by === null ? null : access.nameOfUser(normal.created_by),
      rates: ratesOf(normal),
      long_prompt: long ? { over: long.prompt_over, rates: ratesOf(long) } : null,
    };
  };
  /** The prices of a model as lists of rows, the newest first. */
  const pricesOf = (rows) => [...Map.groupBy(rows, ({ number }) => number).values()];
  const byName = (rows) =>
    rows
      .map((row) => ({ row, name: modelName(row) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.row.id - b.row.id);

  const answer = (person, from = database) => {
    const prices = Map.groupBy(store.allPrices(from), ({ model_id: model }) => model);
    const isAdmin = access.mayUse(person.id, PRICE_FEATURE);
    return {
      data: byName(store.allModels(from)).map(({ row }) => {
        const [price, ...earlier] = pricesOf(prices.get(row.id)).map(savedPrice);
        return {
          ...{ model: row.code, provider: row.provider, name: row.name, model_version: row.model_version },
          ...{ offered: row.is_active === 1, characters_per_token: perTokenText(row.characters_per_ten) },
          ...{ version: row.version, price, earlier },
        };
      }),
      can: { update: isAdmin ? { ok: true } : { ok: false, why: ONLY_ADMINS } },
    };
  };

  /** Again: the check was before the content arrived, and a role that was taken away counts at once (RULE-ACC-10). */
  const withRole = (person) => {
    requireCost(person);
    const role = access.roleWith(person.id, PRICE_FEATURE);
    if (!role) throw new Refusal(403, 'not_allowed', ONLY_ADMINS);
    return { id: person.id, name: person.name, role };
  };

  const add = (transaction, given, stamp) => {
    const { model: code, provider, name, model_version: modelVersion, characters_per_token: perToken, price } = given;
    const id = store.addModel(transaction, {
      ...{ ...stamp, code, provider, name, modelVersion, perTen: perTenOf(perToken) },
    });
    for (const row of rowsOf(price)) store.addPrice(transaction, { ...stamp, model: id, number: 1, row });
  };

  /** AD-9: who changed it and when. */
  const conflict = (row, person) => {
    const by = access.nameOfUser(row.changed_by);
    const who = row.changed_by === person.id ? 'You' : by;
    const text = `${who} changed this model in the meantime, so nothing was saved.`;
    return new Refusal(409, 'changed', text, { changed: { at: row.changed_at, by } });
  };

  return {
    /** At each start: the first price list of an installation. After that the file means nothing any more (RULE-USE-15). */
    loadFirst() {
      const org = access.ownOrganization();
      if (org === undefined || store.allModels(database).length > 0) return; // a start follows the first person
      database.change((transaction) => {
        for (const model of firstModels) add(transaction, model, { org, at: timeText(now()), by: null });
        activity.write(transaction, {
          ...{ action: LOAD, person: null, reason: FIRST_REASON },
          text: `loaded ${firstModels.length} models with their prices`,
        });
      });
    },

    /** The offered models for a list beside a pasted answer: [{ model, name }], by name. Without a price. */
    modelChoices: () =>
      byName(store.allModels(database).filter((row) => row.is_active === 1)).map(({ row, name }) => ({
        ...{ model: row.code, name },
      })),

    /**
     * For calls: every model with its price of now, by name: [{ model, full_name, provider, name, model_version, offered,
     * characters_per_ten, prices: the rows of the price }]. source: also a transaction.
     */
    priceList(source = database) {
      const prices = Map.groupBy(store.allPrices(source), ({ model_id: model }) => model);
      return byName(store.allModels(source)).map(({ row, name }) => ({
        ...{
          model: row.code,
          full_name: name,
          provider: row.provider,
          name: row.name,
          model_version: row.model_version,
        },
        ...{ offered: row.is_active === 1, characters_per_ten: row.characters_per_ten },
        prices: pricesOf(prices.get(row.id) ?? [])[0] ?? [],
      }));
    },

    /** Refuses a model that nobody can choose (RULE-USE-11). from: also a transaction. Gives its row with "prices". */
    requireOffered(code, from = database) {
      const row = store.findModel(from, code);
      if (row?.is_active !== 1) {
        const text = 'This model is not offered any more. Choose another one, or "Not stated".';
        throw new Refusal(422, 'RULE-USE-11', text, { fields: { model: text } });
      }
      return { ...row, prices: pricesOf(store.allPrices(from, row.id))[0] };
    },

    listModels(person) {
      requireCost(person);
      return answer(person);
    },

    /** given: as in the contract. change: the one of the request key. */
    addModel(person, given, change) {
      const values = { ...given, ...namesIn(given) };
      return change((transaction) => {
        const by = withRole(person);
        const { model: code } = values;
        if (store.findModel(transaction, code))
          throw new Refusal(422, 'RULE-USE-11', `There is a model with this name already: ${code}.`, {
            fields: { model: 'There is a model with this name already.' },
          });
        add(transaction, values, { org: access.ownerId(), at: timeText(now()), by: person.id });
        activity.write(transaction, {
          ...{ action: ADD, person: by, text: `added the model ${modelName(values)}` },
          changed: [
            { field: PRICE, before: '', after: '1' },
            { field: CHARACTERS, before: '', after: perTokenText(perTenOf(values.characters_per_token)) },
          ],
        });
        return answer(person, transaction);
      });
    },

    /** Everything that belongs to a model. given: { version, offered, characters_per_token, price }. */
    updateModel(person, code, { version, offered, characters_per_token: perToken, price }) {
      const [isActive, perTen, rows] = [offered ? 1 : 0, perTenOf(perToken), rowsOf(price)];
      try {
        database.change((transaction) => {
          const by = withRole(person);
          const row = store.findModel(transaction, code);
          if (!row) throw new Refusal(404, 'not_found', 'This model does not exist.');
          const [current] = pricesOf(store.allPrices(transaction, row.id));
          const hasPrice = isSamePrice(current, rows);
          const isSame = hasPrice && row.is_active === isActive && row.characters_per_ten === perTen;
          // Only the answer to the first request was lost (S03-4).
          if (isSame && row.version === version + 1 && row.changed_by === person.id) throw NOTHING_TO_SAVE;
          if (row.version !== version) throw conflict(row, person);
          if (isSame) throw NOTHING_TO_SAVE;
          const stamp = { at: timeText(now()), by: person.id };
          const { number } = current[0];
          store.updateModel(transaction, { ...stamp, id: row.id, perTen, isActive });
          if (!hasPrice)
            for (const one of rows)
              store.addPrice(transaction, { ...stamp, org: row.org_id, model: row.id, number: number + 1, row: one });
          activity.write(transaction, {
            ...{
              action: UPDATE,
              person: by,
              text: `changed the model ${modelName(row)}`,
            },
            changed: [
              { field: PRICE, before: String(number), after: String(hasPrice ? number : number + 1) },
              { field: OFFERED, before: yes(row.is_active), after: yes(isActive) },
              { field: CHARACTERS, before: perTokenText(row.characters_per_ten), after: perTokenText(perTen) },
            ].filter(({ before, after }) => before !== after),
          });
        });
      } catch (error) {
        if (error !== NOTHING_TO_SAVE) throw error;
      }
      return answer(person);
    },
  };
}

/** The names of a new model as they are saved. The contract has counted their characters already. */
function namesIn(given) {
  const names = Object.fromEntries(Object.keys(LONGEST).map((field) => [field, cleanLine(given[field])]));
  const wrong = Object.keys(LONGEST).filter(
    (field) => !(field === 'model_version' && names[field] === '') && problemOf(names[field], LONGEST[field]),
  );
  if (wrong.length > 0) {
    const text = (field) => `Enter one line with letters or numbers, up to ${LONGEST[field]} characters.`;
    throw new Refusal(400, 'wrong_input', 'Some fields are not filled in correctly.', {
      fields: Object.fromEntries(wrong.map((field) => [field, text(field)])),
    });
  }
  return names;
}
