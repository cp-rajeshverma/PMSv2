/* SIA and RAM mockup, capability 03_activity-log: who did what and when. All data is invented.
   SIA shows its own entries. RAM shows what SIA published, together with the entries RAM made itself. */
(function () {
  'use strict';
  const { esc, state } = Shell;
  const SIZE = 10; /* The product shows 50 on a page. The mockup shows fewer, so that the buttons can be tried */
  const NOW = '26 Dec 2026, 10:30', PUBLISHED = '24 Dec 2026, 18:30', MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const day = at => at.split(', ')[0], time = at => at.split(', ')[1];
  const iso = at => { const [d, m, y] = day(at).split(' '); return `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`; };
  const when = at => `${iso(at)} ${time(at)}`;

  const RAJESH = ['Rajesh V', 'project admin'], RAJESH_BA = ['Rajesh V', 'business analyst'], MEERA = ['Meera Shah', 'platform admin'], RAVI = ['Ravi Menon', 'product owner'], TOM = ['Tom Berg', 'dev lead'], SELF = ['SIA', 'by itself'];
  const SETUP = 'Project setup', RUNS = 'Runs', PEOPLE = 'People and roles', PLATFORM = 'Templates, packs and models', S0 = '0 Initiation & Governance', S1 = '1 Discovery & UX', S2 = '2 Business Requirements';
  const BRD = 'SIARAM-BRD-PROJECT', UXJ = 'SIARAM-UXJ-PROJECT', VIS = 'SIARAM-VISION-001';

  /* [time, [person, role], what, area, { project, run, doc or href, diff: [[field, before, after]], conf, about }]. No project: the whole platform. about: the person whose access changed */
  const P = { project: 'SIARAM' }, R3 = { ...P, run: 'RUN-003' }, R2 = { ...P, run: 'RUN-002' }, R1 = { ...P, run: 'RUN-001' };
  const SIA_LOG = [
    ['26 Dec 2026, 09:20', MEERA, 'changed models and routing', PLATFORM, { conf: 1, diff: [['Drafting', 'Model A, medium', 'Model A, large']] }],
    ['26 Dec 2026, 08:42', MEERA, 'blocked the account of Omar Haddad', PEOPLE, { about: 'omar-haddad', diff: [['Status', 'Active', 'Blocked']] }],
    ['25 Dec 2026, 16:05', RAJESH, 'invited Nina Park', PEOPLE, { ...P, about: 'nina-park', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Experience designer']] }],
    ['25 Dec 2026, 11:03', SELF, 'made Omar Haddad wait 15 minutes after 5 wrong passwords', PEOPLE, { about: 'omar-haddad' }],
    ['25 Dec 2026, 10:12', RAJESH_BA, 'saved BRD chunk B in r0.3', S2, { ...R3, doc: BRD }],
    ['25 Dec 2026, 09:31', TOM, 'sent BRD chunk C back: "Say what happens to open reviews."', S2, { ...R3, doc: BRD, diff: [['Status', 'In review', 'Needs regeneration']] }],
    ['24 Dec 2026, 18:30', RAJESH, 'published the run', RUNS, R3],
    ['24 Dec 2026, 17:40', RAVI, 'validated journey UJ-02', S1, { ...R3, doc: UXJ, diff: [['Status', 'In review', 'Validated']] }],
    ['24 Dec 2026, 17:22', RAVI, 'validated journey UJ-01', S1, { ...R3, doc: UXJ, diff: [['Status', 'In review', 'Validated']] }],
    ['23 Dec 2026, 15:48', RAJESH_BA, 'sent BRD chunk A for review', S2, { ...R3, doc: BRD, diff: [['Status', 'Draft', 'In review']] }],
    ['23 Dec 2026, 11:15', RAJESH, 'decided: a project code has three to six letters', S2, { ...R3, doc: BRD }],
    ['22 Dec 2026, 16:02', RAJESH_BA, 'saved BRD chunk A in r0.1', S2, { ...R3, doc: BRD }],
    ['22 Dec 2026, 09:55', RAJESH, 'changed the project and saved it as r0.2', SETUP, { ...P, conf: 1, href: '#/setup/SIARAM', diff: [['Compliance packs', 'DPDP', 'DPDP, ISO27001']] }],
    ['21 Dec 2026, 14:36', RAJESH_BA, 'saved journey UJ-02 in r0.2', S1, { ...R3, doc: UXJ }],
    ['19 Dec 2026, 12:10', RAVI, 'validated vision chunk E', S0, { ...R3, doc: VIS, diff: [['Status', 'In review', 'Validated']] }],
    ['18 Dec 2026, 09:06', RAJESH, 'started the run: "BRD with one use case per chunk"', RUNS, R3],
    ['18 Dec 2026, 09:05', RAJESH, 'deactivated the run, because RUN-003 was started', RUNS, R2],
    ['15 Dec 2026, 13:20', MEERA, 'changed the BRD template and saved it as r0.4', PLATFORM, { conf: 1 }],
    ['12 Dec 2026, 14:20', MEERA, 'made Elena Rossi the initiator of AISMITH', PEOPLE, { about: 'elena-rossi', diff: [['Initiator', 'No', 'Yes']] }],
    ['12 Dec 2026, 13:05', ['Elena Rossi', 'team member'], 'accepted the invitation', PEOPLE, { project: 'SDC', about: 'elena-rossi', diff: [['Status', 'Invited', 'Active']] }],
    ['12 Dec 2026, 11:10', RAJESH, 'invited Elena Rossi', PEOPLE, { project: 'SDC', about: 'elena-rossi', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Sponsor']] }],
    ['12 Dec 2026, 10:44', RAJESH, 'created the project as a draft', SETUP, { project: 'SDC', href: '#/setup/SDC' }],
    ['11 Dec 2026, 15:02', RAJESH, 'changed the roles of Tom Berg', PEOPLE, { ...P, about: 'tom-berg', diff: [['Reviews as', 'Dev lead', 'Architect, Dev lead']] }],
    ['9 Dec 2026, 14:21', RAJESH, 'started the run: "Second try with shorter journeys"', RUNS, R2],
    ['9 Dec 2026, 14:20', RAJESH, 'deactivated the run, because RUN-002 was started', RUNS, R1],
    ['2 Dec 2026, 11:20', ['Omar Haddad', 'team member'], 'accepted the invitation', PEOPLE, { ...P, about: 'omar-haddad', diff: [['Status', 'Invited', 'Active']] }],
    ['2 Dec 2026, 09:40', RAJESH, 'invited Omar Haddad', PEOPLE, { ...P, about: 'omar-haddad', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'QA']] }],
    ['1 Dec 2026, 10:15', RAJESH, 'started the run: "First attempt from the original idea"', RUNS, R1],
    ['30 Nov 2026, 17:32', TOM, 'accepted the invitation', PEOPLE, { ...P, about: 'tom-berg', diff: [['Status', 'Invited', 'Active']] }],
    ['30 Nov 2026, 17:15', RAVI, 'accepted the invitation', PEOPLE, { ...P, about: 'ravi-menon', diff: [['Status', 'Invited', 'Active']] }],
    ['30 Nov 2026, 17:04', RAJESH, 'invited Tom Berg', PEOPLE, { ...P, about: 'tom-berg', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Dev lead']] }],
    ['30 Nov 2026, 17:01', RAJESH, 'invited Ravi Menon', PEOPLE, { ...P, about: 'ravi-menon', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Product owner']] }],
    ['30 Nov 2026, 16:40', MEERA, 'approved the project', SETUP, { ...P, conf: 1, href: '#/setup/SIARAM', diff: [['Status', 'In review', 'Approved']] }],
    ['30 Nov 2026, 11:08', RAJESH, 'sent the project for approval', SETUP, { ...P, conf: 1, href: '#/setup/SIARAM', diff: [['Status', 'Draft', 'In review']] }],
    ['28 Nov 2026, 09:30', RAJESH, 'created the project as a draft', SETUP, { ...P, conf: 1, href: '#/setup/SIARAM' }]
  ];

  /* [time, [person, role], what, type, { ref, href, own }]. own: recorded in RAM itself */
  const TYPES = ['Commit', 'Decision', 'Status change', 'Working session', 'Review', 'Gate'];
  const RAM_LOG = [
    ['24 Dec 2026, 18:30', RAJESH, 'RUN-003 was published', 'Status change', { ref: 'RUN-003', href: '#/runs' }],
    ['24 Dec 2026, 18:22', TOM, 'Add the check for project codes', 'Commit', { ref: '4b1d9e2', mono: 1 }],
    ['24 Dec 2026, 17:40', RAVI, 'Journey UJ-02 was validated', 'Review', { ref: UXJ, href: '#/artifacts' }],
    ['24 Dec 2026, 17:22', RAVI, 'Journey UJ-01 was validated', 'Review', { ref: UXJ, href: '#/artifacts' }],
    ['24 Dec 2026, 12:05', TOM, 'Write approved documents into the project folder', 'Commit', { ref: 'c07a5f8', mono: 1 }],
    ['23 Dec 2026, 15:48', RAJESH_BA, 'BRD chunk A went from Draft to In review', 'Status change', { ref: BRD, href: '#/artifacts' }],
    ['23 Dec 2026, 15:47', RAJESH_BA, 'BRD chunk A drafted and corrected, 13:55 to 15:47', 'Working session', { ref: BRD, href: '#/artifacts' }],
    ['23 Dec 2026, 11:15', RAJESH, 'A project code has three to six letters', 'Decision', { ref: 'DEC-014', href: '#/decisions' }],
    ['22 Dec 2026, 16:02', RAJESH_BA, 'BRD chunk A first draft, 14:30 to 16:02', 'Working session', { ref: BRD, href: '#/artifacts' }],
    ['19 Dec 2026, 12:10', RAVI, 'Vision chunk E was validated', 'Review', { ref: VIS, href: '#/artifacts' }],
    ['18 Dec 2026, 10:20', RAJESH, 'Each BRD chunk covers one use case', 'Decision', { ref: 'DEC-013', href: '#/decisions' }],
    ['15 Dec 2026, 16:00', RAVI, 'Go for stage 1, Discovery & UX', 'Gate', { ref: 'Stage 1', href: '#/stage/1', own: 1 }],
    ['15 Dec 2026, 15:10', RAJESH, 'Stage 1 went from In progress to Completed', 'Status change', { ref: 'Stage 1', href: '#/stage/1' }],
    ['4 Dec 2026, 11:30', RAVI, 'Go for stage 0, Initiation & Governance', 'Gate', { ref: 'Stage 0', href: '#/stage/0', own: 1 }]
  ];
  /* Changes to people and roles in RAM. The Activity page never shows them, because customers read it. They are on the page of the person */
  const joined = { ...P, diff: [['Status', 'Invited', 'Active']] };
  const RAM_PEOPLE = [
    ['26 Dec 2026, 08:44', MEERA, 'blocked the account of Omar Haddad', { about: 'omar-haddad', diff: [['Status', 'Active', 'Blocked']] }],
    ['25 Dec 2026, 16:08', RAJESH, 'invited Nina Park', { ...P, about: 'nina-park', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Experience designer']] }],
    ['11 Dec 2026, 15:06', RAJESH, 'changed the roles of Tom Berg', { ...P, about: 'tom-berg', diff: [['Reviews as', 'Dev lead', 'Architect, Dev lead']] }],
    ['2 Dec 2026, 11:20', ['Omar Haddad', 'team member'], 'accepted the invitation', { ...joined, about: 'omar-haddad' }],
    ['2 Dec 2026, 10:50', TOM, 'accepted the invitation', { ...joined, about: 'tom-berg' }],
    ['2 Dec 2026, 10:31', RAVI, 'accepted the invitation', { ...joined, about: 'ravi-menon' }],
    ['2 Dec 2026, 09:48', RAJESH, 'invited Omar Haddad', { ...P, about: 'omar-haddad', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'QA']] }],
    ['2 Dec 2026, 09:46', RAJESH, 'invited Tom Berg', { ...P, about: 'tom-berg', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Dev lead']] }],
    ['2 Dec 2026, 09:45', RAJESH, 'invited Ravi Menon', { ...P, about: 'ravi-menon', diff: [['Role', 'No access', 'Team member'], ['Reviews as', 'Nothing', 'Product owner']] }],
    ['1 Dec 2026, 14:12', RAJESH, 'accepted the invitation', { ...joined, about: 'rajesh-v' }],
    ['1 Dec 2026, 13:58', MEERA, 'invited Rajesh V', { ...P, about: 'rajesh-v', diff: [['Role', 'No access', 'Project admin'], ['Reviews as', 'Nothing', 'Business analyst']] }]
  ].map(([at, who, text, more]) => [at, who, text, PEOPLE, more]);
  const entry = ([at, [who, role], text, kind, more]) => ({ at, who, role, text, kind, ...more });

  window.ActivityScreens = function ({ app, common, retry, level, current, hasRun = () => true, notice = () => '' }) {
    const sia = app === 'SIA', log = (sia ? SIA_LOG : [...RAM_LOG, ...RAM_PEOPLE]).map(entry);
    const newest = list => list.map((e, i) => [e, i]).sort(([a, i], [b, j]) => when(b.at).localeCompare(when(a.at)) || i - j).map(([e]) => e);
    const add = (text, more) => log.unshift({ at: NOW, who: 'Rajesh V', role: 'project admin', text, ...sia ? { project: current() } : {}, ...more });
    /* The latest entries of one run, for its own page */
    const ofRun = id => newest(log.filter(e => e.project === current() && e.run === id)).slice(0, 8);

    /* The history of one person. Without a list of project codes: everything, also changes to the account itself */
    const ofPerson = (id, codes) => newest(log.filter(e => e.about === id && (!codes || codes.includes(e.project))));

    /* The address carries the filters, so a filtered list can be linked: #/activity/run=RUN-003 */
    const KEYS = ['scope', 'text', 'kind', 'run', 'conf', 'until', 'page'];
    const read = q => { const p = new URLSearchParams(q || ''); return Object.fromEntries(KEYS.map(k => [k, p.get(k) || ''])); };
    const write = f => { const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v)); history.replaceState(null, '', `#/activity${String(p) ? '/' + p : ''}`); };

    function listPage({ params: [q], state: st }) {
      const page = { crumbs: sia ? ['Work', 'Activity'] : [['Overview', '#/'], 'Activity'], title: 'Activity', html: common(st, 'The activity log') };
      page.after = v => retry(v);
      if (page.html) return page;
      const f = read(q), top = level(st) === 'platform', member = level(st) === 'member', all = sia && top && f.scope === 'all';
      if (!all) f.scope = '';
      page.intro = sia ? 'The complete record of the work in SIA, for the team. Every change has an entry that nobody can change or delete.' : `The history of the project, for those who follow it and decide. SIA published its part on ${PUBLISHED}. Decisions made in RAM appear at once.`;
      /* Entries about people are for admins. Those without a project are for platform admins */
      const seen = newest(st === 'Empty' ? [] : log.filter(e => sia ? ((all || e.project === current()) && !(member && e.kind === PEOPLE)) : e.kind !== PEOPLE));
      if (!seen.length) {
        page.html = notice(st) + scopeBar(top, all) + state(sia ? { title: 'Nothing recorded yet', text: 'The first entry appears with the first change in this project.' } : { title: 'No activity published yet', text: 'It appears with the next publish in SIA.' });
        page.after = v => { retry(v); scopeEvents(v, f); };
        return page;
      }
      const kinds = sia ? [...new Set(seen.map(e => e.kind))].sort((a, b) => /^\d/.test(b) - /^\d/.test(a) || a.localeCompare(b)) : TYPES;
      const runs = [...new Set(seen.map(e => e.run).filter(Boolean))].sort().reverse();
      /* A value in the address that does not exist is ignored */
      if (!kinds.includes(f.kind)) f.kind = '';
      if (all || !runs.includes(f.run)) f.run = '';
      if (!/^\d{4}-\d\d-\d\d$/.test(f.until)) f.until = '';
      const n = k => seen.filter(e => e.kind === k).length;
      const option = (v, l, on) => `<option value="${esc(v)}" ${on === v ? 'selected' : ''}>${esc(l)}</option>`;
      page.html = `${notice(st)}${scopeBar(top, all)}
        <form class="card filters" role="search" aria-label="Filter the activity">
          <div class="field"><label for="f-text">Search</label><input id="f-text" name="text" type="search" value="${esc(f.text)}" placeholder="Person, document or word"></div>
          <div class="field"><label for="f-kind">${sia ? 'Area' : 'Type'}</label><select id="f-kind" name="kind">${option('', sia ? 'All areas' : 'All types', f.kind)}${kinds.map(k => option(k, `${k} (${n(k)})`, f.kind)).join('')}</select></div>
          ${sia && !all ? `<div class="field"><label for="f-run">Run</label><select id="f-run" name="run">${option('', 'All runs', f.run)}${runs.map(r => option(r, r, f.run)).join('')}</select></div>` : ''}
          <div class="field"><label for="f-until">Until</label><input id="f-until" name="until" type="date" value="${f.until}"></div>
          ${sia ? `<label class="pick"><input type="checkbox" name="conf" value="1" ${f.conf ? 'checked' : ''}><span>Only configuration changes</span></label>` : ''}
        </form><div id="hits"></div>`;
      page.after = v => listEvents(v, f, seen, { all, member });
      return page;
    }

    const scopeBar = (top, all) => sia && top ? `<div class="row" style="margin-bottom:12px"><span class="seg" role="group" aria-label="Which activity"><button data-scope="" aria-pressed="${!all}">This project</button><button data-scope="all" aria-pressed="${all}">Whole platform</button></span></div>` : '';
    function scopeEvents(v) {
      v.querySelectorAll('[data-scope]').forEach(b => { b.onclick = () => { write({ scope: b.dataset.scope }); dispatchEvent(new Event('hashchange')); document.querySelector(`[data-scope="${b.dataset.scope}"]`).focus(); }; });
    }

    function row(e, { all, member }) {
      const gone = sia && e.run && e.project === current() && !hasRun(e.run);
      const href = sia ? (gone || e.project !== current() ? '' : e.doc ? `#/runs/${e.run}/read/${e.doc}` : member ? '' : e.href) : e.href;
      const item = sia ? e.doc || (e.href && 'Open project') : e.ref;
      const link = !item ? '' : href ? `<a href="${esc(href)}">${esc(item)}</a>` : sia && !e.doc ? '' : `<span class="${e.mono ? 'mono' : ''}">${esc(item)}</span>`;
      const what = `${sia ? '' : `<span class="tag">${esc(e.kind)}</span> `}${esc(e.text)}${e.conf ? ' <span class="tag">Configuration</span>' : ''}${e.own ? ' <span class="tag">Recorded in RAM</span>' : ''}`;
      const diff = e.diff ? `<details><summary>What changed</summary><table><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>${e.diff.map(d => `<tr>${d.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></details>` : '';
      return `<tr><td class="num">${time(e.at)}</td><td>${esc(e.who)}<br><span class="muted">${esc(e.role)}</span></td><td class="what">${what}${diff}</td>${sia ? `<td>${esc(e.kind)}</td><td>${all ? esc(e.project || 'Platform') : gone ? `${e.run}<br><span class="muted">deleted</span>` : e.run ? `<a href="#/runs/${e.run}">${e.run}</a>` : '<span class="muted">None</span>'}</td>` : ''}<td>${link}</td></tr>`;
    }

    function listEvents(v, f, seen, who) {
      retry(v); scopeEvents(v);
      const form = v.querySelector('.filters'), hits = v.querySelector('#hits'), cols = sia ? 6 : 4;
      function show(focus) {
        const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
        const list = seen.filter(e => (!f.kind || e.kind === f.kind) && (!f.run || e.run === f.run) && (!f.conf || e.conf) && (!f.until || iso(e.at) <= f.until)
          && words.every(w => [e.who, e.role, e.text, e.kind, e.run, e.doc, e.ref, e.project].join(' ').toLowerCase().includes(w)));
        const pages = Math.max(1, Math.ceil(list.length / SIZE)), p = Math.min(pages, Math.max(1, parseInt(f.page, 10) || 1)), from = (p - 1) * SIZE;
        f.page = p > 1 ? String(p) : ''; write(f);
        const part = list.slice(from, from + SIZE), days = [...new Set(part.map(e => day(e.at)))], filtered = f.text || f.kind || f.run || f.conf || f.until;
        /* The same buttons above and below the list */
        const pager = where => pages > 1 ? `<div class="row pager" role="group" aria-label="Pages, ${where} the list"><button data-page="${p - 1}" ${p === 1 ? 'disabled' : ''}>Newer</button><button data-page="${p + 1}" ${p === pages ? 'disabled' : ''}>Older</button><span class="muted small">Page ${p} of ${pages}</span></div>` : '';
        hits.innerHTML = `<div class="row" style="margin-bottom:8px"><p id="count" role="status" tabindex="-1">${list.length ? `<b>${from + 1} to ${from + part.length}</b> of ${list.length}, newest first <span class="muted">· times in UTC+05:30</span>` : '<b>No entry</b> matches'}</p>${filtered ? '<button class="quiet" id="clear">Clear filters</button>' : ''}${pager('above')}</div>
          ${list.length ? `<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Activity"><table class="log"><thead><tr><th>Time</th><th>Who</th><th>What</th>${sia ? `<th>Area</th><th>${who.all ? 'Project' : 'Run'}</th>` : ''}<th>Item</th></tr></thead>
          ${days.map(d => `<tbody><tr class="day"><th scope="rowgroup" colspan="${cols}">${d}</th></tr>${part.filter(e => day(e.at) === d).map(e => row(e, who)).join('')}</tbody>`).join('')}</table></div></div>
          ${pager('below')}`
          : state({ title: 'No entry matches these filters', text: `${seen.length} entries are hidden by them.` })}`;
        hits.querySelectorAll('[data-page]').forEach(b => { b.onclick = () => { f.page = b.dataset.page; show(true); scrollTo(0, 0); }; });
        const c = hits.querySelector('#clear');
        if (c) c.onclick = () => { form.querySelectorAll('input:not([type=checkbox]), select').forEach(i => { i.value = ''; }); form.querySelectorAll('[type=checkbox]').forEach(i => { i.checked = false; }); take(); form.querySelector('input').focus(); };
        if (focus) hits.querySelector('#count').focus({ preventScroll: true });
      }
      const take = () => { const d = new FormData(form); for (const k of ['text', 'kind', 'run', 'conf', 'until']) f[k] = (d.get(k) || '').trim(); f.page = ''; show(); };
      form.oninput = take; form.onsubmit = e => { e.preventDefault(); take(); };
      show();
    }
    return { add, ofRun, ofPerson, routes: [[/^\/activity(?:\/(.*))?$/, listPage]] };
  };
})();
