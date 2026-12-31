/* Early ideas for SIA, stage 3: the seven pages of the solution. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge, toast, dialog } = Shell;
  const { BRD, FUNCTIONS, CALLS, STORIES, sum, table, card, tiles, id, line, checks, list, chunks, small, wrong, add } = Early;
  const APPROVED = 'Built on the BRD r0.4, approved on 4 Jan 2027.';

  /* ---- Architecture ---- */
  /* Boxes and arrows, in the colours of the theme */
  const box = (x, y, w, title, text) => `<rect x="${x}" y="${y}" width="${w}" height="56" rx="8" style="fill:var(--panel);stroke:var(--line-strong)"/><text x="${x + w / 2}" y="${y + 24}" text-anchor="middle" style="fill:var(--ink);font-weight:600;font-size:var(--fs-body)">${title}</text><text x="${x + w / 2}" y="${y + 43}" text-anchor="middle" style="fill:var(--muted);font-size:var(--fs-label)">${text}</text>`;
  const arrow = (d, x, y, text) => `<path d="${d}" marker-end="url(#tip)" style="fill:none;stroke:var(--accent);stroke-width:1.6"/><text x="${x}" y="${y}" text-anchor="middle" style="fill:var(--muted);font-size:var(--fs-label)">${text}</text>`;
  const PICTURE = `<div class="scroll" tabindex="0" role="region" aria-label="Picture of the parts"><svg viewBox="0 0 900 236" width="900" height="236" role="img" aria-label="People use SIA and RAM in the browser. SIA publishes a run into an exchange folder, and RAM reads it. RAM puts its decisions into the same folder, and SIA reads them. Each has its own database.">
    <defs><marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" style="fill:var(--accent)"/></marker></defs>
    ${box(20, 20, 210, 'SIA', 'Where the work is done')}${box(345, 20, 210, 'Exchange folder', 'Numbered files')}${box(670, 20, 210, 'RAM', 'Where it is judged')}
    ${box(20, 160, 210, 'Database of SIA', 'Projects, runs, documents')}${box(345, 160, 210, 'Folder of the project', 'Copies of the documents')}${box(670, 160, 210, 'Database of RAM', 'Copy, scores, decisions')}
    ${arrow('M232 38H342', 287, 30, 'published run')}${arrow('M557 38H667', 612, 30, 'reads it')}${arrow('M668 62H558', 612, 80, 'go or no-go')}${arrow('M343 62H233', 287, 80, 'reads it')}
    ${arrow('M125 78V157', 80, 122, 'saves')}${arrow('M775 78V157', 730, 122, 'keeps')}${arrow('M205 78 340 170', 316, 122, 'writes')}</svg></div>`;
  add('/architecture', sub => sub ? null : {
    intro: `<span class="mono">SIARAM-ARC-001</span> r0.3 · once for the whole application. Built on the vision and the BRD r0.4 of Project setup. The BRD of the whole application follows.`,
    actions: '<button id="hand">Register a hand-written draft</button>',
    html: `
      ${card('The application in one picture', PICTURE)}
      ${card('Sections', `${chunks([['A', '§1–§3 Goals, limits and volumes', 'Validated'], ['B', '§4–§5 Parts and how they talk', 'Validated'], ['C', '§6–§7 Data and exchange', 'Validated'], ['D', '§8–§9 Security and personal data', 'Validated'], ['E', '§10–§12 Operation, speed and limits', 'In review']])}${small('Each group of sections is one chunk, from the architecture template of the library. Tom Berg reviews as architect and as dev lead.')}`)}
      <div class="two">${card('What it has to carry', table('Volumes', ['What', 'First year', 'Comes from'], [['People', ['num', '50'], '<a href="#/vision/questions/volumes">Vision, volumes</a>'], ['Projects', ['num', '50'], 'Vision, chunk D'], ['Runs for each project', ['num', '20'], 'Vision, chunk D'], ['An answer of a page', ['oneline', 'Within 1 second'], '<span class="mono">NFR-PROJECT-01</span>']]))}
      ${card('Changes needed in shared documents', `${table('Changes needed', ['Document', 'What has to change', 'Asked for by'], [['Architecture, §8', 'Folders of two projects never overlap', id('FN-03', '#/solution/FN-03')], ['Standards, area 03', 'How a repeated approval is answered', id('FN-04', '#/solution/FN-04')]])}${small('SIA lists them. A person changes the shared document.')}`)}</div>`,
    after: v => {
      v.querySelector('#hand').onclick = () => dialog({
        title: 'Register a hand-written draft', confirm: 'Register', body: '<div class="field"><label for="file">File in the folder of the project</label><input id="file" name="file" aria-describedby="fileh"><span class="hint" id="fileh">For example 02_design/architecture.md. It becomes a draft and is reviewed like any other.</span></div>',
        onConfirm: (f, d) => f.get('file').trim() ? toast('Registered as a draft.') : wrong(d, 'file', 'Enter the file.')
      });
    }
  });

  /* ---- Principles and patterns: 330 in 18 groups ---- */
  /* group, how many, used, partly, later. The rest is not used. An example of a choice */
  const GROUPS = [
    ['Architecture approach and governance', 11, 9, 1, 0, 'Decisions are written down: used'], ['What comes first', 13, 10, 2, 0, 'Test first: used. Cloud first: not used, one server is enough'], ['Qualities of a good architecture', 15, 10, 3, 1, 'Automatic growth: later'], ['Software design', 19, 17, 2, 0, 'One task for each part: used'],
    ['Running it anywhere (twelve-factor app)', 12, 8, 3, 0, 'Settings outside the code: used'], ['Pages and experience', 10, 6, 2, 1, 'One shared theme: used'], ['Microservices', 34, 3, 4, 2, 'One service for each table: not used, the application is small'], ['Cloud', 44, 8, 5, 4, 'Try again with a limit: used'],
    ['Messages between systems', 64, 6, 4, 3, 'Numbered files: used. A program only for messages: not used'], ['Integration', 13, 11, 1, 1, 'Contract before code: used'], ['Data', 17, 13, 2, 1, 'One owner for each table: used'], ['Security', 20, 15, 3, 2, 'Closed unless opened: used'],
    ['Logs and health', 12, 7, 3, 1, 'A check that everything runs: used'], ['Speed and growth', 10, 6, 2, 1, 'Time limits: used'], ['Failures and recovery', 10, 5, 2, 2, 'Second server on standby: later'], ['Delivery', 11, 7, 3, 1, 'Checks before every merge: used'], ['Testing and quality', 10, 9, 1, 0, 'A test for every requirement: used'], ['Work with AI', 5, 5, 0, 0, 'A person decides: used']
  ].map(([name, all, used, partly, later, example]) => ({ name, all, used, partly, later, no: all - used - partly - later, example }));
  const total = k => sum(GROUPS, g => g[k]);
  add('/principles', sub => sub ? null : {
    intro: `<span class="mono">SIARAM-PRN-001</span> r0.2 · which known good practices this application uses, and why not the others`,
    html: `
      ${tiles([['In the catalogue', total('all'), `In ${GROUPS.length} groups`], ['Used', total('used'), 'As described'], ['Partly', total('partly'), 'With a reason'], ['Later', total('later'), 'With what has to happen first'], ['Not used', total('no'), 'With a reason']])}
      ${card('Groups', `${table('Groups of the catalogue', ['Group', 'All', 'Used', 'Partly', 'Later', 'Not used', 'Example of a choice'], GROUPS.map((g, i) => [`<b>${String.fromCharCode(65 + i)}</b> ${g.name}`, ['num', g.all], ['num', g.used], ['num', g.partly], ['num', g.later], ['num', g.no], g.example]))}${small('SIA suggests a choice for each item from the vision and the BRD. The architect decides. One group is one chunk.')}`)}`
  });

  /* ---- ADRs ---- */
  const ADRS = [
    { id: 'ADR-001', name: 'Use the database inside Node.js', status: 'Approved', on: '8 Jan 2027', why: 'SIA needs a database on one server. Few people will look after it.', options: [['The database inside Node.js', 'Nothing to install', 'Still young'], ['A database server', 'Known by many', 'One more program to run and to protect']], choice: 'The database inside Node.js.', then: ['One server for each application is enough.', 'If many more people come, the database is replaced in one place.'] },
    { id: 'ADR-002', name: 'Keep the text of documents in the database', status: 'Approved', on: '8 Jan 2027', why: 'The word "Validated" is worth something only when it is certain which text it belongs to.', options: [['Text in the database, files as copies', 'A save is complete or not done', 'A changed file has no effect'], ['Text in files', 'Any program can change it', 'Text and status can differ']], choice: 'Text in the database, files as copies.', then: ['SIA writes a copy into the folder of the project.', 'A text that was written by hand is registered as a draft.'] },
    { id: 'ADR-003', name: 'SIA and RAM exchange numbered files', status: 'Approved', on: '12 Jan 2027', why: 'SIA and RAM have to work when the other one is stopped.', options: [['Numbered files in one folder', 'No side waits for the other', 'Seconds, not at once'], ['One asks the other over the network', 'At once', 'Fails when the other is stopped']], choice: 'Numbered files in one folder.', then: ['RAM shows a publish after a few seconds.', 'The decisions of RAM come back to SIA in the same way.'] },
    { id: 'ADR-004', name: 'One database for all projects', status: 'Approved', on: '14 Jan 2027', why: '50 projects of several customers are expected.', options: [['One database', 'Simple to run and to back up', 'Every question has to name the project'], ['One database for each project', 'Separate by nature', '50 databases to look after']], choice: 'One database. A customer who asks gets an installation of its own.', then: ['Every record belongs to exactly one project.', 'A test proves that no project sees another.'] },
    { id: 'ADR-005', name: 'Mark a project as archived, never delete it', status: 'In review', on: '19 Jan 2027', why: 'A finished project has to leave the list, and its records have to stay.', options: [['Mark it', 'Can be brought back', 'The database grows'], ['Move it into an archive file', 'The database stays small', 'Bringing it back takes work']], choice: 'Proposed: mark it.', then: ['The title and the code stay taken.', 'How long records are kept has to be decided by the compliance owner.'] }
  ];
  add('/adr', sub => {
    if (!sub) return {
      title: 'ADRs', intro: 'ADR means architecture decision record: one page for each big decision, with the reason.',
      html: card('Decisions', `${table('Decisions', ['Id', 'Decision', 'Status', 'Date'], ADRS.map(a => [id(a.id, `#/adr/${a.id}`), a.name, badge(a.status), line(a.on)]))}${small('Later nobody has to ask why. A decision is replaced by a new one, never changed.')}`)
    };
    const a = ADRS.find(x => x.id === sub);
    return a && {
      title: `${a.id}: ${a.name}`, intro: `${badge(a.status)} ${a.status === 'Approved' ? 'Tom Berg, architect, on' : 'Waiting for Tom Berg, architect, since'} ${a.on}`,
      html: `${card('Why a decision is needed', `<p>${a.why}</p>`)}${card('What was possible', table('What was possible', ['Option', 'Good', 'Not so good'], a.options))}
        <div class="two">${card('Decision', `<p>${a.choice}</p>`)}${card('What follows from it', list(a.then))}</div><a class="btn" href="#/adr">All ADRs</a>`
    };
  });

  /* ---- Standards ---- */
  /* area, rules, changed for this application, what and why */
  const AREAS = [['Architecture', 7, 0], ['Coding and review', 10, 1, 'A second AI session reviews first, because the team is small'], ['API and exchange', 10, 0], ['Database and data', 10, 0], ['Security', 11, 1, 'Sign-in with a password until the company sign-in exists'], ['Logs and health', 8, 0], ['Speed', 6, 1, 'One second for a page, because of <span class="mono">NFR-PROJECT-01</span>'], ['Failures and recovery', 7, 0], ['Testing and quality', 10, 0], ['Delivery and operation', 8, 1, 'A person starts each installation'], ['Pages', 9, 1, 'Current Edge, Chrome and Firefox only'], ['Documents', 10, 0]];
  add('/standards', sub => sub ? null : {
    intro: `<span class="mono">SIARAM-STD-001</span> r0.2 · the rules everybody follows, taken from the library and changed where this application needs it`,
    html: `
      ${tiles([['Areas', AREAS.length, 'The same for every application'], ['Rules', sum(AREAS, a => a[1]), 'In all areas'], ['Changed here', sum(AREAS, a => a[2]), 'Each with a reason'], ['As in the library', sum(AREAS, a => a[1] - a[2]), 'A new version of the library is offered']])}
      ${card('Areas', table('Areas', ['No.', 'Area', 'Rules', 'Changed here', 'What and why'], AREAS.map(([name, rules, own, why], i) => [String(i + 1).padStart(2, '0'), name, ['num', rules], ['num', own], why || '<span class="muted">As in the library</span>'])))}
      ${card('How a rule is checked', list(['<b>By itself:</b> the check before every merge fails.', '<b>By a test:</b> a test of the function proves it.', '<b>By a person:</b> the reviewer looks for it.']))}`
  });

  /* ---- Solution design ---- */
  const designed = f => f.status !== 'Not started';
  const done = x => !x.fn || designed(FUNCTIONS.find(f => f.id === x.fn));
  const where = x => x.fn ? (done(x) ? id(x.fn, `#/solution/${x.fn}`) : badge('Not started', 'Not designed yet')) : '<a href="#/architecture">Architecture, for all functions</a>';
  add('/solution', sub => {
    const covered = BRD.filter(done), left = BRD.filter(x => !done(x));
    if (!sub) return {
      intro: `<span class="mono">SIARAM-SOL-PROJECT</span> r0.4 · how each function works. ${APPROVED}`,
      html: `
        ${tiles([['Functions designed', `${FUNCTIONS.filter(designed).length} of ${FUNCTIONS.length}`, 'One function is one chunk'], ['BRD items covered', `${covered.length} of ${BRD.length}`, `${left.length} belong to FN-05`], ['Calls in the contract', CALLS.filter(c => designed(FUNCTIONS.find(f => f.id === c[3]))).length, `${CALLS.length} when all functions are designed`]])}
        ${card('Functions', table('Functions', ['Id', 'Function', 'Covers', 'Status'], FUNCTIONS.map(f => [id(f.id, `#/solution/${f.id}`), f.name, ['mono', BRD.filter(x => x.fn === f.id).map(x => x.id).join('<br>')], badge(f.status)])))}
        ${card(`Is the whole BRD covered? <span class="tag num">${covered.length} of ${BRD.length}</span>`, `<div class="note warn"><div><b>${left.length} items have no design yet:</b> ${left.map(x => x.id).join(', ')}. The last chunk cannot be validated before they have one.</div></div><details><summary>Read the whole list</summary>${table('Coverage of the BRD', ['BRD item', 'What it says', 'Designed in'], BRD.map(x => [id(x.id), x.text, where(x)]))}</details>`)}`
    };
    const f = FUNCTIONS.find(x => x.id === sub);
    if (!f) return null;
    const calls = CALLS.filter(c => c[3] === f.id);
    return {
      title: `${f.id}: ${f.name}`, intro: `${badge(f.status)} <span class="mono">SIARAM-SOL-PROJECT</span> · ${f.status === 'Validated' ? 'reviewed by Tom Berg, architect' : f.status === 'In review' ? 'waiting for Tom Berg, architect' : 'the next chunk. This is what SIA would suggest'}`,
      html: `<div class="two">${card('What happens', `<ol style="padding-left:20px">${f.steps.map(s => `<li style="margin-bottom:8px">${s}</li>`).join('')}</ol>`)}${card('When it goes wrong', `<p>${f.fails}</p>`)}</div>
        ${card('What it covers', table('What it covers', ['BRD item', 'What it says', 'From'], BRD.filter(x => x.fn === f.id).map(x => [id(x.id), x.text, id(x.need, '#/expectations')])))}
        <div class="two">${card('Calls', `${list(calls.map(c => `<span class="mono">${c[0]} ${c[1]}</span><br><span class="small muted">${c[2]}</span>`))}<p class="small" style="margin-top:8px"><a href="#/contracts">Open the contracts</a></p>`)}
        ${card('Data and stories', `<p><b>Data:</b> <span class="mono">${f.entities.join(', ')}</span> <a href="#/data-model">Open</a></p><p style="margin-top:8px"><b>Stories later:</b> ${STORIES.filter(s => BRD.some(x => x.story === s.id && x.fn === f.id)).map(s => `<a href="#/planning/${s.id}">${s.id} ${s.name}</a>`).join(', ')}</p>`)}</div>
        <a class="btn" href="#/solution">All functions</a>`
    };
  });

  /* ---- Data model ---- */
  const ENTITIES = [
    ['project', 'One application', '50', 'Name of the person who created it', [['code', 'Three to six letters, never changes'], ['status', 'Draft, in review, approved or archived'], ['created_at, created_by', 'Who created it, and when']]],
    ['project_revision', 'What was described, each time it was kept', '200', 'Name of the compliance owner', [['title, about', 'What the application is'], ['customer', 'Whose application it is'], ['repository, output', 'The two folders']]],
    ['project_choice', 'Areas, regions, kinds of data and packs that were chosen', '1,500', 'None', [['kind', 'Area, region, data or pack'], ['item', 'The entry of the library, with its revision']]],
    ['project_approval', 'Who sent, approved or sent back', '150', 'Names of those who decided', [['step', 'Sent, approved or sent back'], ['comment', 'Needed when it is sent back'], ['done_at, done_by', 'Who decided, and when']]]
  ];
  add('/data-model', sub => sub ? null : {
    intro: `<span class="mono">SIARAM-DAT-PROJECT</span> r0.2 · which information is kept, for how long, and what is personal`,
    html: `
      ${card(`What is kept ${badge('In review')}`, `${table('What is kept', ['Name', 'What it is', 'In the first year', 'Personal data', 'Belongs to'], ENTITIES.map((e, i) => [id(e[0]), e[1], ['num', `about ${e[2]}`], e[3] === 'None' ? '<span class="muted">None</span>' : e[3], i ? id('project') : '<span class="muted">Nothing above it</span>']))}${small('One project has many revisions, choices and approvals. The 50 projects come from the vision, the other figures are estimates. Tom Berg reviews on behalf of the DBA, because nobody has this role yet.')}`)}
      ${card('Fields', ENTITIES.map(e => `<details style="margin-bottom:8px"><summary><b class="mono">${e[0]}</b> ${e[1]}</summary>${table(`Fields of ${e[0]}`, ['Field', 'Meaning'], e[4].map(([a, b]) => [id(a), b]))}</details>`).join(''))}
      ${card('How long it is kept', table('How long it is kept', ['Information', 'Kept', 'Decided by'], [['Project, revisions and approvals', 'Proposed: as long as the platform exists', 'Priya Das, data protection officer. Still open, see <a href="#/adr/ADR-005">ADR-005</a>'], ['Usage records', 'Five years', 'Priya Das, data protection officer'], ['Name of a person who left', '<b>Not decided yet</b>', 'Priya Das, data protection officer']]))}`
  });

  /* ---- API and event contracts ---- */
  add('/contracts', sub => sub ? null : {
    intro: `<span class="mono">SIARAM-API-PROJECT</span> 0.4 · what the parts say to each other. Agreed before anybody writes code`,
    html: `
      ${card('Calls', `${table('Calls', ['Call', 'What it does', 'Function', 'Status'], CALLS.map(c => { const f = FUNCTIONS.find(x => x.id === c[3]); return [['mono', `${c[0]} ${c[1]}`], c[2], id(f.id, `#/solution/${f.id}`), badge(f.status)]; }))}${small('GET reads something, POST adds or does something, PUT saves a change.')}`)}
      ${card('Events', `${table('Events', ['Event', 'When', 'Who listens', 'Status'], [[id('project.approved'), 'A platform admin approved a project', 'RAM: the project appears in its list', badge('In review')], [id('project.archived'), 'A project was archived or brought back', 'RAM: the project leaves the list, or returns', badge('Not started')]])}${small('An event reaches RAM as a numbered file. See <a href="#/adr/ADR-003">ADR-003</a>.')}`)}
      <div class="two">${card('Example: check both folders', `<div class="scroll" tabindex="0" role="region" aria-label="Example"><pre class="mono" style="margin:0">POST /folder-checks
{ "repository": "softsmith/shop",
  "output": "softsmith/shop/sia" }

200
{ "passed": false,
  "problems": [
    { "field": "repository",
      "text": "Another project uses it" } ] }</pre></div>`)}
      ${card('Checks', checks([['Passed', 'Every call names its function and its errors.'], ['Passed', 'Every example fits its description.'], ['Passed', 'Nothing breaks what RAM reads today.'], ['Warning', 'FN-05 is not designed yet, so 2 calls and 1 event are only proposed.']]))}</div>`
  });
})();
