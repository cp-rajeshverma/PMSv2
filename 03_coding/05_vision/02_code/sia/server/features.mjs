// What people can be allowed to do with the vision. Which role may do it is data afterwards.
export const SAVE_FEATURE = 'vision.save';

/** Reading needs run.read of 02_run, which every role in a project has. */
export const FEATURES = [
  {
    code: SAVE_FEATURE,
    name: 'Answer the questions of the vision and draft it',
    module: '05_vision',
    roles: ['sponsor', 'product_owner', 'business_analyst', 'team_member', 'project_admin', 'platform_admin'], // BR-VIS-12
  },
];
