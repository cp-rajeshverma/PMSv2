/* SIA mockup: navigation, and the chunk page that sets the pattern for the stages. All data is invented. */
(function () {
  'use strict';
  const { esc, badge, state, loading, toast, dialog, saveBar } = Shell;
  /* The address of RAM. Leave url empty and every link to RAM disappears. */
  const RAM = { name: 'RAM', url: '../ram/index.html' };
  const SAMPLE = 'AI SDLC Pipe Platform';
  let project = SAMPLE;
  /* States that only pages of a platform admin have */
  const asAdmin = st => ['As platform admin', 'No key', 'Key not accepted', 'Draft with a mistake', 'File too large'].includes(st);
  const asInitiator = st => st === 'As initiator';
  const asMember = st => st === 'As team member';
  const noProject = st => st === 'No approved project' || asInitiator(st);

  /* A decision SIA reads from RAM, and the caveat a person writes to continue in spite of it */
  const NOGO = { stage: 2, by: 'Ravi Menon, product owner', on: '25 Dec 2026', why: 'Two confirmed requirements are not covered by the BRD.' };
  let caveat = null;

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
  const PLATFORM = [['#/calls', 'Calls by SIA', '08_configuration'], ['#/prices', 'Model prices', '06_usage'], ['#/templates', 'Templates', '08_configuration'], ['#/packs', 'Compliance packs', '08_configuration'], ['#/models', 'Models and routing', '08_configuration'], ['#/library', 'Rubrics and metrics', '15_quality'], ['#/access', 'People and roles', '04_user-access']];
  const SCREENS = {};
  for (const [href, label, cap] of [...WORK, ...PROJECT, ...PLATFORM, ...STAGES.flatMap(s => s[2])]) SCREENS[href.slice(1)] = { label, cap };

  const items = list => list.map(([href, label]) => ({ href, label }));
  const nav = st => asInitiator(st) ? [{ label: 'Configuration', items: [{ href: '#/access', label: 'People and roles' }] }] : noProject(st) ? [{ label: 'Configuration', items: [...items(PROJECT), ...items(PLATFORM)] }] : [
    { label: 'Work', items: items(WORK).filter(i => i.href !== '#/usage' || !Usage.hidden(st)).map(i => i.href === '#/review' && Review.count(st) ? { ...i, count: Review.count(st), countLabel: 'decisions wait for you' } : i) },
    { label: Runs.active() ? `Stages · ${Runs.active().id}` : 'Stages · no active run', items: STAGES.map(([n, name, list, status]) => S(n, name, list, project === SAMPLE ? status : 'Not started')) },
    ...asMember(st) || Usage.hidden(st) ? [] : [{ label: 'Configuration', items: [...items(PROJECT).map(i => asAdmin(st) && Projects.waiting() ? { ...i, count: Projects.waiting(), countLabel: 'projects waiting for approval' } : i), ...items(PLATFORM)] }]
  ];

  const denied = () => state({ title: 'You cannot open this area', text: 'Your role in this project does not include it. Ask a project admin to give you access.', action: '<a class="btn" href="#/runs">Back to runs</a>' });
  const failed = what => `<div class="note bad" role="alert"><div><b>${esc(what)} could not be loaded.</b> The SIA server did not answer. Nothing you saved is lost.</div><button data-retry>Try again</button></div>`;
  const unapproved = () => asInitiator(document.getElementById('mock').value) ? state({ title: 'Your project is not approved yet', text: 'Work can start once a platform admin approves it. You can already invite the people of your company.', action: '<a class="btn primary" href="#/access">Open people and roles</a>' }) : state({ title: 'No approved project yet', text: 'A project appears in the project list once it is approved. Until then it can be opened in Project setup.', action: '<a class="btn primary" href="#/setup">Open project setup</a>' });
  const common = (st, what) => noProject(st) ? unapproved() : st === 'Loading' ? loading(what) : st === 'Error' ? failed(what) : st === 'No permission' ? denied() : '';
  const retry = v => { const b = v.querySelector('[data-retry]'); if (b) b.onclick = () => { document.getElementById('mock').value = 'Populated'; app.render(); }; };

  /* ---- A no-go in RAM stops the stages after it, until someone continues with a caveat ---- */
  const gateNote = () => caveat
    ? `<div class="note warn"><div><b>Continuing with a caveat after the no-go for stage ${NOGO.stage}.</b> ${esc(caveat)} Recorded by Rajesh V, project admin, on 25 Dec 2026.</div></div>`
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
        caveat = /[.!?]$/.test(text) ? text : text + '.'; Runs.touch(); Activity.add(`continued to stage 3 with a caveat: "${caveat}"`, { kind: '3 Solution Design', run: Runs.active()?.id }); app.render(); toast('Caveat recorded. Stage 3 is open.');
      }
    });
  }

  /* ---- One chunk: the pattern every stage follows ---- */
  let mode = 'manual', step = 'ready';
  const CHECK = {
    pass: [['Passed', 'Section 7 is complete.'], ['Passed', 'Every requirement names a confirmed item: 6 of 6.'], ['Warning', 'BR-PROJECT-04 is defined but no requirement uses it.']],
    block: [['Blocking', 'FR-PROJECT-03 names NT-0019, which is not a confirmed item. Confirm it in Expectations, or paste a corrected answer.'], ['Warning', 'BR-PROJECT-04 is defined but no requirement uses it.'], ['Passed', 'Section 7 is complete.']]
  };
  function chunkPage({ state: st }) {
    const page = { crumbs: ['2 Business Requirements', ['BRD', '#/brd'], 'Chunk B'], title: 'Chunk B: Set up a project', intro: `<span class="row">${badge(st === 'Locked revision' ? 'Validated' : early.statusOf('B'))}<span>SIARAM-BRD-PROJECT r0.3 · reviewed by business analyst and dev lead</span></span>`, after: v => { chunkEvents(v); Review.startCard(v, { doc: 'SIARAM-BRD-PROJECT', chunk: 'B' }); } };
    page.html = common(st, 'Chunk B');
    if (page.html) return page;
    const block = st === 'Blocking problem', shown = block || step === 'checked';
    if (st === 'Empty') {
      page.html = state({ title: 'Nothing to build from yet', text: 'This chunk needs at least one confirmed requirement for Project setup. Confirm the expectations first.', action: '<a class="btn primary" href="#/expectations">Open expectations</a>' });
      return page;
    }
    const blocked = !Runs.active() ? 'No run is active. A draft can only be saved into an active run.' : !shown ? 'Read the answer before saving.' : block ? 'Fix 1 blocking problem before saving.' : '';
    page.html = `
      <div class="note warn"><div><b>Chunk A is not validated yet.</b> It is in review. If it changes, this chunk may need to be built again.</div><button class="quiet" id="anyway">Continue anyway</button></div>
      <section class="card"><h2>1. Prompt</h2>
        <div class="row" style="margin-bottom:12px"><span class="tag num">18,400 characters</span><span class="tag">Suggested model: Drafting, large</span><span class="tag">Compliance packs: DPDP, ISO 27001</span></div>
        <details><summary>Read the prompt</summary><p class="small muted" style="margin-top:8px">The filled-in prompt appears here: project, confirmed items for Project setup, journey UJ-01, the BRD template section and the compliance rules.</p></details></section>
      <section class="card"><h2>2. Answer</h2>
        <div class="row" style="margin-bottom:12px"><span class="seg" role="group" aria-label="How to get the answer"><button data-mode="manual" aria-pressed="${mode === 'manual'}">Copy and paste</button><button data-mode="api" aria-pressed="${mode === 'api'}">SIA asks a model</button></span></div>
        ${mode === 'manual' ? `<div class="row" style="margin-bottom:12px"><button id="copy">Copy prompt</button><span class="muted small">Run it in the assistant of your choice, then paste the whole answer here.</span></div>
        <div class="field"><label for="ans">Whole answer</label><textarea id="ans" aria-describedby="ansh">${shown ? '## 7. Functional requirements: Set up a project\nFR-PROJECT-01 A project admin can save an idea with only a title and a code. Source: NT-0012' : ''}</textarea><span id="ansh" class="hint">Include everything, from the first line to the last.</span></div><button class="${shown ? '' : 'primary'}" id="read">Read the answer</button>`
        : '<p class="muted small" style="margin-bottom:12px">SIA sends the prompt to the suggested model. The key is read from the server and is never shown here.</p><button class="primary" id="read">Run the prompt</button>'}</section>
      ${shown ? `<section class="card"><h2>3. Check</h2><ul class="checks">${CHECK[block ? 'block' : 'pass'].map(([s, t]) => `<li>${badge(s)}<span>${esc(t)}</span></li>`).join('')}</ul></section>
      <section class="card"><h2>4. Questions that came back</h2><div class="field"><label for="q1">May a project have a second business area?</label><input id="q1" value="Yes, at most one"><span class="hint">Recommended answer. Change it if it is wrong.</span></div><button id="again">Add my answers and ask again</button></section>` : ''}
      ${Review.card({ doc: 'SIARAM-BRD-PROJECT', chunk: 'B', status: st === 'Locked revision' ? 'Validated' : early.statusOf('B'), why: Runs.active() ? '' : 'No run is active.', fails: 'A check fails: <a href="#/brd">2 confirmed requirements are not covered</a>.' })}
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
    v.querySelectorAll('[data-save]').forEach(b => { b.onclick = () => { Runs.touch(); Activity.add(`saved BRD chunk B in ${b.dataset.save}`, { role: 'business analyst', kind: '2 Business Requirements', run: Runs.active().id, doc: 'SIARAM-BRD-PROJECT' }); toast(b.dataset.save === 'r0.3' ? 'Saved in r0.3. Not published yet.' : `Saved as ${b.dataset.save}. r0.3 is kept. Not published yet.`); }; });
  }

  /* ---- Screens designed later, by their own capability ---- */
  function laterPage({ path, state: st }) {
    const base = '/' + path.split('/')[1], s = SCREENS[base];
    if (!s) return null;
    if (asMember(st) && PLATFORM.some(i => i[0] === '#' + path)) return { crumbs: [s.label], title: s.label, html: denied() };
    const stage = STAGES.find(x => x[2].some(i => i[0] === '#' + base));
    if (stage && noProject(st)) return { crumbs: [s.label], title: s.label, html: unapproved() };
    const after = project === SAMPLE && st === 'No-go in RAM' && stage && stage[0] > NOGO.stage;
    if (after && !caveat) return { crumbs: [s.label], title: s.label, html: stopped(), after: caveatEvents };
    const idea = project === SAMPLE && early.page({ path }, stage);
    if (idea) return after ? { ...idea, html: gateNote() + idea.html } : idea;
    if (path !== base) return null;
    const act = path === '/brd' && project === SAMPLE ? '<a class="btn primary" href="#/brd/B">Open the sample chunk</a>' : '<a class="btn" href="#/runs">Back to runs</a>';
    return { crumbs: [s.label], title: s.label, html: (after ? gateNote() : '') + state({ title: 'Not designed yet', text: `This screen is designed in 01_mockup/${s.cap}. The frame, components and states around it are already settled here.`, action: act }) };
  }

  const Activity = ActivityScreens({ app: 'SIA', common, retry, hasRun: id => Runs.has(id), current: () => Projects.list.find(p => p.name === project).code, level: st => asAdmin(st) ? 'platform' : asMember(st) ? 'member' : 'project' });
  const Configuration = ConfigurationScreens({ common, retry, activity: Activity, render: () => app.render(), level: st => asAdmin(st) ? 'platform' : 'project' });
  const Usage = UsageScreens({ app: 'SIA', common, retry, render: () => app.render(), level: st => asAdmin(st) ? 'platform' : 'project', sample: SAMPLE, current: () => project, runs: { has: id => Runs.has(id) } });
  const Runs = RunScreens({ usage: Usage, activity: Activity, common, retry, asMember, ram: RAM, sample: SAMPLE, render: () => app.render(), gateNote: st => project === SAMPLE && st === 'No-go in RAM' ? gateNote() : '',
    now: () => { const p = Projects.list.find(x => x.name === project); return { profile: `${p.rev}, saved ${p.saved.split(', ')[0]}`, packs: p.packs.join(', ') || 'None', models: 'r0.2' }; } });
  const early = Early.start({ runs: Runs, activity: Activity, ram: RAM, render: () => app.render() });
  const Projects = ProjectScreens({ common: (st, what) => noProject(st) ? '' : common(asMember(st) ? 'No permission' : st, what), retry, noProject, asAdmin, render: () => { syncProject(); app.render(); } });
  const Review = ReviewScreens({ common, retry, runs: Runs, activity: Activity, sample: SAMPLE, current: () => project, render: () => app.render() });
  const Vision = VisionScreens({ review: Review, usage: Usage, calls: Configuration, common, retry, runs: Runs, activity: Activity, sample: SAMPLE, current: () => project, render: () => app.render() });
  const Discovery = DiscoveryScreens({ review: Review, usage: Usage, calls: Configuration, common, retry, runs: Runs, activity: Activity, sample: SAMPLE, current: () => project, render: () => app.render() });
  const Access = AccessScreens({ activity: Activity, app: 'SIA', other: 'RAM', home: '#/runs', common, retry, render: () => app.render(), projects: () => Projects.list.filter(p => p.status !== 'Archived'), current: () => Projects.list.find(p => p.name === project).code,
    level: st => asAdmin(st) ? 'platform' : asInitiator(st) ? 'initiator' : asMember(st) ? 'member' : 'project' });
  /* An archived project has no active run and leaves the selector, which then shows the first approved project */
  function syncProject() {
    Projects.list.filter(p => p.status === 'Archived').forEach(p => Runs.stop(p.name));
    const approved = Projects.list.filter(p => p.status === 'Approved');
    if (approved.length && !approved.some(p => p.name === project)) { project = approved[0].name; Runs.use(project); }
  }
  const app = Shell.mount({
    id: 'sia', name: 'SIA', longName: 'SDLC In Action', home: '#/runs', apps: [{ name: 'SIA' }, RAM], nav,
    projects: st => noProject(st) ? [] : Projects.list,
    onProject: name => { project = name; Runs.use(name); },
    account: Access.account, onRender: Access.onRender,
    user: st => asInitiator(st) ? { name: 'Elena Rossi', role: 'Initiator, AISMITH' } : asAdmin(st) ? { name: 'Meera Shah', role: 'Platform admin' } : st === 'As person of a customer' ? { name: 'Elena Rossi', role: 'Team member, AISMITH' } : st === 'As product owner' ? { name: 'Ravi Menon', role: 'Product owner' } : asMember(st) ? { name: 'Tom Berg', role: 'Team member' } : { name: 'Rajesh V', role: 'Project admin' },
    mockStates: ['Populated', 'Empty', 'Loading', 'Error', 'No permission', 'Blocking problem', 'Locked revision', 'No-go in RAM', 'No approved project', 'As team member', 'As platform admin', 'Folder problem', 'Save failed', 'Unsaved text is back', 'Changed by someone else', 'Publish failed', 'As initiator', 'Session ended', 'Email not sent', 'Wrong password', 'Too many attempts', 'Link expired', 'No active run', 'Cannot save here', 'No vision template', 'As person of a customer', ...Discovery.STATES, ...Review.STATES, ...Configuration.STATES],
    routes: [...Configuration.routes, ...Access.routes, ...Activity.routes, ...Usage.routes, ...Projects.routes, ...Runs.routes, ...Vision.routes.map(([re, fn]) => [re, given => noProject(given.state) ? laterPage({ ...given, path: '/vision' }) : fn(given)]), ...Review.routes.map(([re, fn]) => [re, given => noProject(given.state) ? { crumbs: ['Section review'], title: 'Section review', html: unapproved() } : fn(given)]), ...Discovery.routes.map(([re, fn]) => [re, given => noProject(given.state) ? laterPage({ ...given, path: '/expectations' }) : fn(given)]), [/^\/brd\/B$/, chunkPage], [/^\/[\w-]+$/, laterPage], [early.deeper, laterPage]]
  });
})();
