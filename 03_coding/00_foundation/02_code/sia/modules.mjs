import { activityService } from '../../../03_activity-log/02_code/sia/server/service.mjs';
import { accessService } from '../../../04_user-access/02_code/packages/server/service.mjs';

/**
 * The modules of SIA, with the features of all of them declared but not saved. For the server and for
 * commands: a module that is missing here would lose its features when a command saves them.
 */
export function modulesOf({ database, now, settings }) {
  const activity = activityService({ now });
  const { ADDRESS: address, OWN_COMPANY: organization } = settings;
  const access = accessService({ app: 'sia', database, now, activity, address, organization });
  return { access };
}
