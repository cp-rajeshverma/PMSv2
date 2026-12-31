// npm run ram:first-person makes the first platform admin of RAM, see the README.
import { firstPersonCommand } from '../../../04_user-access/02_code/packages/server/service.mjs';
import { modulesOf } from './modules.mjs';

await firstPersonCommand('ram', modulesOf);
