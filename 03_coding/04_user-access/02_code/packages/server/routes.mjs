/** What the routes of user access do, the same in both applications. access: its service. An operation without a handler is not built yet. */
export function accessHandlers(access) {
  /** Hands over the cookie, and gives the rest as the answer. */
  const withCookie = ({ answer, cookie }, browser) => {
    browser.setCookie(cookie);
    return answer;
  };
  return {
    signIn: async ({ body, browser }) => withCookie(await access.signIn(body, browser), browser),
    checkToken: ({ body, browser }) => access.checkToken(body, browser),
    signUp: async ({ body, browser }) => withCookie(await access.signUp(body, browser), browser),
    resetPassword: async ({ body, browser }) => withCookie(await access.resetPassword(body, browser), browser),
    getAccount: ({ person }) => access.getAccount(person),
    changePassword: ({ person, body }) => access.changePassword(person, body),
    signOutElsewhere: ({ person }) => access.signOutElsewhere(person),
    signOut: ({ browser }) => withCookie(access.signOut(browser), browser),
  };
}
