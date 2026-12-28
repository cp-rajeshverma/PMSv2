import { join } from 'node:path';
import { accessApi } from '../../../04_user-access/02_code/sia/server/service.mjs';
import { runApplication } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

await runApplication('sia', (parts) => {
  const { access } = modulesOf(parts);
  const { check, removeOld, lostRows } = access;
  const pages = join(import.meta.dirname, 'pages');
  return { check, pages, features: access.saveFeatures(), apis: [accessApi(access)], removeOld, lostRows };
});
