/* Early ideas for RAM: artifacts, repository, reviews and gaps, SIA runs. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge, state } = Shell;
  const { ARTIFACTS, MODULES, approvedIn, RUN, CHUNKS, PENDING, QUESTIONS, ANSWERED, ITEMS, REVIEWS, SCORES, NEEDS, TECHNICAL, scoreBadge, formerOf, sum, table, card, tiles, id, line, checks, list, chunks, small, addRam, app, toSia, gates, gate } = Early;
  const art = code => ARTIFACTS.find(a => a.id === code), link = code => `<a class="mono" href="#/artifacts/${code}">${code}</a>`;
  const scoreOf = code => SCORES.find(s => s.doc === code && !s.gap);
  const none = text => `<span class="muted">${text}</span>`;
  const option = (value, on, text = value) => `<option value="${value}" ${value === on ? 'selected' : ''}>${text}</option>`;
  /* A choice in a list draws the page again and stays where the keyboard was */
  const chosen = (v, f) => v.querySelectorAll('[data-f]').forEach(s => { s.onchange = () => { f[s.dataset.f] = s.value; app.render(); document.querySelector(`[data-f="${s.dataset.f}"]`)?.focus(); }; });
  const select = (f, name, label, values, all) => `<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" data-f="${name}">${option('', f[name], all)}${values.map(x => option(x, f[name])).join('')}</select></div>`;

  /* ---- Artifacts ---- */
  const f = { type: '', status: '', module: '' };
  const quality = a => { const s = scoreOf(a.id); return s ? `${scoreBadge(s.score)}${s.old ? ' <span class="tag">out of date</span>' : ''}` : a.type === 'Profile' ? badge('No rubric yet') : a.type === 'Mockup' ? none('Scored with the journeys') : badge('Not reviewed'); };
  addRam('/artifacts', sub => {
    if (!sub) {
      const kept = ARTIFACTS.filter(a => (!f.type || a.type === f.type) && (!f.status || a.status === f.status) && (!f.module || a.module === f.module)), [ok, all] = approvedIn();
      return {
        label: 'Artifacts', sia: '#/runs/RUN-003', intro: `Everything that is written down for this project. ${ok} of ${all} are approved`,
        html: `<form class="card filters" aria-label="Filter the artifacts">${select(f, 'type', 'Type', [...new Set(ARTIFACTS.map(a => a.type))], 'All types')}${select(f, 'status', 'Status', [...new Set(ARTIFACTS.map(a => a.status))], 'Every status')}${select(f, 'module', 'Module', MODULES, 'All modules')}</form>
          ${kept.length ? card(`${kept.length} of ${all} artifacts`, table('Artifacts', ['Id', 'Name', 'Type', 'Module', 'Stage', 'Status', 'Quality', 'Last change'], kept.map(a => [id(a.id, `#/artifacts/${a.id}`), a.name, a.type, a.module, ['num', a.stage], badge(a.status, a.rev ? `${a.status} ${a.rev}` : a.status), quality(a), line(a.versions[0]?.[1] || none('Not yet'))])))
            : state({ title: 'No artifact matches these filters', text: `${all} artifacts are hidden.`, action: '<button data-clear>Show all artifacts</button>' })}`,
        after: v => { chosen(v, f); const b = v.querySelector('[data-clear]'); if (b) b.onclick = () => { f.type = f.status = f.module = ''; app.render(); }; }
      };
    }
    const a = art(sub);
    if (!a) return null;
    const down = ARTIFACTS.filter(x => x.from.includes(a.id)), s = scoreOf(a.id), gs = SCORES.find(x => x.gap && x.doc === a.id), reviews = REVIEWS.filter(r => r[2] === a.id), items = ITEMS.filter(i => i.between.includes(a.id)), d = gates[a.id];
    const flow = codes => codes.length ? list(codes.map(c => `<a href="#/artifacts/${c}">${art(c).name}</a> ${badge(art(c).status)}`)) : `<p class="muted">Nothing yet</p>`;
    return {
      label: 'Artifacts', title: a.name, crumb: a.id, sia: a.sia, intro: `${badge(a.status, a.rev ? `${a.status} ${a.rev}` : a.status)} <span class="mono">${a.id}</span> · <a href="#/stage/${a.stage}">Stage ${a.stage}</a> · ${a.module}`,
      html: `
        ${a.status === 'Not started' ? '<div class="note"><div><b>Nobody has begun this document.</b> It is planned, so it counts as not approved.</div></div>' : ''}
        <div class="two">${card('Made from', a.id === 'SIARAM-PROFILE' ? '<p class="muted">Nothing. This is where the project begins.</p>' : flow(a.from))}${card('Used by', flow(down.map(x => x.id)))}</div>
        ${a.versions.length ? card('Versions', table('Versions', ['Version', 'Date', 'What happened'], a.versions.map(([r, on, what]) => [id(r), line(on), what]))) : ''}
        <div class="two">${card('Reviews', reviews.length ? list(reviews.map(r => `${badge(r[4])} ${r[1]}<br><span class="small muted">${r[3]}, ${r[0]}</span>`)) : `<p class="muted">${a.type === 'Mockup' ? 'Read together with the journeys.' : a.id === 'SIARAM-BRD-PROJECT' ? 'No review is finished yet. Chunks A and C are waiting.' : 'No review yet'}</p>`)}
        ${card('Open and closed points', items.length ? list(items.map(i => `<b>${i.id}</b> ${i.text}<br>${i.open ? badge('In progress', 'Open') : badge('Completed', 'Closed')} <span class="small muted">${i.severity} · ${i.owner} · due ${i.due}</span>`)) : '<p class="muted">Nobody found a problem.</p>')}
        ${card('Quality', s ? `<p>${quality(a)} <span class="small muted">scored on ${s.rev}, ${s.on}</span></p><p class="small" style="margin-top:8px"><a href="#/quality/${s.id}">See where points were lost</a></p>${gs ? `<p style="margin-top:12px">${scoreBadge(gs.score, 1)} <span class="small muted">gap score from the journeys</span></p><p class="small" style="margin-top:8px"><a href="#/quality/${gs.id}">See what got lost</a></p>` : ''}` : `<p>${quality(a)}</p>`)}
        ${s ? card(`Go or no-go for this document ${badge(d ? d.go : 'Awaiting decision')}`, `${d ? `<p>${d.by}, on ${d.on}. ${esc(d.why)}</p>` : '<p class="muted">Optional. The decision for the whole stage counts.</p>'}<button id="gate" style="margin-top:12px">${d ? 'Change decision' : 'Record go or no-go'}</button>`) : ''}</div>
        <a class="btn" href="#/artifacts">All artifacts</a>`,
      after: v => { const b = v.querySelector('#gate'); if (b) b.onclick = () => gate({ key: a.id, title: `Go or no-go for ${a.name}`, scores: `The quality score is ${s.score}, with a pass mark of 75.${gs ? ` The gap score is ${gs.score}, with a pass mark of 85.` : ''}`, on: '26 Dec 2026', ref: a.id, href: `#/artifacts/${a.id}` }); }
    };
  });

  /* ---- Repository ---- */
  /* folder, what it is for, files: [name, kind, changed on, by, artifact] */
  const FOLDERS = [
    ['01_mockup', 'What it should do and look like', ['01', '02', '03'].map(n => [`project/SCR-PROJECT-${n}.html`, 'Mockup', '24 Dec 2026', 'Rajesh V', `SCR-PROJECT-${n}`])],
    ['02_design', 'How it will work', []],
    ['03_coding', 'Code and tests', [['project/project-code.mjs', 'Code', '24 Dec 2026', 'Tom Berg', ''], ['project/project-code.test.mjs', 'Test', '24 Dec 2026', 'Tom Berg', '']]],
    ['docs', 'What people should know', [['README.md', 'Text', '30 Nov 2026', 'Tom Berg', '']]],
    ['sia', 'Copies of the documents, written by SIA', [['SIARAM-PROFILE.md', 'Document', '22 Dec 2026', 'SIA', 'SIARAM-PROFILE'], ['RUN-003/SIARAM-VISION-001.md', 'Document', '19 Dec 2026', 'SIA', 'SIARAM-VISION-001'], ['RUN-003/SIARAM-UXJ-PROJECT.md', 'Document', '24 Dec 2026', 'SIA', 'SIARAM-UXJ-PROJECT'], ['RUN-003/SIARAM-BRD-PROJECT.md', 'Document', '24 Dec 2026', 'SIA', 'SIARAM-BRD-PROJECT']]]
  ];
  const files = FOLDERS.flatMap(x => x[2]), kinds = [...new Set(files.map(x => x[1]))], repo = { kind: '' };
  addRam('/repository', sub => sub ? null : {
    label: 'Repository', sia: '#/setup/SIARAM', intro: '<span class="mono">softsmith/ai-sdlc-pipe-platform</span> · which files exist, and which artifact they belong to',
    html: `
      ${tiles([['Files', files.length, `In ${FOLDERS.length} folders`], ['Belong to an artifact', `${files.filter(x => x[4]).length} of ${files.length}`, 'The others are code and texts'], ['Last change', '24 Dec', '2026, 18:22, by Tom Berg']])}
      <form class="card filters" aria-label="Filter the files">${select(repo, 'kind', 'Kind of file', kinds, 'All kinds')}</form>
      ${card('Folders', FOLDERS.map(([name, about, all]) => {
        const kept = all.filter(x => !repo.kind || x[1] === repo.kind);
        return `<details style="margin-bottom:12px" ${kept.length ? 'open' : ''}><summary><b class="mono">${name}</b> ${about} <span class="tag">${!kept.length ? 'No files' : kept.length === 1 ? '1 file' : `${kept.length} files`}</span></summary>${kept.length ? table(`Files in ${name}`, ['File', 'Kind', 'Changed', 'By', 'Artifact'], kept.map(x => [id(x[0]), x[1], line(x[2]), line(x[3]), x[4] ? ['mono', link(x[4])] : none('None')])) : `<p class="muted" style="margin-top:8px">${all.length ? 'No file of this kind.' : 'No files yet. They come with stage 3.'}</p>`}</details>`;
      }).join('') + small('RAM shows names and dates. Code cannot be opened or downloaded here. A document opens as an artifact.'))}`,
    after: v => chosen(v, repo)
  });

  /* ---- Reviews and gaps ---- */
  const confirmed = NEEDS.filter(n => !n.open), inBrd = confirmed.filter(n => n.by), inJourney = confirmed.filter(n => n.journey), both = inJourney.filter(n => n.by);
  /* name, what is compared, covered, all, missing */
  const PAIRS = {
    uxj: ['Journeys and screens to BRD', 'Requirements that a journey names', both, inJourney],
    needs: ['Requirements to journeys and screens', 'Confirmed requirements', inJourney, confirmed],
    brd: ['Requirements to BRD', 'Confirmed requirements', inBrd, confirmed]
  };
  const missing = (a, b) => b.filter(x => !a.includes(x));
  const g = { pair: 'uxj', severity: '', status: '' };
  addRam('/gaps', sub => {
    if (sub) return null;
    const [name, what, a, b] = PAIRS[g.pair], items = ITEMS.filter(i => (!g.severity || i.severity === g.severity) && (!g.status || (g.status === 'Open') === Boolean(i.open)));
    const open = ITEMS.filter(i => i.open), bar = (x, y) => `<progress value="${x}" max="${y}" aria-label="${x} of ${y}"></progress><span class="small num">${x} of ${y}</span>`;
    return {
      label: 'Reviews and gaps', sia: '#/brd', intro: 'What got lost between two steps, what is still open, and who read what',
      html: `
        ${tiles([['Requirements in the BRD', `${inBrd.length} of ${confirmed.length}`, missing(inBrd, confirmed).map(n => n.id).join(', ')], ['Open items', open.length, `${open.filter(i => i.severity === 'High').length} of them is high`], ['Open questions', QUESTIONS.length, `${QUESTIONS.filter(q => q[3] === 'No owner yet').length} has no owner`], ['Reviews', REVIEWS.length, 'Of documents and gates']])}
        ${card('From stage to stage', table('Coverage from stage to stage', ['From', 'To', 'Covered', 'Missing', 'Gap score'], [
          ['0 Initiation & Governance', '1 Discovery & UX', badge('Not measured yet'), none('The points of the vision are not compared yet'), badge('No rubric yet')],
          ['1 Discovery & UX', '2 Business Requirements', bar(inBrd.length, confirmed.length), missing(inBrd, confirmed).map(n => `<b>${n.id}</b> ${n.text}`).join('<br>'), `<a href="#/quality/GS-002">${scoreBadge(SCORES.find(s => s.gap).score, 1)}</a>`],
          ['2 Business Requirements', '3 Solution Design', badge('Not started'), none('<a href="#/stage/3">See how it could look on 20 Jan 2027</a>'), badge('Not reviewed')],
          ['3 Solution Design', '4 Agile Planning', badge('Not started'), none('<a href="#/stage/4">See how it could look on 29 Jan 2027</a>'), badge('Not reviewed')],
          ['4 Agile Planning', '5 Build', badge('Not started'), none('<a href="#/build">See how it could look on 12 Feb 2027</a>'), badge('Not applicable')],
          ['5 Build', '6 Testing', badge('Not started'), none('<a href="#/stage/6">See how it could look on 10 Mar 2027</a>'), badge('No rubric yet')]]))}
        ${card('From document to document', `<div class="filters" style="margin-bottom:12px"><div class="field"><label for="f-pair">Compare</label><select id="f-pair" data-f="pair">${Object.entries(PAIRS).map(([k, p]) => option(k, g.pair, p[0])).join('')}</select></div></div>
          <p><b>${a.length} of ${b.length}.</b> ${what}.</p>${table(name, ['Requirement', 'What it says', 'Journey', 'BRD item', 'Result'], b.map(n => [id(n.id), n.text, n.journey ? id(n.journey) : none('None'), n.by ? id(n.by) : none('None'), a.includes(n) ? badge('Passed', 'Covered') : badge('Warning', 'Missing')]))}`)}
        ${card('Open items', `<div class="filters" style="margin-bottom:12px">${select(g, 'severity', 'How bad', ['High', 'Medium', 'Low'], 'All')}${select(g, 'status', 'Status', ['Open', 'Closed'], 'Open and closed')}</div>
          ${items.length ? table('Open items', ['Id', 'What', 'Kind', 'How bad', 'Artifacts', 'Owner', 'Due', 'Status'], items.map(i => [id(i.id), i.text, line(i.kind), i.severity, ['mono', i.between.map(link).join('<br>')], line(i.owner), line(i.due), i.open ? badge('In progress', 'Open') : badge('Completed', 'Closed')])) : '<p class="muted">No item matches.</p>'}`)}
        ${card('Open questions of all documents', `${table('Open questions', ['Question', 'From', 'Used for now', 'Who answers', 'Blocks'], QUESTIONS.map(([q, from, now, who, blocks]) => [q, from, now, line(who === 'No owner yet' ? `<b>${who}</b>` : who), blocks || '<b>Nothing named yet</b>']))}
          <h3 style="margin:16px 0 8px">Answered</h3>${table('Answered questions', ['Question', 'From', 'Answer', 'Who and when', 'Decision'], ANSWERED.map(([q, from, now, who, dec]) => [q, from, now, line(who), id(dec, '#/decisions')]))}
          ${small('A question is written once, in its document. The one that blocks work soonest comes first.')}`)}
        ${card('Reviews', table('Reviews', ['Date', 'What', 'Who', 'Result', 'Comment', 'Artifact'], REVIEWS.map(r => [line(r[0]), r[1], line(r[3]), badge(r[4]), r[5] || none('None'), r[2] ? ['mono', link(r[2])] : none('Whole stage')])))}`,
      after: v => chosen(v, g)
    };
  });

  /* ---- SIA runs ---- */
  const done = CHUNKS.filter(c => c[2] === 'Validated').length, ask = NEEDS.filter(n => n.open);
  addRam('/runs', sub => sub && sub !== RUN.id ? null : {
    label: 'SIA runs', title: 'SIA runs', sia: `#/runs/${RUN.id}`, intro: 'Where the official status comes from',
    html: `
      ${tiles([['Published run', RUN.id, RUN.purpose], ['Chunks validated', `${done} of ${CHUNKS.length}`, `In ${RUN.docs.length} documents`], ['Reviews waiting', sum(PENDING, p => p[2].length), `For ${PENDING.length} roles`]])}
      ${card(`${RUN.id} ${badge('Active')}`, `<dl class="kv"><dt>Purpose</dt><dd>${RUN.purpose}</dd><dt>Started</dt><dd>${RUN.started}, by Rajesh V</dd><dt>Published</dt><dd>${Early.PUBLISHED}, by Rajesh V</dd></dl>${small('RAM shows one run: the one that was published last. Earlier runs stay in SIA.')}`)}
      ${RUN.docs.map(([type, code, rev, all]) => card(`${type} <a class="tag mono" href="#/artifacts/${code}">${code}</a> <span class="tag">${rev}</span>`, chunks(all))).join('')}
      ${card('Who has to read what', table('Waiting reviews by role', ['Role', 'Person', 'Waiting', 'What'], PENDING.map(([role, who, all]) => [role, line(who), ['num', all.length], all.join('<br>')])))}
      <div class="two">${card('Requirement packs', table('Requirement packs', ['Pack', 'Confirmed', 'To confirm'], [['Business requirements', ['num', confirmed.length], ['num', ask.length]], ['Technical requirements', ['num', TECHNICAL.length], 'None']]))}
      ${card('Compliance packs', checks([['Active', '<b>DPDP</b><br>Data protection in India. Since the run started'], ['Active', '<b>ISO 27001</b><br>Information security. Since 22 Dec 2026, for new drafts']]))}</div>`
  });
})();
