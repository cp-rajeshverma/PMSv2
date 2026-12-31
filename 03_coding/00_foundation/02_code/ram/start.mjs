import { join } from 'node:path';
import { accessApi } from '../../../04_user-access/02_code/ram/server/service.mjs';
import { usageApi } from '../../../06_usage/02_code/ram/server/service.mjs';
import { dashboardApi } from '../../../07_dashboard/02_code/ram/server/service.mjs';
import { runApplication } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

await runApplication('ram', (parts) => {
  const { access, dashboard, usage } = modulesOf(parts);
  const { check, removeOld } = access;
  return {
    ...{ check, removeOld, begin: dashboard.begin, features: access.saveFeatures() },
    pages: join(import.meta.dirname, 'pages'),
    apis: [accessApi(access), dashboardApi(dashboard), usageApi(usage)],
    lostRows: () => [...access.lostRows(), ...dashboard.lostRows(), ...usage.lostRows()],
  };
});
