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

const notLoaded = (wanted, { message }) => ({
  title: wanted.title,
  crumbs: wanted.crumbs,
  content: html`<div class="note bad" role="alert"><div>${message}</div><button data-again>Try again</button></div>`,
  after(view, showPage) {
    view.querySelector('[data-again]').onclick = () => showPage(loadPage(wanted));
  },
});
