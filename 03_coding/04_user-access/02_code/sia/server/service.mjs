import contract from './contract.json' with { type: 'json' };

/** The routes of user access in SIA. access: its service. An operation without a handler is not built yet. */
export function accessApi(access) {
  /** Hands over the cookie, and gives the rest as the answer. */
  const withCookie = ({ answer, cookie }, browser) => {
    browser.setCookie(cookie);
    return answer;
  };
  return {
    contract,
    handlers: {
      signIn: async ({ body, browser }) => withCookie(await access.signIn(body, browser), browser),
      signOut: ({ browser }) => withCookie(access.signOut(browser), browser),
    },
  };
}
