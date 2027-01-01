// What people can be allowed to do with packs and templates. Which role may do it is data afterwards, except for locked ones.
const own = (code, name, roles, locked = false) => ({ code, name, module: '08_configuration', roles, locked });
const LOCKED = true;
const ADMINS = ['project_admin', 'platform_admin'];
export const UPDATE_FEATURE = 'library.update';
export const OWN_FEATURE = 'library.update_project';

/** everybody: the codes of all roles that somebody can have in a project. Templates hold the prompts, so not everybody reads them. */
export const libraryFeatures = (everybody) => [
  own('library.read', 'Read compliance packs and save their files', [...everybody, 'platform_admin']),
  own('template.read', 'Read the templates and prompts of the stages', ADMINS),
  own(UPDATE_FEATURE, 'Change the packs and templates of the platform', ['platform_admin'], LOCKED),
  own(OWN_FEATURE, 'Change the packs and templates of a project', ADMINS),
];
