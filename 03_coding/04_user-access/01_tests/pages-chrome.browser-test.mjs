import { accountTests } from './account-pages.mjs';
import { pagesTests } from './pages.mjs';
import { signInTests } from './sign-in-pages.mjs';

await pagesTests('Chrome', [...signInTests, ...accountTests]);
