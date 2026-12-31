// What people can be allowed to do with usage. That it is only for the own company cannot be data: a project admin of a
// customer has the feature too. So every function also asks "seesCost" (RULE-USE-19).
const own = (code, name, roles, locked = false) => ({ code, name, module: '06_usage', roles, locked });
const LOCKED = true;
export const PLATFORM_FEATURE = 'usage.read_platform';
export const PRICE_FEATURE = 'price.update';

/** everybody: the codes of all roles that somebody can have in a project. */
export const featuresOf = (everybody) => [
  own('usage.read', 'See tokens and cost of a project', [...everybody, 'platform_admin']),
  own('price.read', 'See the price list of the models', [...everybody, 'platform_admin']),
  own(PLATFORM_FEATURE, 'See tokens and cost of all projects', ['platform_admin'], LOCKED),
  own(PRICE_FEATURE, 'Change models and prices', ['platform_admin'], LOCKED),
];
