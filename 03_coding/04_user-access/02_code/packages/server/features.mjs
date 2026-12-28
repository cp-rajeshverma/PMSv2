// Makes roles and features known at start. What an admin changed later is never set back, except for locked features.
import { timeText } from '../../../../00_foundation/02_code/packages/database.mjs';
import { FEATURES, ROLES } from './roles.mjs';
import * as store from './store.mjs';

const ACTION = 'feature_update';
const FEATURE = /^[a-z_]+\.[a-z_]+$/;
const PARTS = ['code', 'name', 'module', 'roles', 'locked'];
// The names of what changed, in the entry.
const NEW_ROLES = 'New roles';
const CHANGED_ROLES = 'Changed roles';
const NEW = 'New features';
const CHANGED = 'Changed features';
const OFF = 'Features switched off';

export function featureList({ database, now, activity }) {
  const declared = new Map();
  let isSaved = false;
  activity.declare([{ action: ACTION, area: 'platform', fields: [NEW_ROLES, CHANGED_ROLES, NEW, CHANGED, OFF] }]);

  const declare = (list) => {
    for (const one of list) {
      checkDeclaration(one);
      if (isSaved) throw new Error(`The feature ${one.code} was declared after the features were saved`);
      if (declared.has(one.code)) throw new Error(`The feature ${one.code} is declared twice`);
      declared.set(one.code, { locked: false, ...one });
    }
  };
  declare(FEATURES);

  const stepsNow = () => [...roleSteps(database), ...featureSteps(database, [...declared.values()])];
  /** Saves what is new or different for the own organization, with one entry. Gives the names of all features. */
  const save = (owner) => {
    isSaved = true;
    // Before the first person there is no organization and no user, so there is nobody to ask for a role.
    const steps = owner ? stepsNow() : [];
    if (steps.length > 0) database.change((transaction) => carryOut(transaction, steps, { owner, now, activity }));
    return [...declared.keys()];
  };
  /** The same inside a change. */
  const saveIn = (transaction, owner) => {
    isSaved = true;
    const steps = stepsNow();
    if (steps.length > 0) carryOut(transaction, steps, { owner, now, activity });
  };
  return { declare, save, saveIn, has: (code) => declared.has(code) };
}

function checkDeclaration(feature) {
  const { code, name, module, roles = [], locked } = feature;
  if (!FEATURE.test(code)) throw new Error(`"${code}" is no name for a feature. It looks like run.publish`);
  const refuse = (what) => {
    throw new Error(`The feature ${code} ${what}`);
  };
  const unknown = Object.keys(feature).find((part) => !PARTS.includes(part));
  if (unknown) refuse(`has an unknown part "${unknown}"`);
  if (!name) refuse('has no name');
  if (!module) refuse('has no module');
  if ('locked' in feature && typeof locked !== 'boolean') refuse('has "locked" that is neither true nor false');
  if (roles.length === 0) refuse('belongs to no role');
  const wrong = roles.find((role) => !ROLES.some((one) => one.code === role));
  if (wrong) refuse(`names the role "${wrong}", which does not exist`);
}

/** What has to be written: { field, code, run(transaction, stamp) }. */
function roleSteps(database) {
  const known = new Map(store.allRoles(database).map((row) => [row.code, row]));
  const isSame = (row, { name, scope, isReviewer, order }) =>
    row.name === name && row.scope === scope && row.is_reviewer === +isReviewer && row.sort_order === order;
  return ROLES.flatMap((role) => {
    const { code } = role;
    const row = known.get(code);
    if (!row) return { field: NEW_ROLES, code, run: (to, stamp) => store.addRole(to, { ...role, ...stamp }) };
    if (isSame(row, role)) return [];
    return { field: CHANGED_ROLES, code, run: (to, stamp) => store.updateRole(to, { ...role, ...stamp }) };
  });
}

function featureSteps(database, declared) {
  const known = new Map(store.allFeatures(database).map((row) => [row.code, row]));
  const steps = [];
  for (const feature of declared) {
    const { code, roles } = feature;
    const row = known.get(code);
    if (!row) {
      const run = (transaction, stamp) => {
        store.addFeature(transaction, { ...feature, ...stamp });
        for (const role of roles) store.allow(transaction, { feature: code, role, ...stamp });
      };
      steps.push({ field: NEW, code, run });
      continue;
    }
    // Its roles come from a business rule, so they are always those of this build.
    const now = feature.locked ? store.rolesInMap(database, code) : roles;
    const missing = roles.filter((role) => !now.includes(role));
    const wrong = now.filter((role) => !roles.includes(role));
    const isSame = row.name === feature.name && row.module === feature.module && row.is_locked === +feature.locked;
    if (isSame && row.is_active === 1 && missing.length + wrong.length === 0) continue;
    const run = (transaction, stamp) => {
      store.updateFeature(transaction, { ...feature, ...stamp });
      for (const role of missing) store.allow(transaction, { feature: code, role, ...stamp });
      for (const role of wrong) store.disallow(transaction, { feature: code, role, ...stamp });
    };
    steps.push({ field: CHANGED, code, run });
  }
  const codes = new Set(declared.map(({ code }) => code));
  for (const { code } of [...known.values()].filter((row) => row.is_active === 1 && !codes.has(row.code))) {
    steps.push({
      field: OFF,
      code,
      run: (transaction, stamp) => store.switchFeatureOff(transaction, { code, ...stamp }),
    });
  }
  return steps;
}

function carryOut(transaction, steps, { owner, now, activity }) {
  const stamp = { org: owner.id, at: timeText(now()), by: null };
  const isFirst = store.allRoles(transaction).length === 0;
  for (const { run } of steps) run(transaction, stamp);
  const codes = Map.groupBy(steps, ({ field }) => field);
  activity.write(transaction, {
    action: ACTION,
    person: null,
    text: 'updated the list of what roles can do',
    reason: isFirst
      ? 'The roles and features of a new installation.'
      : 'This version has other roles or features than the one before.',
    changed: [...codes].map(([field, list]) => ({ field, before: '', after: list.map(({ code }) => code).join(', ') })),
  });
}
