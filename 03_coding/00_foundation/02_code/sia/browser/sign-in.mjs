// The small script that everybody gets (AD-3). Nothing of the application may be imported here.
import { signInPages } from '../../../../04_user-access/02_code/packages/browser/sign-in/pages.mjs';
import { openFrame } from '../../packages/browser/frame.mjs';

openFrame({ name: 'SIA', longName: 'SDLC In Action', routes: signInPages({ name: 'SIA', other: 'RAM' }) });
