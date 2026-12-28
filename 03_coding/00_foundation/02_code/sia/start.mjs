import { activityService } from '../../../03_activity-log/02_code/sia/server/service.mjs';
import { accessService } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { accessApi } from '../../../04_user-access/02_code/sia/server/service.mjs';
import { runApplication } from '../packages/application.mjs';

await runApplication('sia', ({ database, now }) => {
  const activity = activityService({ now });
  const access = accessService({ app: 'sia', database, now, activity });
  return { check: access.check, features: access.saveFeatures(), apis: [accessApi] };
});
