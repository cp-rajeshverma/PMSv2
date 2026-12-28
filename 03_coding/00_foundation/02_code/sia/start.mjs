import { join } from 'node:path';
import { projectApi } from '../../../01_project/02_code/sia/server/service.mjs';
import { accessApi } from '../../../04_user-access/02_code/sia/server/service.mjs';
import { runApplication } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

await runApplication('sia', (parts) => {
  const { access, projects } = modulesOf(parts);
  const { check, removeOld } = access;
  const pages = join(import.meta.dirname, 'pages');
  const apis = [accessApi(access), projectApi(projects)];
  const lostRows = () => [...access.lostRows(), ...projects.lostRows()];
  return { check, pages, features: access.saveFeatures(), apis, removeOld, lostRows };
});
