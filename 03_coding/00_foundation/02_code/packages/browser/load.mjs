import { html } from './html.mjs';

/**
 * A page that needs an answer of the server first. Until then it shows grey bars, and after an error "Try again".
 * load(): asks. page(answer): the page. failed(error): another page for errors that it knows, or undefined.
 */
export const loadPage = ({ title, crumbs, load, page, failed = () => undefined }) => ({
  title,
  crumbs,
  content: html`<div class="card" role="status"><span class="sr">Loading</span>
    <div class="skel"></div><div class="skel"></div><div class="skel"></div></div>`,
  async after(_view, showPage) {
    try {
      showPage(page(await load()));
    } catch (error) {
      showPage(failed(error) ?? notLoaded({ title, crumbs, load, page, failed }, error));
    }
  },
});

/**
 * A page whose script comes only when somebody opens it (S07-5). load: () => import('...later.mjs') of its capability. title,
 * crumbs: until it is there. pageOf(module): the page.
 */
export const laterPage = ({ title, crumbs }, load, pageOf) => ({
  ...loadPage({ title, crumbs, load, page: pageOf }),
  async after(_view, showPage) {
    let module;
    try {
      module = await load();
    } catch {
      return showPage(notThere({ title, crumbs }));
    }
    return showPage(pageOf(module));
  },
});
/** Without a connection, without a session, or after an update of the server, which has other files. */
const notThere = ({ title, crumbs }) => ({
  ...{ title, crumbs },
  content: html`<div class="note bad" role="alert"><div><b>This page could not be loaded.</b> Try again. Text that you typed on other pages is not lost.</div><button data-again>Try again</button></div>`,
  after(view) {
    // The browser can remember that a script failed, and after an update only the whole application fits together.
    view.querySelector('[data-again]').onclick = () => location.reload();
  },
});

const notLoaded = (wanted, { message }) => ({
  title: wanted.title,
  crumbs: wanted.crumbs,
  content: html`<div class="note bad" role="alert"><div>${message}</div><button data-again>Try again</button></div>`,
  after(view, showPage) {
    view.querySelector('[data-again]').onclick = () => showPage(loadPage(wanted));
  },
});
