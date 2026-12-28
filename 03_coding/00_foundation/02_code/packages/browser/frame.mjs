// The frame around every page: top bar, navigation, title, content. It knows nothing about SIA or RAM.
import { html, show } from './html.mjs';
import { icon } from './icons.mjs';
import { keepSetting, setting } from './keep.mjs';
import { choosePalette, PALETTES, palette, switchTheme } from './look.mjs';
import { messagePlace, say, takeMessage } from './message.mjs';

const $ = (selector) => document.querySelector(selector);
const NOT_FOUND = {
  crumbs: ['Not found'],
  title: 'Page not found',
  content: html`<div class="state"><h2>This page does not exist</h2>
    <p>The address may be old, or the item may have been deleted.</p>
    <a class="btn" href="#/">Go to the first page</a></div>`,
};

/**
 * Shows the page that the address names, now and whenever the part after "#" changes.
 * name, longName: of the application. user: { name, role }, left out before sign-in: then there is no navigation.
 * nav: [{ label, items: [{ href, label }] }].
 * account: what the menu of the person offers, { links: [{ href, label }], signOut }.
 * home: the first page. routes: [[/^\/runs$/, (...found) => page]].
 * page: { crumbs, title, intro, content: html`...`, after(view, showPage) }. after: makes it work, once it is shown.
 * showPage(page): puts another one in its place, for example when an answer has arrived.
 */
export function openFrame({ name, longName, user, nav = [], account, home = '#/', routes }) {
  document.body.classList.toggle('bare', !user);
  show(document.body, frameOf({ name, longName, user, account }));
  $('.skip').onclick = () => $('#view h1').focus();
  $('#themebtn').onclick = switchTheme;
  $('#palette').onchange = ({ target }) => choosePalette(target.value);
  if (user) startNavigation();
  if (user) startAccountMenu(account);

  const focusTitle = () => $('#view h1').focus({ preventScroll: true });
  let visit = 0;
  const showPage = (page, path) => {
    const { title, intro, content, crumbs = [], after } = page;
    show($('.crumb'), html`<ol>${crumbs.map((crumb) => html`<li>${crumb}</li>`)}</ol>`);
    $('.crumb li:last-child')?.setAttribute('aria-current', 'page');
    const head = html`<div class="head"><div><h1 tabindex="-1">${title}</h1>${intro && html`<p>${intro}</p>`}</div></div>`;
    show($('#view'), html`${head}${content}`);
    if (user) show($('#side'), navigationOf(nav, path));
    document.title = `${title} · ${name}`;
    const thisVisit = visit;
    after?.($('#view'), (next) => {
      if (thisVisit !== visit) return; // the person is on another page already
      showPage(next, path);
      focusTitle();
    });
  };
  const render = () => {
    visit += 1;
    if (['', '#/'].includes(location.hash)) history.replaceState(history.state, '', home);
    const path = location.hash.slice(1);
    showPage(pageAt(routes, path), path);
  };
  addEventListener('hashchange', () => {
    render();
    scrollTo(0, 0);
    focusTitle();
  });
  render();
  const message = takeMessage();
  // A moment later: screen readers read only what changes in a place that they know already.
  if (message) setTimeout(() => say(message), 100);
}

function pageAt(routes, path) {
  for (const [pattern, page] of routes) {
    const found = pattern.exec(path);
    if (found) return page(...found.slice(1));
  }
  return NOT_FOUND;
}

const frameOf = ({ name, longName, user, account }) => html`
  <button class="skip primary">Skip to content</button>
  <header class="bar">
    ${user && html`<button class="icon" id="navbtn" aria-controls="side">${icon('menu')}</button>`}
    <nav class="apps" aria-label="Applications"><span class="app" aria-current="true">${name}</span></nav>
    <span class="long">${longName}</span><span class="fill"></span>
    <button class="icon" id="palbtn" popovertarget="palette" aria-label="Choose colour theme" title="Choose colour theme">${icon('palette')}</button>
    <button class="icon" id="themebtn" aria-label="Switch light or dark" title="Switch light or dark">${icon('theme')}</button>
    ${user && html`<button class="who" popovertarget="account" title="Your account">${icon('person')}<b>${user.name}<span>${user.role}</span></b><span class="sr">Your account</span></button>`}
  </header>
  ${user && accountMenu(user, account)}
  <div class="palette" id="palette" popover><fieldset><legend>Colour theme</legend>${paletteChoices()}</fieldset></div>
  <div class="shell">
    ${user && html`<nav class="side" id="side" aria-label="Main"></nav>`}
    <main id="main"><nav class="crumb" aria-label="Breadcrumb"></nav><div id="view"></div>
      <footer class="foot">${name} · ${longName}</footer></main>
  </div>
  <div class="scrim"></div>${messagePlace}`;

const accountMenu = ({ name, role }, { links }) => html`<div class="palette" id="account" popover>
  <p><b>${name}</b><br><span class="muted small">${role}</span></p>
  <ul class="list">${links.map(({ href, label }) => html`<li><a href="${href}">${label}</a></li>`)}
    <li><button class="quiet" data-sign-out>Sign out</button></li></ul></div>`;

function startAccountMenu({ signOut }) {
  const menu = $('#account');
  menu.addEventListener('click', ({ target }) => target.closest('a, button') && menu.hidePopover());
  menu.querySelector('[data-sign-out]').onclick = signOut;
}

const paletteChoices = () =>
  Object.entries(PALETTES).map(
    ([id, label]) => html`<label><input type="radio" name="palette" value="${id}"${id === palette() && html` checked`}>
      <span class="swatch ${id}"></span>${label}</label>`,
  );

const navigationOf = (groups, path) => {
  const isHere = (href) => href === `#${path}` || (href !== '#/' && `#${path}`.startsWith(`${href}/`));
  const link = ({ href, label }) =>
    html`<li><a href="${href}"${isHere(href) && html` aria-current="page"`}><span class="t">${label}</span></a></li>`;
  return html`${groups.map(
    ({ label, items }, index) =>
      html`<div class="grp" id="group${index}">${label}</div><ul aria-labelledby="group${index}">${items.map(link)}</ul>`,
  )}`;
};

/** On a wide screen the choice is remembered. On a narrow one the navigation is a drawer, closed at first. */
function startNavigation() {
  const { classList } = document.body;
  const button = $('#navbtn');
  const narrow = matchMedia('(max-width: 900px)');
  const sayState = () => {
    const isOpen = narrow.matches ? classList.contains('nav-open') : !classList.contains('nav-off');
    button.setAttribute('aria-expanded', String(isOpen));
    button.title = isOpen ? 'Hide navigation' : 'Show navigation';
    button.setAttribute('aria-label', button.title);
  };
  const reset = () => {
    classList.remove('nav-open');
    classList.toggle('nav-off', !narrow.matches && setting('navigation') === 'off');
    sayState();
  };
  button.onclick = () => {
    if (narrow.matches) classList.toggle('nav-open');
    else keepSetting('navigation', classList.toggle('nav-off') ? 'off' : 'on');
    sayState();
  };
  narrow.addEventListener('change', reset);
  $('.scrim').onclick = reset;
  $('#side').addEventListener('click', ({ target }) => {
    if (!target.closest('a')) return;
    const wasDrawer = classList.contains('nav-open');
    reset();
    if (wasDrawer) $('#view h1').focus(); // the link that had the focus is hidden now
  });
  document.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape' || !classList.contains('nav-open')) return;
    reset();
    button.focus();
  });
  reset();
}
