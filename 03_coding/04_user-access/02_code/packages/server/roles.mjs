// The roles, and the features of this module. Which role may use which feature is data afterwards.
const reviewer = (code, name) => ({ code, name, scope: 'project', isReviewer: true });

/** In this order they are on the page, and the first one that allows an action is named in its entry (RULE-ACT-04). */
export const ROLES = [
  reviewer('sponsor', 'Sponsor'),
  reviewer('product_owner', 'Product owner'),
  reviewer('business_analyst', 'Business analyst'),
  reviewer('stakeholder', 'Stakeholder'),
  reviewer('module_sme', 'Module SME'),
  reviewer('architect', 'Architect'),
  reviewer('dev_lead', 'Dev lead'),
  reviewer('dba', 'DBA'),
  reviewer('experience_designer', 'Experience designer'),
  reviewer('qa', 'QA'),
  { code: 'project_admin', name: 'Project admin', scope: 'project' },
  { code: 'platform_admin', name: 'Platform admin', scope: 'platform' },
  { code: 'initiator', name: 'Initiator', scope: 'organization' },
  { code: 'team_member', name: 'Team member', scope: 'project' },
].map((role, index) => ({ isReviewer: false, ...role, order: index + 1 }));

const own = (code, name, roles, locked = false) => ({ code, name, module: '04_user-access', roles, locked });
const ADMINS = ['project_admin', 'platform_admin'];
const PLATFORM = ['platform_admin'];
const LOCKED = true;

export const FEATURES = [
  own('user.read', 'See users and their roles', [...ADMINS, 'initiator']),
  own('user.invite', 'Invite a user', [...ADMINS, 'initiator'], LOCKED),
  own('user.assign_role', 'Give and take away roles in a project', [...ADMINS, 'initiator'], LOCKED),
  own('user.send_link', 'Send an invitation or a link for a new password', [...ADMINS, 'initiator'], LOCKED),
  own('user.read_history', 'See the history of access', ADMINS),
  own('user.update', 'Correct the name of a user', PLATFORM),
  own('user.activate', 'Activate a user', PLATFORM, LOCKED),
  own('user.deactivate', 'Deactivate a user', PLATFORM, LOCKED),
  own('user.assign_platform_admin', 'Make or remove a platform admin', PLATFORM, LOCKED),
  own('role.change_features', 'Change what a role may do', PLATFORM, LOCKED),
  own('organization.read', 'See customers and their onboarding', ['platform_admin', 'initiator']),
  own('organization.create', 'Add a customer', PLATFORM),
  own('organization.update', 'Correct the name of a customer', PLATFORM),
  own('organization.name_initiator', 'Name the initiator of a customer', ADMINS, LOCKED),
  own('organization.finish_onboarding', 'Finish the onboarding of a customer', ['platform_admin', 'initiator'], LOCKED),
];
