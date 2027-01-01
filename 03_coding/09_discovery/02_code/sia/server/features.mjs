// What people can be allowed to do with expectations and requirements. Which role may do it is data afterwards, except for the
// new features: only the product owner decides about them (RULE-DIS-16).
export const SAVE_FEATURE = 'expectation.save';
export const CONFIRM_FEATURE = 'requirement.confirm';
export const DECIDE_FEATURE = 'requirement.confirm_feature';

const module = '09_discovery';
const EVERYBODY_WITH_A_WISH = [
  ...['sponsor', 'product_owner', 'business_analyst', 'stakeholder', 'module_sme', 'team_member'],
  ...['project_admin', 'platform_admin'],
]; // RULE-DIS-46

/** Reading needs run.read of 02_run, which every role in a project has. */
export const FEATURES = [
  { code: SAVE_FEATURE, name: 'Write expectations and translate them', module, roles: EVERYBODY_WITH_A_WISH },
  { code: CONFIRM_FEATURE, name: 'Confirm requirements', module, roles: EVERYBODY_WITH_A_WISH },
  { code: DECIDE_FEATURE, name: 'Confirm or decline a new feature', module, roles: ['product_owner'], locked: true },
];
