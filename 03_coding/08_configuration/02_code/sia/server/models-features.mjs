// What people can be allowed to do with models and calls. Which role may do it is data afterwards, except for locked ones.
const own = (code, name, roles, locked = false) => ({ code, name, module: '08_configuration', roles, locked });
const LOCKED = true;
const ADMINS = ['project_admin', 'platform_admin'];
export const CALL_FEATURE = 'model.call';
export const ALLOW_FEATURE = 'model.allow';
export const LIMIT_FEATURE = 'model.limit';
export const CONFIGURE_FEATURE = 'model.configure';

export const MODEL_FEATURES = [
  own(CALL_FEATURE, 'Let SIA ask a model', [
    ...['sponsor', 'product_owner', 'business_analyst', 'team_member'],
    ...ADMINS,
  ]),
  own(ALLOW_FEATURE, 'Decide which models a project may use', ADMINS),
  own(LIMIT_FEATURE, 'Set the monthly limit for calls of a project', ['platform_admin'], LOCKED),
  own(CONFIGURE_FEATURE, 'Change models and the rules that choose one', ['platform_admin'], LOCKED),
];
