import { accessApi } from '../../../04_user-access/02_code/sia/server/service.mjs';
import { runApplication } from '../packages/application.mjs';
import { modulesOf } from './modules.mjs';

await runApplication('sia', (parts) => {
  const { access } = modulesOf(parts);
  return { check: access.check, features: access.saveFeatures(), apis: [accessApi] };
});
