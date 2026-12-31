/* Early ideas for RAM: build matrix, decisions and ADRs, risks, change requests, trend, data and sources. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge } = Shell;
  const { STORIES, BUILD_STEPS, far, EPICS, DAY, DECISIONS, ADRS, RISKS, CHANGES, CHANGE_STEPS, ARTIFACTS, CHUNKS, SCORES, METRICS, QUESTIONS, PUBLISHED, table, card, tiles, id, line, checks, list, small, chart, dayOf, addRam, app, toSia } = Early;
  const none = text => `<span class="muted">${text}</span>`;
  const inSia = (code, href) => id(code, app.sia.url && `${app.sia.url}${href}`);
  const cell = (n, k) => n > k ? '<span class="mark ok" aria-hidden="true">✓</span><span class="sr">Done</span>' : n === k && n ? '<span class="mark warn" aria-hidden="true">◐</span><span class="sr">In progress</span>' : '<span class="mark" aria-hidden="true">○</span><span class="sr">Not started</span>';

  /* ---- Build matrix ---- */
  const merged = STORIES.filter(s => far(s) === 5), now = STORIES.find(s => far(s) === 1);
  addRam('/build', sub => sub ? null : {
    label: 'Build matrix', sia: '#/build', day: DAY[5], before: 'there were no stories yet', intro: 'Which step each story is in',
    html: `${tiles([['Stories done', `${merged.length} of ${STORIES.length}`, `The last one on ${merged.at(-1).merged}`], ['In build', now.id, now.name], ['Still to come', STORIES.length - merged.length - 1, 'In the order of the plan']])}
      ${card('Story by step', `${table('Story by step', ['Story', 'Epic', ...BUILD_STEPS, 'Merged on'], STORIES.map(s => [`${app.sia.url ? `<a class="mono" href="${app.sia.url}#/planning/${s.id}">${s.id}</a>` : `<span class="mono">${s.id}</span>`} ${s.name}`, line(EPICS.find(e => e[0] === s.epic)[1]), ...BUILD_STEPS.map((x, k) => cell(far(s), k)), line(s.merged || none('Not yet'))]))}${small('✓ done, ◐ in progress, ○ not started. Merged means: it is now part of the application.')}`)}
      <a class="btn" href="#/stage/5">Open stage 5</a>`
  });

  /* ---- Decisions and ADRs ---- */
  const f = { area: '' };
  addRam('/decisions', sub => {
    if (sub) return null;
    const kept = DECISIONS.filter(d => !f.area || d.area === f.area), areas = [...new Set(DECISIONS.map(d => d.area))];
    return {
      label: 'Decisions and ADRs', sia: '#/adr', intro: `Who decided what, and where it is written down. ${DECISIONS.length} decisions`,
      html: `<form class="card filters" aria-label="Filter the decisions"><div class="field"><label for="f-area">Area</label><select id="f-area"><option value="">All areas</option>${areas.map(a => `<option ${a === f.area ? 'selected' : ''}>${a}</option>`).join('')}</select></div></form>
        ${card(`${kept.length} of ${DECISIONS.length} decisions`, `${table('Decisions', ['Id', 'Decision', 'Area', 'Stage', 'Decided by', 'Date', 'Written in'], kept.map(d => [id(d.id), d.text, line(d.area), ['num', d.stage], d.by, line(d.on), id(d.doc, `#/artifacts/${d.doc}`)]))}${small('Decisions are recorded in SIA, on the page where the work happens. The go or no-go for a stage is on the page of the stage.')}`)}
        ${card('ADR register', `<div class="note"><div><b>Looks ahead to ${DAY[3]}.</b> There is no ADR yet. They come with stage 3.</div></div><p style="margin-bottom:12px">ADR means architecture decision record: one page for each big decision, with the reason.</p>${table('ADR register', ['Id', 'Decision', 'Status', 'Date', 'Why it was needed'], ADRS.map(a => [inSia(a.id, `#/adr/${a.id}`), a.name, badge(a.status), line(a.on), a.why]))}`)}`,
      after: v => { v.querySelector('#f-area').onchange = e => { f.area = e.target.value; app.render(); document.querySelector('#f-area').focus(); }; }
    };
  });

  /* ---- Risks ---- */
  const LEVELS = ['High', 'Medium', 'Low'], open = RISKS.filter(r => r.open);
  const weight = { Low: 1, Medium: 2, High: 3 }, kind = r => { const w = weight[r.chance] * weight[r.impact]; return w >= 6 ? 'High' : w >= 3 ? 'Medium' : 'Low'; };
  addRam('/risks', sub => sub ? null : {
    label: 'Risks', sia: '#/vision', intro: 'What could go wrong, and who takes care of it',
    html: `${tiles([['Open risks', open.length, `${RISKS.length - open.length} closed`], ['Serious', open.filter(r => kind(r) === 'High').length, 'Likelihood and impact together'], ['With an owner', `${open.filter(r => r.owner).length} of ${open.length}`, 'And with a next step']])}
      ${card('All risks', table('Risks', ['Id', 'What could happen', 'Likelihood', 'Impact', 'What is done', 'Owner', 'Since', 'Status'], RISKS.map(r => [id(r.id), r.text, r.chance, r.impact, r.then, line(r.owner), line(r.since), r.open ? badge('In progress', 'Open') : badge('Completed', 'Closed')])))}
      ${card('Open risks at a glance', `${table('Likelihood and impact', ['Likelihood', 'Low impact', 'Medium impact', 'High impact'], LEVELS.map(c => [`<b>${c}</b>`, ...['Low', 'Medium', 'High'].map(i => open.filter(r => r.chance === c && r.impact === i).map(r => tag(r)).join(' ') || none('None'))]))}${small('◆ marks a serious risk. Risks are recorded in SIA. RAM shows them after the next publish.')}`)}`
  });
  function tag(r) { return badge(kind(r) === 'High' ? 'Conditional' : 'Inactive', r.id); }

  /* ---- Change requests ---- */
  const state = c => c.at > 10 ? badge('Completed') : badge('In progress', `Step ${c.at} of 10`);
  const ahead = { day: DAY[8], before: 'the application was not live yet' };
  addRam('/changes', sub => {
    if (!sub) return {
      label: 'Change requests', sia: '#/changes', ...ahead, intro: 'What changes after go-live, and how far it is',
      html: `${tiles([['Change requests', CHANGES.length, 'Since 29 Mar 2027'], ['Closed', CHANGES.filter(c => c.at > 10).length, 'All 10 steps done'], ['Waiting for a decision', CHANGES.filter(c => c.at < 3).length, CHANGES.filter(c => c.at < 3).map(c => c.id).join(', ')]])}
        ${card('Change requests', table('Change requests', ['Id', 'What', 'Asked for by', 'Since', 'Size', 'Status'], CHANGES.map(c => [id(c.id, `#/changes/${c.id}`), c.name, c.by, line(c.on), line(c.size), state(c)])))}
        ${card('The 10 steps', `${table('Change request by step', ['Step', ...CHANGES.map(c => c.id)], CHANGE_STEPS.map(([n], k) => [`${k + 1}. ${n}`, ...CHANGES.map(c => c.at > k + 1 ? cell(9, 0) : c.at === k + 1 ? '<span class="mark warn" aria-hidden="true">◐</span><span class="sr">In progress</span>' : cell(0, 1))]))}${small('✓ done, ◐ in progress, ○ not started. Requests are entered in SIA.')}`)}`
    };
    const c = CHANGES.find(x => x.id === sub);
    return c && {
      label: 'Change requests', title: `${c.id}: ${c.name}`, crumb: c.id, sia: `#/changes/${c.id}`, ...ahead, intro: `${state(c)} ${c.by} · ${c.on}`,
      html: `<div class="two">${card('What it changes', list(c.effect))}${card('Decision', `<p>${c.said}</p>`)}</div>
        ${card('The 10 steps', checks(CHANGE_STEPS.map(([n, text], i) => [i + 1 < c.at ? 'Completed' : i + 1 === c.at ? 'In progress' : 'Not started', `<b>${i + 1}. ${n}.</b> ${text}`])))}
        <a class="btn" href="#/changes">All change requests</a>`
    };
  });

  /* ---- Trend ---- */
  const DAYS = ['30 Nov 2026', '4 Dec 2026', '11 Dec 2026', '18 Dec 2026', '24 Dec 2026'], until = (dates, d) => dates.filter(x => dayOf(x) <= dayOf(d)).length;
  const grow = dates => DAYS.map(d => [d, until(dates, d)]);
  const approved = ARTIFACTS.filter(a => a.status === 'Approved').map(a => a.on);
  addRam('/trend', sub => sub ? null : {
    label: 'Trend', intro: 'How the project develops from week to week',
    html: `<div class="two">${card('Artifacts', chart({ title: 'Approved artifacts', points: grow(approved), max: 10 }) + small(`${approved.length} of ${ARTIFACTS.length} are approved. The last four came on 24 Dec 2026.`))}
      ${card('Decisions', chart({ title: 'Recorded decisions', points: grow(DECISIONS.map(d => d.on)), max: 20 }) + small('Two of them in the last week.'))}
      ${card('Chunks of RUN-003', chart({ title: 'Validated chunks', points: [['18 Dec 2026', 0], ['19 Dec 2026', 5], ['24 Dec 2026', CHUNKS.filter(c => c[2] === 'Validated').length]], max: 12 }) + small(`Of ${CHUNKS.length} chunks. The run started on 18 Dec 2026.`))}
      ${card('Scores', `<p>Each score has its own history, with its pass mark.</p><p style="margin-top:12px"><a class="btn" href="#/quality">Open quality</a></p>`)}</div>
      ${small('One picture for each figure, because they count different things. Delivery metrics join when the first ones are measured.')}`
  });

  /* ---- Data and sources ---- */
  const old = SCORES.filter(s => s.old).length, unsure = SCORES.filter(s => !s.by).length;
  addRam('/data', sub => sub ? null : {
    label: 'Data and sources', sia: '#/runs/RUN-003', intro: 'Where the figures come from, how old they are, and what is missing',
    html: `
      ${card('Sources', `${table('Sources', ['What', 'Comes from', 'Newest record', 'Status'], [
        ['Projects, run, documents, reviews', 'Published by SIA', line(PUBLISHED), badge('Passed', 'Read')], ['Decisions, risks, open questions', 'Published by SIA', line(PUBLISHED), badge('Passed', 'Read')], ['Files and commits', 'Repository, through SIA', line('24 Dec 2026, 18:22'), badge('Passed', 'Read')],
        ['Scores and go or no-go', 'RAM itself', line('24 Dec 2026'), badge('Passed', 'Complete')], ['Delivery metrics', 'Published by SIA', none('None'), badge('Not measured yet')], ['Tests and defects', 'Published by SIA', none('None'), badge('Not started')]])}${small('SIA writes format 1, and this RAM reads format 1. RAM never changes a record of SIA.')}`)}
      ${card('Warnings', checks([['Warning', `<a href="#/quality/QS-005">${old} score is out of date</a>. The BRD changed after it was scored.`], ['Warning', `<a href="#/quality">${unsure} scores are not confirmed</a> by a person.`], ['Warning', `<a href="#/gaps">${QUESTIONS.filter(q => q[3] === 'No owner yet').length} open question has no owner</a>, and ${QUESTIONS.filter(q => !q[4]).length} does not say what it blocks.`], ['Warning', '<a href="#/stage/1">Stage 1 is completed</a>, but 2 requirements that came later wait for an answer.'], ['Passed', 'Every document names what it was made from.'], ['Passed', 'All scores were added up again, with the same result.']]))}
      ${card('What is missing, and how it is said', table('Words for missing data', ['Words', 'Meaning', 'Example today'], [
        [badge('Not measured yet'), 'It can be measured, but there is no result', `${METRICS.length} delivery metrics`], [badge('Not reviewed'), 'There is a rubric, but no score', 'Stages 3 and 4'], [badge('No rubric yet'), 'Nobody has written the rules for it', 'Stage 0 to 1'], [badge('Not applicable'), 'It does not belong here', 'Quality score of the build'], [badge('Not started'), 'The work has not begun', 'Stages 3 to 8']]) + small('Missing data is never shown as 0 or in red, because it is not a bad result.'))}`
  });
})();
