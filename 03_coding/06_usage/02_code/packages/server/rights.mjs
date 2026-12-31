// Who may see tokens and cost (RULE-USE-19), the same in SIA and in RAM.
import { Refusal } from '../../../../00_foundation/02_code/packages/refusal.mjs';

const ONLY_OWN = 'Tokens and cost are shown only to people of the company that runs this platform.';

/** everybody: the codes of all roles that somebody can have in a project. */
export const readFeature = (everybody) => ({
  ...{ code: 'usage.read', name: 'See tokens and cost of a project', module: '06_usage' },
  roles: [...everybody, 'platform_admin'],
});

/**
 * Beside the feature, in every function that a route asks: a project admin of a customer has the feature too. Refuses whoever
 * may not see it. Without a project a role in any of them counts.
 */
export const costCheck = (access) => (person, project) => {
  if (!access.seesCost(person.id, project)) throw new Refusal(403, 'not_allowed', ONLY_OWN);
};
