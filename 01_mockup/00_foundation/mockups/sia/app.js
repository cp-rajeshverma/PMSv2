/* SIA mockup: navigation, and the three screens that set the pattern for the rest. All data is invented. */
(function () {
  'use strict';
  const { esc, badge, state, loading, toast, dialog, saveBar } = Shell;
  /* The address of RAM. Leave url empty and every link to RAM disappears. */
  const RAM = { name: 'RAM', url: '../ram/index.html' };
  const SAMPLE = 'Library Loans';
  let project = SAMPLE;
  const asAdmin = st => st === 'As platform admin';
  const noProject = st => st === 'No approved project';

  /* RAM shows what was published last, not what was saved last */
  let published = { run: 'RUN-003', at: '24 Dec 2026, 18:30', since: 2 };
  /* A decision SIA reads from RAM, and the caveat a person writes to continue in spite of it */
  const NOGO = { stage: 2, by: 'Ravi Menon, product owner', on: '25 Dec 2026', why: 'Two confirmed requirements are not covered by the BRD.' };
  let caveat = null;

  let runs = [
    { id: 'RUN-003', purpose: 'BRD with one use case per chunk', status: 'Active', started: '18 Dec 2026', docs: 3, ok: 7, all: 11 },
    { id: 'RUN-002', purpose: 'Second try with shorter journeys', status: 'Inactive', started: '9 Dec 2026', docs: 3, ok: 5, all: 7 },
    { id: 'RUN-001', purpose: 'First attempt from the original idea', status: 'Inactive', started: '1 Dec 2026', docs: 1, ok: 2, all: 5 }
  ];
  /* Only the sample project has data. Any other approved project starts empty. */
  const runsOf = { [SAMPLE]: runs };
  const active = () => runs.find(r => r.status === 'Active');

  /* [address, label, folder of the capability that designs the screen] */
  const S = (n, name, items, status) => ({ label: `${n} ${name}`, mark: status, children: items.map(([href, label]) => ({ href, label })) });
  const STAGES = [
    [0, 'Initiation & Governance', [['#/vision', 'Vision canvas', '05_vision']], 'Completed'],
    [1, 'Discovery & UX', [['#/expectations', 'Expectations', '09_discovery'], ['#/journeys', 'Journeys and screens', '09_discovery']], 'Completed'],
    [2, 'Business Requirements', [['#/brd', 'BRD', '11_requirement']], 'In progress'],
    [3, 'Solution Design', [['#/architecture', 'Architecture', '12_solution'], ['#/principles', 'Principles and patterns', '12_solution'], ['#/adr', 'ADRs', '12_solution'], ['#/standards', 'Standards', '12_solution'], ['#/solution', 'Solution design', '12_solution'], ['#/data-model', 'Data model', '12_solution'], ['#/contracts', 'API and event contracts', '12_solution']], 'Not started'],
    [4, 'Agile Planning', [['#/planning', 'Epics and stories', '18_planning']], 'Not started'],
    [5, 'Build', [['#/build', 'Stories in build', '19_build']], 'Not started'],
    [6, 'Testing', [['#/testing', 'Tests and defects', '20_testing']], 'Not started'],
    [7, 'Release & Deployment', [['#/release', 'Release checklist', '21_release']], 'Not started'],
    [8, 'Go-Live & Hypercare', [['#/go-live', 'Go-live checklist', '22_operation'], ['#/changes', 'Change requests', '22_operation']], 'Not started']
  ];
  const WORK = [['#/runs', 'Runs', '02_run'], ['#/review', 'Section review', '10_review'], ['#/activity', 'Activity', '03_activity-log'], ['#/usage', 'Usage', '06_usage']];
  const PROJECT = [['#/setup', 'Project setup', '01_project']];
  const PLATFORM = [['#/templates', 'Templates', '08_configuration'], ['#/packs', 'Compliance packs', '08_configuration'], ['#/models', 'Models and routing', '08_configuration'], ['#/library', 'Rubrics and metrics', '08_configuration'], ['#/access', 'People and roles', '04_user-access']];
  const SCREENS = {};
  for (const [href, label, cap] of [...WORK, ...PROJECT, ...PLATFORM, ...STAGES.flatMap(s => s[2])]) SCREENS[href.slice(1)] = { label, cap };

  const items = list => list.map(([href, label]) => ({ href, label }));
  const nav = st => noProject(st) ? [{ label: 'Configuration', items: [...items(PROJECT), ...items(PLATFORM)] }] : [
    { label: 'Work', items: items(WORK).map(i => i.href === '#/review' && project === SAMPLE ? { ...i, count: 4, countLabel: 'reviews waiting' } : i) },
    { label: active() ? `Stages · ${active().id}` : 'Stages · no active run', items: STAGES.map(([n, name, list, status]) => S(n, name, list, project === SAMPLE ? status : 'Not started')) },
    { label: 'Configuration', items: [...items(PROJECT).map(i => asAdmin(st) && Projects.waiting() ? { ...i, count: Projects.waiting(), countLabel: 'projects waiting for approval' } : i), ...items(PLATFORM)] }
  ];

  const denied = () => state({ title: 'This area is for platform admins', text: 'Your role is project admin. Ask a platform admin to make the change or to give you access.', action: '<a class="btn" href="#/runs">Back to runs</a>' });
  const failed = what => `<div class="note bad" role="alert"><div><b>${esc(what)} could not be loaded.</b> The SIA server did not answer. Nothing you saved is lost.</div><button data-retry>Try again</button></div>`;
  const unapproved = () => state({ title: 'No approved project yet', text: 'A project appears in the project list once it is approved. Until then it can be opened in Project setup.', action: '<a class="btn primary" href="#/setup">Open project setup</a>' });
  const common = (st, what) => noProject(st) ? unapproved() : st === 'Loading' ? loading(what) : st === 'Error' ? failed(what) : st === 'No permission' ? denied() : '';
  const retry = v => { const b = v.querySelector('[data-retry]'); if (b) b.onclick = () => { document.getElementById('mock').value = 'Populated'; app.render(); }; };

  /* ---- Runs ---- */
  function runsPage({ state: st }) {
    const page = { crumbs: ['Work', 'Runs'], title: 'Runs', intro: 'A run is one attempt at turning the idea into documents. A project has one active run at a time. RAM shows it once you publish it.', after: runsEvents };
    page.html = common(st, 'Runs');
    if (page.html) return page;
    page.actions = '<button id="cmp" disabled>Compare</button><button class="primary" id="new">New run</button>';
    if (st === 'Empty' || !runs.length) {
      page.actions = '';
      page.html = state({ title: 'No runs yet', text: 'Start a run and say what it is for. Its documents, reviews and activity are kept together.', action: '<button class="primary" id="new">New run</button>' });
      return page;
    }
    const none = active() ? '' : '<div class="note warn"><div><b>No run is active.</b> You can read documents, but drafts can only be saved into an active run.</div></div>';
    page.html = `${none}<div class="card"><div class="scroll"><table>
      <thead><tr><th><span class="sr">Select to compare</span></th><th>Run</th><th>Purpose</th><th>Status</th><th>Started</th><th>Documents</th><th>Chunks validated</th><th><span class="sr">Actions</span></th></tr></thead>
      <tbody>${runs.map(r => `<tr><td><input type="checkbox" data-pick="${r.id}" aria-label="Select ${r.id} to compare"></td>
        <td><a href="#/runs/${r.id}"><b>${r.id}</b></a></td><td>${esc(r.purpose)}</td><td>${badge(r.status)}</td><td>${r.started}</td><td class="num">${r.docs}</td><td class="num">${r.ok} of ${r.all}</td>
        <td class="act">${r.status === 'Active' ? `<button class="quiet" data-off="${r.id}">Deactivate</button>` : `<button class="quiet" data-on="${r.id}">Activate</button><button class="quiet danger" data-del="${r.id}">Delete</button>`}</td></tr>`).join('')}</tbody></table></div></div>
      <p class="small muted">Select two runs to compare them. An active run must be deactivated before it can be deleted.</p>`;
    return page;
  }
  function runsEvents(v) {
    retry(v);
    const again = text => { app.render(); toast(text); };
    const add = v.querySelector('#new');
    if (add) add.onclick = () => dialog({
      title: 'New run', confirm: 'Start run',
      body: `<div class="field"><label for="purpose">What is this run for?</label><input id="purpose" name="purpose" maxlength="200" aria-describedby="ph"><span class="hint" id="ph">One line. ${active() ? esc(active().id) + ' is active now and will be deactivated.' : ''}</span></div>`,
      onConfirm: (f, d) => {
        const purpose = f.get('purpose').trim();
        if (!purpose) { const i = d.querySelector('#purpose'), h = d.querySelector('#ph'); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Say what the run is for.'; i.focus(); return false; }
        const id = 'RUN-' + String(1 + Math.max(0, ...runs.map(r => +r.id.slice(4)))).padStart(3, '0');
        runs.forEach(r => { r.status = 'Inactive'; });
        runs.unshift({ id, purpose, status: 'Active', started: '25 Dec 2026', docs: 0, ok: 0, all: 0 });
        document.getElementById('mock').value = 'Populated';
        again(`${id} started. Publish it to show it in RAM.`);
      }
    });
    const picks = [...v.querySelectorAll('[data-pick]')], cmp = v.querySelector('#cmp');
    picks.forEach(p => { p.onchange = () => { cmp.disabled = picks.filter(x => x.checked).length !== 2; }; });
    if (cmp) cmp.onclick = () => toast('The comparison screen is designed in 02_run.');
    v.querySelectorAll('[data-on]').forEach(b => { b.onclick = () => { runs.forEach(r => { r.status = r.id === b.dataset.on ? 'Active' : 'Inactive'; }); again(`${b.dataset.on} is active. Publish it to show it in RAM.`); }; });
    v.querySelectorAll('[data-off]').forEach(b => { b.onclick = () => { runs.find(r => r.id === b.dataset.off).status = 'Inactive'; again(`${b.dataset.off} is no longer active.`); }; });
    v.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => dialog({
      title: `Delete ${b.dataset.del}?`, confirm: 'Delete run', danger: true,
      body: '<p>Its documents and reviews are deleted and cannot be brought back. Its activity and usage records stay.</p>',
      onConfirm: () => { runs = runs.filter(r => r.id !== b.dataset.del); again(`${b.dataset.del} deleted.`); }
    }); });
  }

  /* ---- One run ---- */
  const DOCS = [
    ['Vision', 'LLN-VISION-001', 'r0.4', [['A', '§1–§4', 'Validated'], ['B', '§5–§7', 'Validated'], ['C', '§8–§9', 'Validated'], ['D', '§10', 'Validated'], ['E', '§11–§16', 'Validated']], '#/vision'],
    ['Journeys and screens', 'LLN-UXJ-LOANS', 'r0.2', [['UJ-01', 'Borrow a book', 'Validated'], ['UJ-02', 'Return a book', 'Validated']], '#/journeys'],
    ['BRD', 'LLN-BRD-LOANS', 'r0.3', [['A', '§1–§6', 'In review'], ['B', '§7 Borrow a book', 'Draft'], ['C', '§7 Return a book', 'Needs regeneration'], ['D', '§8–§17', 'Not started']], '#/brd']
  ];
  function runPage({ params: [id], state: st }) {
    const r = runs.find(x => x.id === id);
    if (!r) return null;
    const page = { crumbs: ['Work', ['Runs', '#/runs'], id], title: id, intro: esc(r.purpose), after: runEvents };
    page.html = common(st, id);
    if (page.html) return page;
    const isOut = published.run === id;
    if (r.status === 'Active') page.actions = `${RAM.url && isOut ? `<a class="btn" href="${RAM.url}#/runs/${id}">Open in RAM</a>` : ''}<button class="primary" id="publish">Publish</button>`;
    if (st === 'Empty' || id !== 'RUN-003') { page.html = state({ title: 'No documents in this view', text: 'Documents appear here once the first draft is saved. The vision canvas is the first step.', action: '<a class="btn primary" href="#/vision">Open the vision canvas</a>' }); return page; }
    page.html = `${st === 'No-go in RAM' ? gateNote() : ''}<div class="note warn"><div><b>The configuration changed after this run started.</b> New prompts use the latest one: project r0.3, models r0.2. Saved drafts keep what they were built with.</div></div>
      <div class="card"><dl class="kv"><dt>Status</dt><dd>${badge(r.status)}</dd><dt>Started</dt><dd>${r.started}</dd><dt>Chunks validated</dt><dd class="num">${r.ok} of ${r.all}</dd><dt>Last published</dt><dd>${isOut ? `${published.at} · ${published.since ? `${published.since} change${published.since > 1 ? "s" : ""} since` : 'no changes since'}` : 'Not published yet'}</dd><dt>Configuration at start</dt><dd>project r0.2, models r0.2</dd></dl></div>
      ${DOCS.map(([type, code, rev, chunks, href]) => `<section class="card"><h2>${type} <span class="tag mono">${code}</span> <span class="tag">${rev}</span></h2><div class="chunks">${chunks.map(([c, t, s]) => `<a class="chunk" href="${href}${href === '#/brd' ? '/B' : ''}"><b>${c}</b><span class="small muted">${t}</span>${badge(s)}</a>`).join('')}</div></section>`).join('')}
      <section class="card"><h2>Recent activity</h2><ul class="list small"><li>25 Dec 2026, 10:12 · Asha Nair, business analyst · saved BRD chunk B in r0.3</li><li>24 Dec 2026, 17:40 · Ravi Menon, product owner · validated journey UJ-02</li></ul></section>`;
    return page;
  }

  function runEvents(v) {
    retry(v);
    const b = v.querySelector('#publish');
    if (b) b.onclick = () => {
      const r = active();
      dialog({
        title: `Publish ${r.id}?`, confirm: 'Publish',
        body: `<p>RAM will show this run as it is now: ${r.docs} documents, ${r.ok} of ${r.all} chunks validated. Drafts are included and marked as drafts.</p>`,
        onConfirm: () => { published = { run: r.id, at: '25 Dec 2026, 10:30', since: 0 }; app.render(); toast(`${r.id} published.`); }
      });
    };
  }

  /* ---- A no-go in RAM stops the stages after it, until someone continues with a caveat ---- */
  const gateNote = () => caveat
    ? `<div class="note warn"><div><b>Continuing with a caveat after the no-go for stage ${NOGO.stage}.</b> ${esc(caveat)} Recorded by Asha Nair, project admin, on 25 Dec 2026.</div></div>`
    : `<div class="note bad"><div><b>Stage ${NOGO.stage} is a no-go in RAM.</b> ${NOGO.why} Later stages are stopped.</div><a class="btn" href="#/architecture">See what to do</a></div>`;
  const stopped = () => state({
    title: `Stopped: stage ${NOGO.stage} is a no-go`,
    text: `${NOGO.by}, recorded it in RAM on ${NOGO.on}: "${NOGO.why}" Fix this and ask for a new decision, or continue with a caveat.`,
    action: '<div class="row" style="justify-content:center"><a class="btn primary" href="#/brd">Go back to stage 2</a><button id="caveat">Continue with a caveat</button></div>'
  });
  function caveatEvents(v) {
    const b = v.querySelector('#caveat');
    if (b) b.onclick = () => dialog({
      title: 'Continue with a caveat', confirm: 'Continue with a caveat',
      body: '<p style="margin-bottom:12px">The no-go stays. Your statement is kept with your name, role and date, and is shown in RAM after the next publish.</p><div class="field"><label for="cav">What is still open, and why is it safe to continue?</label><textarea id="cav" name="cav" aria-describedby="cavh"></textarea><span id="cavh" class="hint">For example: who will fix it, and by when.</span></div>',
      onConfirm: (f, d) => {
        const text = f.get('cav').trim();
        if (!text) { const i = d.querySelector('#cav'), h = d.querySelector('#cavh'); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Write the caveat before continuing.'; i.focus(); return false; }
        caveat = /[.!?]$/.test(text) ? text : text + '.'; published.since++; app.render(); toast('Caveat recorded. Stage 3 is open.');
      }
    });
  }

  /* ---- One chunk: the pattern every stage follows ---- */
  let mode = 'manual', step = 'ready';
  const CHECK = {
    pass: [['Passed', 'Section 7 is complete.'], ['Passed', 'Every requirement names a confirmed item: 6 of 6.'], ['Warning', 'BR-LOANS-04 is defined but no requirement uses it.']],
    block: [['Blocking', 'FR-LOANS-03 names NT-0019, which is not a confirmed item. Confirm it in Expectations, or paste a corrected answer.'], ['Warning', 'BR-LOANS-04 is defined but no requirement uses it.'], ['Passed', 'Section 7 is complete.']]
  };
  function chunkPage({ state: st }) {
    const page = { crumbs: ['2 Business Requirements', ['BRD', '#/brd'], 'Chunk B'], title: 'Chunk B: Borrow a book', intro: `<span class="row">${badge(st === 'Locked revision' ? 'Validated' : 'Draft')}<span>LLN-BRD-LOANS r0.3 · reviewed by business analyst and module SME</span></span>`, after: chunkEvents };
    page.html = common(st, 'Chunk B');
    if (page.html) return page;
    const block = st === 'Blocking problem', shown = block || step === 'checked';
    if (st === 'Empty') {
      page.html = state({ title: 'Nothing to build from yet', text: 'This chunk needs at least one confirmed requirement for Loans. Confirm the expectations first.', action: '<a class="btn primary" href="#/expectations">Open expectations</a>' });
      return page;
    }
    const blocked = !shown ? 'Read the answer before saving.' : block ? 'Fix 1 blocking problem before saving.' : '';
    page.html = `
      <div class="note warn"><div><b>Chunk A is not validated yet.</b> It is in review. If it changes, this chunk may need to be built again.</div><button class="quiet" id="anyway">Continue anyway</button></div>
      <section class="card"><h2>1. Prompt</h2>
        <div class="row" style="margin-bottom:12px"><span class="tag num">18,400 characters, about 4,600 tokens</span><span class="tag">Suggested model: Drafting, large</span><span class="tag">Compliance packs: WCAG, GDPR</span></div>
        <details><summary>Read the prompt</summary><p class="small muted" style="margin-top:8px">The filled-in prompt appears here: project, confirmed items for Loans, journey UJ-01, the BRD template section and the compliance rules.</p></details></section>
      <section class="card"><h2>2. Answer</h2>
        <div class="row" style="margin-bottom:12px"><span class="seg" role="group" aria-label="How to get the answer"><button data-mode="manual" aria-pressed="${mode === 'manual'}">Copy and paste</button><button data-mode="api" aria-pressed="${mode === 'api'}">API key</button></span></div>
        ${mode === 'manual' ? `<div class="row" style="margin-bottom:12px"><button id="copy">Copy prompt</button><span class="muted small">Run it in the assistant of your choice, then paste the whole answer here.</span></div>
        <div class="field"><label for="ans">Whole answer</label><textarea id="ans" aria-describedby="ansh">${shown ? '## 7. Functional requirements: Borrow a book\nFR-LOANS-01 A member can borrow an available copy. Source: NT-0012' : ''}</textarea><span id="ansh" class="hint">Include everything, from the first line to the last.</span></div><button class="${shown ? '' : 'primary'}" id="read">Read the answer</button>`
        : '<p class="muted small" style="margin-bottom:12px">SIA sends the prompt to the suggested model. The key is read from the server and is never shown here.</p><button class="primary" id="read">Run the prompt</button>'}</section>
      ${shown ? `<section class="card"><h2>3. Check</h2><ul class="checks">${CHECK[block ? 'block' : 'pass'].map(([s, t]) => `<li>${badge(s)}<span>${esc(t)}</span></li>`).join('')}</ul></section>
      <section class="card"><h2>4. Questions that came back</h2><div class="field"><label for="q1">How many books may one member borrow at the same time?</label><input id="q1" value="5"><span class="hint">Recommended answer. Change it if it is wrong.</span></div><button id="again">Add my answers and ask again</button></section>` : ''}
      ${saveBar({ rev: 'r0.3', locked: st === 'Locked revision', blocked: st === 'Locked revision' ? '' : blocked })}`;
    return page;
  }
  function chunkEvents(v) {
    retry(v);
    const on = (id, fn) => { const b = v.querySelector(id); if (b) b.onclick = fn; };
    on('#anyway', e => e.target.closest('.note').remove());
    on('#copy', () => toast('Prompt copied.'));
    on('#read', () => {
      const a = v.querySelector('#ans');
      if (a && !a.value.trim()) { const h = v.querySelector('#ansh'); a.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Paste the answer first.'; a.focus(); return; }
      step = 'checked'; app.render(); toast('Answer read. 1 warning, nothing blocking.');
    });
    on('#again', () => { step = 'ready'; app.render(); toast('Your answers were added to the prompt.'); });
    v.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { mode = b.dataset.mode; step = 'ready'; app.render(); document.querySelector(`[data-mode=${mode}]`).focus(); }; });
    v.querySelectorAll('[data-save]').forEach(b => { b.onclick = () => { published.since++; toast(b.dataset.save === 'r0.3' ? 'Saved in r0.3. Not published yet.' : `Saved as ${b.dataset.save}. r0.3 is kept. Not published yet.`); }; });
  }

  /* ---- Screens designed later, by their own capability ---- */
  function laterPage({ path, state: st }) {
    const s = SCREENS[path];
    if (!s) return null;
    const stage = STAGES.find(x => x[2].some(i => i[0] === '#' + path));
    if (stage && noProject(st)) return { crumbs: [s.label], title: s.label, html: unapproved() };
    const after = project === SAMPLE && st === 'No-go in RAM' && stage && stage[0] > NOGO.stage;
    if (after && !caveat) return { crumbs: [s.label], title: s.label, html: stopped(), after: caveatEvents };
    const act = path === '/brd' && project === SAMPLE ? '<a class="btn primary" href="#/brd/B">Open the sample chunk</a>' : '<a class="btn" href="#/runs">Back to runs</a>';
    return { crumbs: [s.label], title: s.label, html: (after ? gateNote() : '') + state({ title: 'Not designed yet', text: `This screen is designed in 01_mockup/${s.cap}. The frame, components and states around it are already settled here.`, action: act }) };
  }

  const Projects = ProjectScreens({ common: (st, what) => noProject(st) ? '' : common(st, what), retry, noProject, asAdmin, render: () => { syncProject(); app.render(); } });
  /* An archived project has no active run and leaves the selector, which then shows the first approved project */
  function syncProject() {
    runsOf[project] = runs;
    Projects.list.filter(p => p.status === 'Archived').forEach(p => (runsOf[p.name] || []).forEach(r => { if (r.status === 'Active') r.status = 'Inactive'; }));
    const approved = Projects.list.filter(p => p.status === 'Approved');
    if (approved.length && !approved.some(p => p.name === project)) { project = approved[0].name; runs = runsOf[project] || []; }
  }
  const app = Shell.mount({
    id: 'sia', name: 'SIA', longName: 'SDLC In Action', home: '#/runs', apps: [{ name: 'SIA' }, RAM], nav,
    projects: st => noProject(st) ? [] : Projects.list,
    onProject: name => { runsOf[project] = runs; project = name; runs = runsOf[name] || []; },
    user: st => asAdmin(st) ? { name: 'Meera Shah', role: 'Platform admin' } : { name: 'Asha Nair', role: 'Project admin' },
    mockStates: ['Populated', 'Empty', 'Loading', 'Error', 'No permission', 'Blocking problem', 'Locked revision', 'No-go in RAM', 'No approved project', 'As platform admin', 'Folder problem', 'Save failed'],
    routes: [...Projects.routes, [/^\/runs$/, runsPage], [/^\/runs\/(RUN-\d{3})$/, runPage], [/^\/brd\/B$/, chunkPage], [/^\/[\w-]+$/, laterPage]]
  });
})();
