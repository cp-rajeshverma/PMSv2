// The names of the stages for ticks and tables. Code for browsers cannot use the list of the server, so a test compares both.
export const STAGES = [
  'Initiation & Governance',
  'Discovery & UX',
  'Business Requirements',
  'Solution Design',
  'Agile Planning',
  'Build',
  'Testing',
  'Release & Deployment',
  'Go-Live & Hypercare',
];
export const stageName = (stage) => `${stage} ${STAGES[stage]}`;
/** Of a rule in a pack, in the order of the lifecycle. */
export const ARTIFACTS = { vision: 'Vision', ux: 'UX', brd: 'BRD', design: 'Design', stories: 'Stories' };
