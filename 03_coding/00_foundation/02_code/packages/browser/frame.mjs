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
 * nav(): the menu, [{ label, items: [{ href, label, isHere }] }]. An entry is marked on its address and on everything below.
 * isHere(path): left out, or whether the entry is marked on the page with this path. When it says yes, no other entry is,
 * also when the address is below the other one.
 * selector(path): asked before nav, what stands above the menu on the page with this path: { label, options: [{ href, name }], value: the href of one of them, or
 * undefined, ask: the words for that, none: the words without any option }. Choosing one opens its address.
 * account: what the menu of the person offers, { links: [{ href, label }], signOut }.
 * home(): the address of the first page. routes: [[/^\/runs$/, (...found) => page]]. A page that is undefined does not exist.
 * page: { crumbs: ['...' or { href, label }], title, intro, actions, content: html`...`, after(view, showPage) }.
 * actions: buttons next to the title. after: makes it work, once it is shown.
 * showPage(page): puts another one in its place, for example when an answer has arrived.
 * leaving: { isAsked(), ask() }: whether the person has to be asked before another page comes, and the question.
 */
export function openFrame({
  name,
  longName,
  user,
  nav = () => [],
  selector,
  account,
  home = () => '#/',
  routes,
  leaving,
}) {
  document.body.classList.toggle('bare', !user);
  show(document.body, frameOf({ name, longName, user, account }));
  $('.skip').onclick = () => $('#view h1').focus();
  $('#themebtn').onclick = switchTheme;
  $('#palette').onchange = ({ target }) => choosePalette(target.value);
  if (user) startNavigation();
  if (user) startAccountMenu(account);

  const focusTitle = () => $('#view h1').focus({ preventScroll: true });
  let visit = 0;
  let shownPath;
  const sideNow = () => html`${selector && selectorOf(selector(shownPath))}${navigationOf(nav(), shownPath)}`;
  showNavigation = () => user && !isCovered && showSide(sideNow());
  const showPage = (page, path) => {
    const { title, intro, actions, content, crumbs = [], after } = page;
    const crumbOf = (one) => (one.href ? html`<a href="${one.href}">${one.label}</a>` : one);
    show($('.crumb'), html`<ol>${crumbs.map((crumb) => html`<li>${crumbOf(crumb)}</li>`)}</ol>`);
    $('.crumb li:last-child')?.setAttribute('aria-current', 'page');
    const head = html`<div class="head"><div><h1 tabindex="-1">${title}</h1>${intro && html`<p>${intro}</p>`}</div>${
      actions && html`<div class="row noprint">${actions}</div>`
    }</div>`;
    show($('#view'), html`${head}${content}`);
    shownPath = path;
    showNavigation();
    document.title = `${title} · ${name}`;
    const thisVisit = visit;
    after?.($('#view'), (next) => {
      if (thisVisit !== visit || isCovered) return; // the person is on another page already
      showPage(next, path);
      focusTitle();
    });
  };
  const render = () => {
    visit += 1;
    if (['', '#/'].includes(location.hash)) history.replaceState(history.state, '', home());
    const path = location.hash.slice(1);
    // Its place in the history of this tab. The list of the browser cannot be read.
    place = history.state?.place ?? (place === undefined ? 0 : place + 1);
    history.replaceState({ ...history.state, place }, '');
    showPage(pageAt(routes, path), path);
  };

  let place;
  let wanted; // where the person wants to go, while the address is on its way back
  /** The address has changed already. It goes back first, so that it fits the page while the question is there. */
  const goBack = () => {
    wanted = { hash: location.hash, place: history.state?.place };
    history.go(wanted.place === undefined ? -1 : place - wanted.place); // a new address has no place yet
  };
  const askToLeave = async () => {
    const goal = wanted;
    wanted = undefined;
    if (!goal || !(await leaving.ask())) return;
    if (goal.place === undefined) location.hash = goal.hash || '#/';
    else history.go(goal.place - place);
  };
  addEventListener('hashchange', () => {
    if (isCovered) return;
    if (history.state?.place === place) {
      askToLeave();
      return;
    }
    if (leaving?.isAsked()) {
      goBack();
      return;
    }
    render();
    scrollTo(0, 0);
    focusTitle();
  });
  showHome = () => {
    if (isCovered) return;
    history.replaceState(history.state, '', home());
    render();
    focusTitle();
  };
  render();
  const message = takeMessage();
  // A moment later: screen readers read only what changes in a place that they know already.
  if (message) setTimeout(() => say(message), 100);
}

let showHome = () => {};
/** Puts the first page in the place of the one that is open, which has no meaning any more. */
export const goHome = () => showHome();
let showNavigation = () => {};
/** For what the menu and the selector depend on: shows them as they are now, on the same page. */
export const refreshNavigation = () => showNavigation();
/** Keeps the place of the keyboard. */
function showSide(markup) {
  const side = $('#side');
  const { id, tagName } = side.contains(document.activeElement) ? document.activeElement : {};
  const href = document.activeElement?.getAttribute('href');
  const { scrollTop } = side;
  show(side, markup);
  side.scrollTop = scrollTop;
  if (tagName)
    [...side.querySelectorAll('a, select')]
      .find((one) => (id ? one.id === id : one.getAttribute('href') === href))
      ?.focus();
}

const counts = new Map(); // by the address of the entry: { count, words }
const countOf = (href) => {
  const { count, words } = counts.get(href) ?? {};
  const isShown = typeof count === 'string' ? count !== '' : count > 0;
  return isShown && html`<span class="count">${count}<span class="sr"> ${words}</span></span>`;
};
/**
 * Shows how much waits behind an entry of the navigation. count: a number, and 0 is not shown, or a text such as "2 of 4", and an
 * empty one is not shown. words: what it is, after the number.
 */
export function countInNavigation(href, count, words) {
  counts.set(href, { count, words });
  const place = $(`#side a[href="${href}"] [data-waits]`);
  if (place) show(place, html`${countOf(href)}`);
}

let isCovered = false;
/** For what would still open something on top of it. */
export const isPageCovered = () => isCovered;
/** Takes everything away that this page shows, for good. It can only be loaded again. */
export function coverPage({ name, title, text }) {
  if (isCovered) return;
  isCovered = true;
  document.body.className = 'bare';
  show(
    document.body,
    html`<main id="main"><div id="view"><div class="head"><div><h1 tabindex="-1">${title}</h1></div></div>
      <div class="card"><p class="above" role="alert">${text}</p><button class="primary" data-load>Load again</button></div></div></main>`,
  );
  document.title = `${title} · ${name}`;
  $('[data-load]').onclick = () => location.reload();
  $('#view h1').focus();
}

function pageAt(routes, path) {
  for (const [pattern, page] of routes) {
    const found = pattern.exec(path);
    if (found) return page(...found.slice(1)) ?? NOT_FOUND;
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

const selectorOf = ({
  label,
  options,
  value,
  ask,
  none,
}) => html`<div class="project"><label for="project">${label}</label>
  <select id="project"${options.length === 0 && html` disabled`}>${
    value === undefined && html`<option value="" selected>${options.length === 0 ? none : ask}</option>`
  }${options.map(
    ({ href, name }) => html`<option value="${href}"${href === value && html` selected`}>${name}</option>`,
  )}</select><p class="small muted" role="status" data-enter></p></div>`;

const navigationOf = (groups, path) => {
  const isBelow = (href) => href === `#${path}` || (href !== '#/' && `#${path}`.startsWith(`${href}/`));
  const own = groups.flatMap(({ items }) => items).find(({ isHere }) => path !== undefined && isHere?.(path));
  const isMarked = (item) => (own ? item === own : isBelow(item.href));
  const link = (item) => {
    const { href, label } = item;
    return html`<li><a href="${href}"${isMarked(item) && html` aria-current="page"`}><span class="t">${label}</span><span data-waits>${countOf(href)}</span></a></li>`;
  };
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
  // An arrow key or a letter changes a closed list at once. Then the page opens only with Enter, so everybody can reach
  // every project. While the list is open, the browser gives no keys to the page.
  let isByKey = false;
  const showWhereWeAre = (list) => {
    list.value = [...list.options].find((one) => one.defaultSelected).value;
    $('[data-enter]').textContent = '';
  };
  const choose = (list) => {
    const wanted = list.value;
    // Until the other page is there it says where the person is, because leaving can ask first.
    showWhereWeAre(list);
    reset();
    if (wanted) location.hash = wanted;
  };
  const isList = ({ id }) => id === 'project';
  const isHeld = (list) => $('[data-enter]').textContent !== '' && list.value !== '';
  $('#side').addEventListener('pointerdown', () => {
    isByKey = false;
  });
  $('#side').addEventListener('keydown', (event) => {
    const { target, key, altKey } = event;
    if (!isList(target)) return;
    isByKey = !altKey && key !== ' ' && (key.length === 1 || /^(Arrow|Page|Home|End)/.test(key));
    if (key !== 'Enter' || !isHeld(target)) return;
    event.preventDefault();
    choose(target);
  });
  $('#side').addEventListener('change', ({ target }) => {
    if (isByKey) $('[data-enter]').textContent = 'Press Enter to open it.';
    else choose(target);
  });
  $('#side').addEventListener('focusout', ({ target }) => {
    if (isList(target) && target.isConnected && isHeld(target)) showWhereWeAre(target);
  });
  document.addEventListener('keydown', ({ key }) => {
    if (key !== 'Escape' || !classList.contains('nav-open')) return;
    reset();
    button.focus();
  });
  reset();
}
