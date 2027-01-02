// What people can be allowed to do with reviews. Reading needs run.read of 02_run, which every role in a project has.
export const SEND_FEATURE = 'chunk.send_for_review';
export const REVIEW_FEATURE = 'chunk.review';

const module = '10_review';
/** Everybody who writes drafts (RULE-REV-03). */
const WRITERS = [
  ...['sponsor', 'product_owner', 'business_analyst', 'experience_designer', 'team_member'],
  ...['project_admin', 'platform_admin'],
];

/**
 * reviewers: the codes of the reviewer roles. Locked, because an admin decides nothing (RULE-REV-08, RULE-ACC-07). It only opens the
 * door: in which role somebody decides is checked inside the change.
 */
export const featuresOf = (reviewers) => [
  { code: SEND_FEATURE, name: 'Send a chunk for review', module, roles: WRITERS },
  { code: REVIEW_FEATURE, name: 'Validate a chunk or send it back', module, roles: reviewers, locked: true },
];
