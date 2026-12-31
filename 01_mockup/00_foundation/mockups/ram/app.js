/* RAM mockup: navigation, the overview and one stage page. All data is invented.
   It stands for records SIA has published; RAM never reads SIA itself. */
(function () {
  'use strict';
  const { esc, badge, state, loading, toast, dialog } = Shell;
  /* The address of SIA. Leave url empty and every link to SIA disappears. */
  const SIA = { name: 'SIA', url: '../sia/index.html' };
  /* Only approved projects are offered in the project list */
  const PROJECTS = [{ name: 'AI SDLC Pipe Platform', status: 'Approved' }, { name: 'Software Development Center', status: 'In review' }, { name: 'Open Capability Platform', status: 'In review' }];
  const level = st => st === 'As platform admin' ? 'platform' : st === 'As project admin' ? 'project' : 'member';
  const noProject = st => st === 'No approved project';
  const PUBLISHED = '24 Dec 2026, 18:30';

  /* name, status, percent, quality, dates */
  const STAGES = [
    ['Initiation & Governance', 'Completed', 100, ['Pass', '82'], 'done 4 Dec 2026'],
    ['Discovery & UX', 'Completed', 100, ['Pass', '79'], 'done 15 Dec 2026'],
    ['Business Requirements', 'In progress', 85, ['Conditional', '68'], 'since 16 Dec 2026'],
    ['Solution Design', 'Not started', 0, ['Not reviewed'], 'planned 5 Jan 2027'],
    ['Agile Planning', 'Not started', 0, ['Not reviewed'], 'planned 25 Jan 2027'],
    ['Build', 'Not started', 0, ['Not applicable'], 'planned 1 Feb 2027'],
    ['Testing', 'Not started', 0, ['Not applicable'], 'planned 22 Feb 2027'],
    ['Release & Deployment', 'Not started', 0, ['Not applicable'], 'planned 15 Mar 2027'],
    ['Go-Live & Hypercare', 'Not started', 0, ['Not applicable'], 'planned 29 Mar 2027']
  ];
  const score = ([s, n]) => badge(s, n ? `${s} ${n}` : s);
  let decision = null;

  const EVIDENCE = [['#/artifacts', 'Artifacts', '13_artifact'], ['#/repository', 'Repository', '13_artifact'], ['#/gaps', 'Reviews and gaps', '14_traceability'], ['#/quality', 'Quality', '15_quality'], ['#/metrics', 'Delivery metrics', '16_metrics'], ['#/runs', 'SIA runs', '07_dashboard'], ['#/decisions', 'Decisions and ADRs', '17_decision-risk'], ['#/risks', 'Risks', '17_decision-risk'], ['#/activity', 'Activity', '03_activity-log'], ['#/usage', 'Usage', '06_usage']];
  const ACCESS = [['#/access', 'People and roles', '04_user-access']];
  const ABOUT = [['#/trend', 'Trend', '07_dashboard'], ['#/data', 'Data and sources', '07_dashboard']];
  const EXTRA = [['#/build', 'Build matrix', '19_build'], ['#/changes', 'Change requests', '22_operation']];
  const SCREENS = {};
  for (const [href, label, cap] of [...EVIDENCE, ...ABOUT, ...EXTRA]) SCREENS[href.slice(1)] = { label, cap };
  const items = l => l.map(([href, label]) => ({ href, label }));
  const nav = st => noProject(st) ? [{ items: [{ href: '#/', label: 'Overview' }] }] : [
    { items: [{ href: '#/', label: 'Overview' }] },
    { label: 'Lifecycle', items: [...STAGES.map((s, i) => ({ href: `#/stage/${i}`, label: `${i} ${s[0]}`, mark: s[1] })), ...items([EXTRA[0]])] },
    { label: 'Evidence', items: items(EVIDENCE).filter(i => i.href !== '#/usage' || !Usage.hidden(st)) },
    { label: 'After go-live', items: items([EXTRA[1]]) },
    { label: 'About', items: items([...ABOUT, ...level(st) === 'member' ? [] : ACCESS]) }
  ];

  function common(st) {
    if (noProject(st)) return state({ title: 'No approved project yet', text: 'RAM shows a project once it is approved and published in SIA.', action: SIA.url ? `<a class="btn primary" href="${SIA.url}#/setup">Open project setup in SIA</a>` : '' });
    if (st === 'Loading') return loading('published records');
    if (st === 'Nothing published') return state({ title: 'Nothing published yet', text: 'RAM shows the active run of a project after someone publishes it. Open the active run in SIA and select Publish.', action: SIA.url ? `<a class="btn primary" href="${SIA.url}#/runs">Open runs in SIA</a>` : '' });
    if (st === 'Unreadable records') return '<div class="note bad" role="alert"><div><b>The published records cannot be read.</b> They use format 2, and this RAM reads format 1. Update RAM, or publish again from a matching SIA.</div><a class="btn" href="#/data">See details</a></div>';
    return '';
  }
  const old = st => st === 'Refresh failed' ? `<div class="note warn"><div><b>New records could not be read.</b> You are seeing what SIA published on ${PUBLISHED}.</div><button data-retry>Try again</button></div>` : '';
  const retry = v => { const b = v.querySelector('[data-retry]'); if (b) b.onclick = () => { document.getElementById('mock').value = 'Populated'; app.render(); toast('Records are up to date.'); }; };
  const board = (title, list) => `<section class="card"><h2>${title}</h2><ul class="list small">${list.map(([a, b]) => `<li><b>${a}</b><br><span class="muted">${b}</span></li>`).join('')}</ul></section>`;
  const kpi = (l, v, d, none) => `<div class="kpi"><div class="l">${l}</div><div class="v num ${none ? 'none' : ''}">${v}</div><div class="d">${d}</div></div>`;

  /* Collected from the documents SIA published; the ones that block work soonest come first. The whole list is in early/story.js */
  const QUESTIONS = Early.QUESTIONS.slice(0, 3);
  const questions = () => `<section class="card"><h2>Open questions <span class="tag">3 of ${Early.QUESTIONS.length}</span></h2><div class="scroll"><table><thead><tr><th>Question</th><th>From</th><th>Used for now</th><th>Who answers</th><th>Blocks</th></tr></thead>
    <tbody>${QUESTIONS.map(([q, from, now, who, blocks]) => `<tr><td>${esc(q)}</td><td>${esc(from)}</td><td>${esc(now)}</td><td>${who === 'No owner yet' ? `<b>${who}</b>` : esc(who)}</td><td>${esc(blocks)}</td></tr>`).join('')}</tbody></table></div><p class="small" style="margin-top:8px"><a href="#/gaps">All open questions</a></p></section>`;

  function overview({ state: st }) {
    const page = { crumbs: ['AI SDLC Pipe Platform', 'Overview'], title: 'AI SDLC Pipe Platform', intro: `Run RUN-003 · published by SIA on ${PUBLISHED}`, after: v => { retry(v); Early.overview.after(v); } };
    page.html = common(st);
    if (page.html) { page.intro = ''; if (noProject(st)) { page.title = 'Overview'; page.crumbs = ['Overview']; } return page; }
    /* What RAM shows until the other parts of 07_dashboard are built */
    if (st === 'First version') { page.html = `<div class="card"><dl class="kv"><dt>Customer</dt><dd>SOFTSMITH</dd><dt>Run</dt><dd>RUN-003, started 18 Dec 2026, 09:05</dd><dt>Purpose</dt><dd>BRD with one use case per chunk</dd><dt>Published</dt><dd>${PUBLISHED}, by Rajesh V</dd></dl></div><a class="btn" href="#/usage">Open usage</a>`; return page; }
    page.html = `${old(st)}
      <div class="card"><div class="row"><span class="badge warn"><span aria-hidden="true">◆</span>Health: amber</span><span>The gap score between Discovery & UX and Business Requirements is 76. The pass mark is 85.</span></div></div>
      <section class="card"><h2>Stage 2, Business Requirements, is 85% complete</h2>
        <div class="scroll" tabindex="0" role="region" aria-label="Lifecycle stages"><ol class="strip">${STAGES.map((s, i) => `<li><a href="#/stage/${i}" class="${s[1] === 'Completed' ? 'ok' : s[1] === 'In progress' ? 'warn' : ''} ${i === 2 ? 'now' : ''}" ${i === 2 ? 'aria-current="step"' : ''}><span class="muted">Stage ${i}</span><b>${esc(s[0])}</b>${badge(s[1])}${score(s[3])}<span class="muted">${s[4]}</span></a></li>`).join('')}</ol></div>
        <div class="gaps"><span class="muted">Gap scores</span><span>0 to 1 ${badge('No rubric yet')}</span><span>1 to 2 ${badge('Conditional', 'Conditional 76')}</span><span>2 to 3 ${badge('Not reviewed')}</span></div></section>
      ${Early.overview.filter()}
      <div class="kpis">
        ${kpi('Stages completed', '2 of 9', 'Stage 2 is in progress')}
        ${kpi('Lifecycle progress', '32%', 'Average of the 9 stages')}
        ${kpi('Artifacts approved', ...Early.overview.approved())}
        ${kpi('Stories done', 'No stories yet', 'They start in stage 4', 1)}
        ${kpi('Open high or critical', '1', 'Due 29 Dec 2026')}
        ${kpi('Decisions recorded', '14', '2 in the last week')}
        ${kpi('Average quality score', '80.5', 'Completed stages')}
        ${kpi('Lowest gap score', '76', 'Stage 1 to 2')}
        ${kpi('Delivery metrics', 'Not measured yet', '34 in the catalogue', 1)}
        ${kpi('Scores to refresh', '1', 'Its document changed')}
        ${kpi('Days to go-live', '95', 'Target 29 Mar 2027')}
      </div>
      ${questions()}
      <div class="two">${board('Done', [['BRD chunk A drafted', '22 Dec 2026'], ['Discovery & UX signed off', '15 Dec 2026']])}${board('Doing', [['BRD for Project setup', 'r0.3, 2 of 4 chunks in review'], ['Requirement pack', '2 items to confirm']])}${board('Next', [['Decide go or no-go for stage 2', 'Product owner, by 4 Jan 2027'], ['Start the architecture document', 'Architect, 5 Jan 2027']])}</div>
      ${Early.overview.more()}`;
    return page;
  }

  function stagePage({ params: [n], state: st }) {
    const s = STAGES[+n];
    if (!s) return null;
    const withCaveat = st === 'No-go with caveat';
    const d = withCaveat ? { go: 'No-go', why: 'Two confirmed requirements are not covered by the BRD.' } : decision;
    const page = { crumbs: [['Overview', '#/'], `Stage ${n}`], title: `Stage ${n}: ${s[0]}`, intro: `<span class="row">${badge(s[1])}<span>${s[2]}% complete · ${s[4]}</span></span>`, after: stageEvents };
    const c = common(st);
    if (c) { page.html = c; return page; }
    if (+n !== 2) {
      const idea = early.stage(+n);
      if (idea) return { ...idea, html: old(st) + idea.html, after: v => { retry(v); idea.after(v); } };
      page.html = old(st) + (s[1] === 'Not started'
        ? state({ title: 'This stage has not started', text: `It is ${s[4]}. Its gate, steps and documents appear once SIA publishes work for it.` })
        : state({ title: 'Sample page: see stage 2', text: 'Every stage page has the same layout. This mockup fills in stage 2 only.', action: '<a class="btn" href="#/stage/2">Open stage 2</a>' }));
      return page;
    }
    page.html = `${old(st)}<section class="card"><h2>Exit gate ${badge(d ? d.go : 'Awaiting decision')}</h2>
        <div class="scroll"><table><thead><tr><th>Criterion</th><th>Result</th><th>Evidence</th></tr></thead><tbody>
        <tr><td>Quality score of the BRD is 75 or more</td><td>${badge('Conditional', 'Conditional 68')} <span class="tag">scored on r0.2, out of date</span></td><td><a href="#/quality">Score detail</a></td></tr>
        <tr><td>Gap score from Discovery & UX is 85 or more</td><td>${badge('Conditional', 'Conditional 76')}</td><td><a href="#/gaps">2 requirements not covered</a></td></tr>
        <tr><td>Every BRD chunk is validated</td><td>${badge('In progress', '0 of 4')}</td><td><a href="#/runs">RUN-003</a></td></tr></tbody></table></div>
        <div class="row" style="margin-top:16px">${d ? `<span>${esc(d.go)} recorded by Ravi Menon, product owner, on 25 Dec 2026. ${esc(d.why)}</span><button id="gate">Change decision</button>` : '<button class="primary" id="gate">Record go or no-go</button><span class="muted small">Scores inform the decision. A person makes it.</span>'}</div>
        ${withCaveat ? '<div class="note warn" style="margin:16px 0 0"><div><b>SIA continued to stage 3 with a caveat.</b> The two requirements are added in r0.4 by 5 Jan 2027. Recorded in SIA by Rajesh V, project admin, on 25 Dec 2026.</div></div>' : d && d.go === 'No-go' ? '<p class="small muted" style="margin-top:12px">SIA stops before stage 3 until the decision changes or someone there continues with a caveat.</p>' : ''}</section>
      <div class="two"><section class="card"><h2>Documents</h2><ul class="list small"><li><b>BRD for Project setup</b> <span class="tag mono">SIARAM-BRD-PROJECT</span> ${badge('Draft', 'Draft r0.3')}</li></ul></section>
      <section class="card"><h2>Delivery metrics</h2><p>${badge('Not measured yet')} <span class="small muted">4 metrics belong to this stage.</span></p></section></div>`;
    return page;
  }
  function stageEvents(v) {
    retry(v);
    const b = v.querySelector('#gate');
    if (b) b.onclick = () => dialog({
      title: 'Go or no-go for stage 2', confirm: 'Record decision',
      body: `<p style="margin-bottom:12px">The quality and gap scores are both conditional. The decision is kept in RAM with your name and role. A no-go stops the next stage in SIA.</p>
        <fieldset style="border:0;padding:0;margin:0 0 12px"><legend class="lbl">Decision</legend><div class="row"><label><input type="radio" name="go" value="Go" required> Go</label><label><input type="radio" name="go" value="No-go" required> No-go</label></div></fieldset>
        <div class="field"><label for="why2">Reason or conditions</label><textarea id="why2" name="why" required></textarea></div>`,
      onConfirm: f => { document.getElementById('mock').value = 'Populated'; decision = { go: f.get('go'), why: f.get('why') }; Activity.add(`${decision.go} for stage 2, Business Requirements: "${decision.why}"`, { who: 'Ravi Menon', role: 'product owner', kind: 'Gate', ref: 'Stage 2', href: '#/stage/2', own: 1 }); app.render(); toast(`${decision.go} recorded for stage 2.`); }
    });
  }

  function laterPage({ path, state: st }) {
    const s = SCREENS[path.split('/').slice(0, 2).join('/')];
    if (!s) return null;
    if (noProject(st)) return { crumbs: [s.label], title: s.label, html: common(st) };
    /* An early idea is shown until the capability has a page of its own. Its route comes first then */
    const idea = early.page({ path }), missing = idea && common(st);
    if (missing) return { ...idea, intro: '', actions: '', html: missing, after: retry };
    if (idea) return { ...idea, html: old(st) + idea.html, after: v => { retry(v); idea.after?.(v); } };
    if (path.split('/')[2]) return null;
    return { crumbs: [['Overview', '#/'], s.label], title: s.label, html: state({ title: 'Not designed yet', text: `This screen is designed in 01_mockup/${s.cap}. The frame, components and states around it are already settled here.`, action: '<a class="btn" href="#/">Back to the overview</a>' }) };
  }

  const Usage = UsageScreens({ app: 'RAM', common, retry, render: () => app.render(), level, sample: 1, current: () => 1, runs: { has: () => true }, notice: old });
  const Activity = ActivityScreens({ app: 'RAM', common, retry, level, current: () => 'SIARAM', notice: old });
  const Access = AccessScreens({ activity: Activity, app: 'RAM', other: 'SIA', home: '#/', common: st => ['Loading', 'No approved project'].includes(st) ? common(st) : '', retry, level, render: () => app.render(), projects: () => [{ code: 'SIARAM', name: 'AI SDLC Pipe Platform', customer: 'SOFTSMITH' }], current: () => 'SIARAM' });
  const user = st => level(st) === 'platform' ? { name: 'Meera Shah', role: 'Platform admin' } : level(st) === 'project' ? { name: 'Rajesh V', role: 'Project admin' } : st === 'As person of a customer' ? { name: 'Elena Rossi', role: 'Stakeholder, AISMITH' } : { name: 'Ravi Menon', role: 'Product owner' };
  const early = Early.startRam({ sia: SIA, activity: Activity, render: () => app.render(), user: () => user(document.getElementById('mock').value), decision: () => decision });
  const app = Shell.mount({
    id: 'ram', name: 'RAM', longName: 'Review, Assurance & Monitoring', home: '#/', apps: [SIA, { name: 'RAM' }], nav, search: 'Search artifacts and decisions', print: true,
    projects: st => noProject(st) ? [] : PROJECTS, account: Access.account, onRender: Access.onRender,
    user,
    mockStates: ['Populated', 'Nothing published', 'Loading', 'Refresh failed', 'Unreadable records', 'No-go with caveat', 'No approved project', 'As project admin', 'As platform admin', 'Session ended', 'Email not sent', 'Wrong password', 'Too many attempts', 'Link expired', 'No usage published', 'As person of a customer', 'First version'],
    routes: [...Access.routes, ...Activity.routes, ...Usage.routes, [/^\/$/, overview], [/^\/stage\/(\d)$/, stagePage], [/^\/[\w-]+(?:\/[\w-]+)?$/, laterPage]]
  });
})();
