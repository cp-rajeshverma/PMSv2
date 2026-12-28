// What people can be allowed to do with projects. Which role may do it is data afterwards.
const own = (code, name, roles, locked = false) => ({ code, name, module: '01_project', roles, locked });
const ADMINS = ['project_admin', 'platform_admin'];
const LOCKED = true;

/** everybody: the codes of all roles that somebody can have in a project. */
export const featuresOf = (everybody) => [
  own('project.list', 'See the list of projects', [...everybody, 'platform_admin']),
  own('project.read', 'Open the setup of a project', ADMINS),
  own('project.create', 'Create a project', ADMINS),
  own('project.update', 'Change the setup of a project', ADMINS),
  own('project.prepare', 'Get suggestions and check folders', ADMINS),
  own('project.send', 'Send a project for approval, and withdraw it', ADMINS),
  own('project.approve', 'Approve a project, or send it back', ['platform_admin'], LOCKED), // RULE-PRJ-16
  own('project.archive', 'Archive and restore a project', ADMINS, LOCKED), // RULE-PRJ-19
];
