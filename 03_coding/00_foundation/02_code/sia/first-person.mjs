// npm run sia:first-person makes the first platform admin of SIA, see the README.
import { firstPersonCommand } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { modulesOf } from './modules.mjs';

await firstPersonCommand('sia', modulesOf);
