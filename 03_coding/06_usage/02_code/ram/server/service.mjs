// The usage that SIA published last: by stage and outcome, and by session. Every rule about it is in this folder (ADR-010).
import { readFeature } from '../../packages/server/rights.mjs';
import contract from './contract.json' with { type: 'json' };

/** access, dashboard: the services of 04_user-access and 07_dashboard. */
export function usageService({ access }) {
  access.declareFeatures([readFeature(access.rolesInProject)]);
  const notBuilt = () => {
    throw new Error('Not built yet');
  };
  return { lostRows: () => [], readPublishedUsage: notBuilt, listUsageSessions: notBuilt };
}

/** The routes of usage in RAM. */
export const usageApi = (usage) => ({
  contract,
  handlers: {
    readPublishedUsage: ({ person, path }) => usage.readPublishedUsage(person, path.code),
    listUsageSessions: ({ person, path, query }) => usage.listUsageSessions(person, path.code, query),
  },
});
