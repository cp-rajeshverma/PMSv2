/* SIARAM theme: page frame and shared behaviour. Knows nothing about SIA or RAM:
   each application passes its own name, navigation and screens to Shell.mount(). */
(function () {
  'use strict';
  const VERSION = '0.6.0';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (q, el = document) => el.querySelector(q);

  const PATHS = {
    menu: '<path d="M3 5h12M3 9h12M3 13h12"/>',
    theme: '<circle cx="9" cy="9" r="6.2"/><path d="M9 2.8a6.2 6.2 0 0 1 0 12.4z" fill="currentColor"/>',
    palette: '<path d="M9 2.5a6.5 6.5 0 1 0 0 13c1.2 0 1.6-.8 1.3-1.7-.4-1.200.3-2.100 1.500-2.100h1.700c1.200 0 2-.9 2-2.200C15.500 5.400 12.600 2.500 9 2.500z"/><path d="M6 8.500h.01M8 5.700h.01M11.300 6h.01"/>',
    print: '<path d="M5 6V2.5h8V6M5 13H3V6.5h12V13h-2M5 10.5h8v5H5z"/>',
    person: '<circle cx="9" cy="6" r="3"/><path d="M3.2 15.500c.6-3 2.900-4.500 5.800-4.500s5.200 1.500 5.800 4.500"/>',
    chev: '<path d="M7 4.5 11.5 9 7 13.5"/>'
  };
  const icon = n => `<svg class="ic" viewBox="0 0 18 18" aria-hidden="true">${PATHS[n]}</svg>`;

  /* Colour themes: DESIGN.md#colour-themes. The first is the default. */
  const PALETTES = { blue: 'Blue', teal: 'Teal', plum: 'Plum', slate: 'Slate' };

  /* One status vocabulary for both applications: EXPERIENCE.md#status-vocabulary */
  const STATUS = {
    'Not started': ['', '○'], 'Draft': ['warn', '✎'], 'In progress': ['warn', '◐'], 'In review': ['info', '◔'],
    'Validated': ['ok', '✓'], 'Approved': ['ok', '✓'], 'Completed': ['ok', '✓'], 'Active': ['ok', '●'], 'Inactive': ['', '○'], 'Archived': ['', '▣'], 'Invited': ['info', '◔'], 'Blocked': ['bad', '✕'],
    'Rework': ['bad', '↺'], 'Needs regeneration': ['bad', '⟳'],
    'Pass': ['ok', '✓'], 'Conditional': ['warn', '◆'], 'Fail': ['bad', '✕'],
    'Go': ['ok', '✓'], 'No-go': ['bad', '✕'], 'Awaiting decision': ['info', '◔'],
    'Blocking': ['bad', '✕'], 'Warning': ['warn', '◆'], 'Passed': ['ok', '✓'],
    'Not reviewed': ['nodata', '–'], 'Not measured yet': ['nodata', '–'], 'No rubric yet': ['nodata', '–'], 'Not applicable': ['nodata', '–']
  };
  function badge(status, text) {
    const s = STATUS[status];
    if (!s) throw new Error('Unknown status: ' + status);
    return `<span class="badge ${s[0]}"><span aria-hidden="true">${s[1]}</span>${esc(text || status)}</span>`;
  }
  const mark = status => `<span class="mark ${STATUS[status][0]}" aria-hidden="true">${STATUS[status][1]}</span><span class="sr">${esc(status)}</span>`;

  function state({ title, text, action = '' }) {
    return `<div class="state"><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;
  }
  const loading = what => `<div class="card" role="status"><span class="sr">Loading ${esc(what)}</span>${[60, 95, 88, 92, 70].map(w => `<div class="skel" style="width:${w}%"></div>`).join('')}</div>`;

  let toastTimer;
  function toast(text) {
    const t = $('.toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
  }

  /* One dialog at a time. body is trusted markup; everything else is escaped. */
  function dialog({ title, body, confirm, danger, onConfirm }) {
    const d = $('#dlg');
    d.innerHTML = `<form method="dialog"><h2 id="dlg-t">${esc(title)}</h2>${body}<div class="row"><button type="button" data-x>Cancel</button><button type="submit" class="${danger ? 'danger' : 'primary'}">${esc(confirm)}</button></div></form>`;
    $('[data-x]', d).onclick = () => d.close();
    $('form', d).onsubmit = e => { if (onConfirm(new FormData(e.target), d) === false) e.preventDefault(); };
    d.showModal();
  }

  /* Save (default) and Save as revision (optional) */
  const next = rev => rev.replace(/\d+$/, n => +n + 1);
  function saveBar({ rev, locked, blocked, because = 'it was validated or scored' }) {
    const why = blocked || (locked ? `${rev} is locked because ${because}. Saving starts ${next(rev)}.` : `Save updates ${rev}. Save as revision keeps ${rev} and starts ${next(rev)}.`);
    const off = blocked ? 'disabled' : '';
    return `<div class="save" role="group" aria-label="Save"><div class="why" id="why">${esc(why)}</div>
      <button data-save="${locked ? next(rev) : rev}" aria-describedby="why" class="primary" ${off}>Save</button>
      <button data-save="${next(rev)}" aria-describedby="why" ${off}>Save as revision</button></div>`;
  }

  /* Unsaved changes: a screen calls setDirty(true); leaving then asks first */
  let dirty = false;
  const setDirty = on => { dirty = on; }, isDirty = () => dirty;
  function leave(go) {
    if (!dirty) return go();
    dialog({ title: 'Leave without saving?', confirm: 'Leave without saving', danger: true, body: '<p>Your changes on this page are not saved and will be lost.</p>', onConfirm: () => { dirty = false; go(); } });
  }
  addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

  function mount(cfg) {
    const root = document.documentElement;
    /* Keys carry the application id, so the two never read each other's settings */
    const key = k => `${cfg.id}.${k}`;
    const store = {
      get: k => { try { return localStorage.getItem(key(k)); } catch { return null; } },
      set: (k, v) => { try { localStorage.setItem(key(k), v); } catch { /* private window */ } }
    };
    const osDark = matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => { root.dataset.theme = store.get('theme') || (osDark.matches ? 'dark' : 'light'); };
    applyTheme(); osDark.addEventListener('change', applyTheme);

    const applyPalette = () => { const p = store.get('palette'); root.dataset.palette = PALETTES[p] ? p : 'blue'; };
    applyPalette();

    /* cfg.apps has the same order in every application, so a name never changes place */
    const apps = cfg.apps.map(a => a.name === cfg.name ? `<span class="app" aria-current="true">${esc(a.name)}</span>` : a.url ? `<a class="app" href="${esc(a.url)}">${esc(a.name)}</a>` : '').join('');
    const mock = cfg.mockStates ? `<div class="mock" role="group" aria-label="Mockup controls"><b>Mockup</b><label for="mock">State</label><select id="mock">${cfg.mockStates.map(s => `<option>${esc(s)}</option>`).join('')}</select><span class="txt">Sample data. This bar is not part of the product.</span></div>` : '';
    document.body.className = mock ? 'has-mock' : '';
    document.body.innerHTML = `
      <button class="skip primary">Skip to content</button>
      <header class="bar">
        <button class="icon" id="navbtn" aria-controls="side">${icon('menu')}</button>
        <nav class="apps" aria-label="Applications">${apps}</nav>
        <span class="long">${esc(cfg.longName)}</span><span class="fill"></span>
        ${cfg.search ? `<span class="search"><label class="sr" for="q">${esc(cfg.search)}</label><input id="q" type="search" placeholder="${esc(cfg.search)}"></span>` : ''}
        ${cfg.print ? `<button class="icon" id="printbtn" aria-label="Print status report" title="Print status report">${icon('print')}</button>` : ''}
        <button class="icon" id="palbtn" popovertarget="palette" aria-label="Choose colour theme" title="Choose colour theme">${icon('palette')}</button>
        <button class="icon" id="themebtn" aria-label="Switch light or dark" title="Switch light or dark">${icon('theme')}</button>
        <button class="who" id="whobtn" popovertarget="account" title="Your account"></button>
      </header>
      <div class="palette" id="account" popover></div>
      <div class="palette" id="palette" popover><fieldset><legend>Colour theme</legend>${Object.entries(PALETTES).map(([id, name]) => `<label><input type="radio" name="palette" value="${id}" ${root.dataset.palette === id ? 'checked' : ''}><span class="swatch" style="background:var(--${id})"></span>${name}</label>`).join('')}</fieldset></div>
      <div class="shell"><nav class="side" id="side" aria-label="Main"></nav><main id="main"><nav class="crumb" aria-label="Breadcrumb"></nav><div id="view"></div>
        <footer class="foot">${esc(cfg.name)} · ${esc(cfg.longName)} · theme ${VERSION}</footer></main></div>
      <div class="scrim"></div><div class="toast" role="status" hidden></div>${mock}<dialog id="dlg" aria-labelledby="dlg-t"></dialog>`;

    const body = document.body, narrow = matchMedia('(max-width: 900px)'), navbtn = $('#navbtn');
    if (store.get('nav') === 'off') body.classList.add('nav-off');
    const navLabel = () => {
      const open = narrow.matches ? body.classList.contains('nav-open') : !body.classList.contains('nav-off');
      navbtn.setAttribute('aria-expanded', open);
      navbtn.setAttribute('aria-label', open ? 'Hide navigation' : 'Show navigation');
      navbtn.title = open ? 'Hide navigation' : 'Show navigation';
    };
    const closeDrawer = () => { body.classList.remove('nav-open'); navLabel(); };
    navbtn.onclick = () => {
      if (narrow.matches) body.classList.toggle('nav-open');
      else { body.classList.toggle('nav-off'); store.set('nav', body.classList.contains('nav-off') ? 'off' : 'on'); }
      navLabel();
    };
    /* .nav-off is a wide-screen choice; the drawer has its own state */
    const syncNarrow = () => { body.classList.toggle('nav-off', !narrow.matches && store.get('nav') === 'off'); closeDrawer(); };
    narrow.addEventListener('change', syncNarrow); syncNarrow();
    $('.scrim').onclick = closeDrawer;
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && body.classList.contains('nav-open')) { closeDrawer(); navbtn.focus(); } });
    $('#themebtn').onclick = () => { store.set('theme', root.dataset.theme === 'dark' ? 'light' : 'dark'); applyTheme(); };
    $('#account').onclick = e => { if (e.target.closest('a')) $('#account').hidePopover(); };
    $('#palette').onchange = e => { store.set('palette', e.target.value); root.dataset.palette = e.target.value; };
    $('.skip').onclick = () => $('#view h1')?.focus();
    if (cfg.print) $('#printbtn').onclick = () => { location.hash = cfg.home; setTimeout(() => window.print(), 200); };

    const opened = new Set();
    let project = '', shown = location.hash;
    function navHtml(path, st) {
      const on = h => h === '#' + path || (h !== '#/' && ('#' + path).startsWith(h + '/'));
      const link = i => `<li><a href="${esc(i.href)}" ${on(i.href) ? 'aria-current="page"' : ''}>${i.mark ? mark(i.mark) : ''}<span class="t">${esc(i.label)}</span>${i.count ? `<span class="count">${i.count}<span class="sr"> ${esc(i.countLabel)}</span></span>` : ''}</a></li>`;
      const approved = cfg.projects(st).filter(p => p.status === 'Approved');
      if (!approved.some(p => p.name === project)) project = approved[0]?.name || '';
      const projects = `<div class="project"><label for="project">Project</label><select id="project" ${approved.length ? '' : 'disabled'}>${approved.map(p => `<option ${p.name === project ? 'selected' : ''}>${esc(p.name)}</option>`).join('') || '<option>No approved project</option>'}</select></div>`;
      return projects + cfg.nav(st).map((g, gi) => `${g.label ? `<div class="grp" id="g${gi}">${esc(g.label)}</div>` : ''}<ul ${g.label ? `aria-labelledby="g${gi}"` : ''}>${g.items.map(i => {
        if (!i.children) return link(i);
        const open = opened.has(i.label) || i.children.some(c => on(c.href));
        return `<li><button class="fold" aria-expanded="${open}" data-fold="${esc(i.label)}">${i.mark ? mark(i.mark) : ''}<span class="t">${esc(i.label)}</span><span class="chev">${icon('chev')}</span></button><ul ${open ? '' : 'hidden'}>${i.children.map(link).join('')}</ul></li>`;
      }).join('')}</ul>`).join('');
    }
    $('#side').addEventListener('change', e => {
      if (e.target.id !== 'project') return;
      const to = e.target.value; e.target.value = project;
      leave(() => { project = to; if (cfg.onProject) cfg.onProject(to); if (location.hash === cfg.home) render(true); else location.hash = cfg.home; });
    });
    $('#side').addEventListener('click', e => {
      const f = e.target.closest('.fold');
      if (f) {
        const open = f.getAttribute('aria-expanded') !== 'true';
        f.setAttribute('aria-expanded', open); f.nextElementSibling.hidden = !open;
        opened[open ? 'add' : 'delete'](f.dataset.fold);
      } else if (e.target.closest('a')) closeDrawer();
    });

    function render(moveFocus) {
      const path = location.hash.slice(1) || cfg.home.slice(1);
      const st = cfg.mockStates ? $('#mock').value : '';
      let hit;
      for (const [re, fn] of cfg.routes) { const m = path.match(re); if (m) { hit = fn({ params: m.slice(1), state: st, path }); break; } }
      hit = hit || { crumbs: ['Not found'], title: 'Page not found', html: state({ title: 'This page does not exist', text: 'The address may be old, or the item may have been deleted.', action: `<a class="btn" href="${cfg.home}">Go to the first page</a>` }) };
      $('.crumb').innerHTML = `<ol>${hit.crumbs.map(c => `<li>${Array.isArray(c) ? `<a href="${esc(c[1])}">${esc(c[0])}</a>` : esc(c)}</li>`).join('')}</ol>`;
      $('.crumb li:last-child')?.setAttribute('aria-current', 'page');
      $('#view').innerHTML = `<div class="head"><div><h1 tabindex="-1">${esc(hit.title)}</h1>${hit.intro ? `<p>${hit.intro}</p>` : ''}</div>${hit.actions ? `<div class="row noprint">${hit.actions}</div>` : ''}</div>${hit.html}`;
      const user = cfg.user(st);
      $('.who').innerHTML = `${icon('person')}<b>${esc(user.name)}<span>${esc(user.role)}</span></b><span class="sr">Your account</span>`;
      $('#account').innerHTML = `<p><b>${esc(user.name)}</b><br><span class="muted small">${esc(user.role)}</span></p><ul class="list">${(cfg.account || []).map(i => `<li><a href="${esc(i.href)}">${esc(i.label)}</a></li>`).join('')}</ul>`;
      /* Pages before sign-in show no navigation, no account and no project */
      body.classList.toggle('bare', Boolean(hit.bare));
      const top = $('#side').scrollTop; $('#side').innerHTML = navHtml(path, st); $('#side').scrollTop = top;
      document.title = `${hit.title} · ${cfg.name}`;
      if (hit.after) hit.after($('#view'));
      if (cfg.onRender) cfg.onRender(st, Boolean(hit.bare));
      if (moveFocus) { scrollTo(0, 0); $('#view h1').focus({ preventScroll: true }); }
    }
    addEventListener('hashchange', () => {
      const to = location.hash;
      if (dirty && to !== shown) { history.replaceState(null, '', shown || '#'); leave(() => { location.hash = to; }); return; }
      shown = to; render(true);
    });
    if (cfg.mockStates) $('#mock').onchange = () => render(false);
    render(false);
    return { render };
  }

  window.Shell = { VERSION, mount, esc, badge, state, loading, toast, dialog, saveBar, setDirty, isDirty, next, STATUS };
})();
