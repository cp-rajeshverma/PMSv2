import { askOnce } from '../../../../../00_foundation/02_code/packages/browser/api.mjs';

/** After signing in. Without it the person would be asked for the password again and again, without a word. */
export async function checkCookie() {
  try {
    await askOnce('/account');
  } catch (error) {
    if (error.code !== 'not_signed_in') throw error;
    throw new Error(
      'This browser does not keep the cookie for signing in. Allow cookies for this page, and try again.',
    );
  }
}
