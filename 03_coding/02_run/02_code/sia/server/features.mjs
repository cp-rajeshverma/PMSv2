// What people can be allowed to do with runs. Which role may do it is data afterwards.
const own = (code, name, roles, locked = false) => ({ code, name, module: '02_run', roles, locked });
const ADMINS = ['project_admin', 'platform_admin'];
const LOCKED = true; // BR-RUN-13
export const QUESTION_FEATURE = 'question.update';
const WRITERS = ['sponsor', 'product_owner', 'business_analyst', 'team_member', ...ADMINS]; // BR-VIS-12

/** everybody: the codes of all roles that somebody can have in a project. */
export const featuresOf = (everybody) => [
  own('run.read', 'See the runs of a project, and read and compare them', [...everybody, 'platform_admin']),
  own('run.start', 'Start a run', ADMINS, LOCKED),
  own('run.activate', 'Activate and deactivate a run', ADMINS, LOCKED),
  own('run.publish', 'Publish a run to RAM', ADMINS, LOCKED),
  own('run.delete', 'Delete a run', ADMINS, LOCKED),
  own(QUESTION_FEATURE, 'Change and answer the open questions of documents', WRITERS),
];
