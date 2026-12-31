/* Early ideas for RAM: the stage pages 0, 1 and 3 to 8, in the layout of stage 2. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge } = Shell;
  const { STAGES, DAY, BRD, FUNCTIONS, CALLS, STORIES, DEFECTS, TESTS, LOW, CHECKLIST, REPORTED, CHANGES, ADRS, DECISIONS, ARTIFACTS, SCORES, LATER, NEEDS, PUBLISHED, testsRun, testsPassed, metricsOf, scoreBadge, band, far, pct, sum, table, card, checks, small, line, id, app, toSia, dress, gates, gate } = Early;
  const score = doc => SCORES.find(s => s.doc === doc && !s.gap);
  const designed = BRD.filter(x => !x.fn || FUNCTIONS.find(f => f.id === x.fn).status !== 'Not started').length;
  const valid = FUNCTIONS.filter(f => f.status === 'Validated').length, ready = STORIES.filter(s => s.id !== 'ST-08').length, merged = STORIES.filter(s => far(s) === 5).length;
  const inStory = BRD.filter(x => x.story).length, everywhere = BRD.length - inStory;
  const openThen = DEFECTS.filter(d => d.id !== 'DEF-001'), high = openThen.filter(d => d.severity === 'High');
  const met = CHECKLIST.filter(c => c[0] === 'Passed').length, solved = sum(REPORTED, r => r[4]);
  const count = (a, b, text = '') => badge(a === b ? 'Passed' : 'In progress', `${a} of ${b}${text}`);
  const doc = a => [a.name, a.id, a.status, a.rev, `#/artifacts/${a.id}`];
  const adrs = ADRS.map(a => [a.id, a.name, a.on, a.status]);
  const decided = n => DECISIONS.filter(d => d.stage === n).map(d => [d.id, d.text, d.on, 'Approved']);

  /* status, percent, since. criteria: [text, result, evidence]. steps: [status, text]. dates: [day, what, reached] */
  const PAGES = () => ({
    0: {
      status: 'Completed', percent: 100, dates: 'done 4 Dec 2026', sia: '#/vision',
      go: { go: 'Go', by: 'Ravi Menon, product owner', on: '4 Dec 2026', why: 'The idea is clear enough. Volumes and risks follow in the next run.' },
      after: 'The go was given on what RUN-001 had. RUN-003 wrote the vision again. The results above are of today.',
      criteria: [['Quality score of the vision is 75 or more', scoreBadge(score('SIARAM-VISION-001').score), '<a href="#/quality/QS-003">Score detail</a>'], ['The project is approved', badge('Passed'), '<a href="#/artifacts/SIARAM-PROFILE">Meera Shah, 30 Nov 2026</a>'], ['Every vision chunk is validated', badge('Passed', '5 of 5'), '<a href="#/runs">RUN-003</a>']],
      steps: [['Completed', 'Describe the project and have it approved'], ['Completed', 'Answer the 20 questions'], ['Completed', 'Draft the vision in 5 chunks'], ['Completed', 'Read and validate every chunk']],
      milestones: [['30 Nov 2026', 'Project approved', 1], ['4 Dec 2026', 'Go for stage 0', 1], ['19 Dec 2026', 'Vision r0.4 validated', 1]],
      docs: ARTIFACTS.filter(a => a.stage === 0).map(doc), decisions: decided(0)
    },
    1: {
      status: 'Completed', percent: 100, dates: 'done 15 Dec 2026', sia: '#/expectations',
      go: { go: 'Go', by: 'Ravi Menon, product owner', on: '15 Dec 2026', why: 'Two journeys are enough to begin. Both are written again in the next run.' },
      after: 'The score was 74 on that day. New wishes can still be confirmed after the stage is completed.',
      criteria: [['Quality score of the journeys is 75 or more', scoreBadge(score('SIARAM-UXJ-PROJECT').score), '<a href="#/quality/QS-006">Score detail</a>'], ['Every journey is validated', badge('Passed', '2 of 2'), '<a href="#/artifacts/SIARAM-UXJ-PROJECT">Journeys and screens</a>'], ['Every requirement is confirmed', badge('In progress', `${NEEDS.filter(n => !n.open).length} of ${NEEDS.length}`), '<a href="#/runs">2 came later and wait for an answer</a>'], ['Gap score from the vision', badge('No rubric yet'), 'Nobody has written the rules for it yet']],
      steps: [['Completed', 'Collect what people want, in their own words'], ['Completed', 'Confirm what was understood'], ['Completed', 'Describe journeys and screens'], ['Completed', 'Try the mockups']],
      milestones: [['11 Dec 2026', 'First journeys written', 1], ['15 Dec 2026', 'Go for stage 1', 1], ['24 Dec 2026', 'Both journeys and 3 mockups approved', 1]],
      docs: ARTIFACTS.filter(a => a.stage === 1).map(doc), decisions: decided(1)
    },
    3: {
      status: 'In progress', percent: pct(designed, BRD.length), dates: 'since 5 Jan 2027', sia: '#/solution',
      ask: 'Product owner, by 22 Jan 2027',
      criteria: [['Quality score of the solution design is 75 or more', scoreBadge(LATER.design), 'Scored on r0.4, 19 Jan 2027'], ['Gap score from Business Requirements is 85 or more', scoreBadge(LATER.designGap, 1), `${designed} of ${BRD.length} BRD items have a design. FN-05 is missing`], ['Every function is validated', count(valid, FUNCTIONS.length), toSia('#/solution', 'Functions in SIA', '') || 'Solution design'], ['Every big decision is approved', count(ADRS.filter(a => a.status === 'Approved').length, ADRS.length), '<a href="#/decisions">ADR register</a>']],
      steps: [['In progress', 'Architecture, once for the whole application'], ['Completed', 'Principles, patterns and standards'], ['In progress', `Solution design: ${FUNCTIONS.filter(f => f.status !== 'Not started').length} of ${FUNCTIONS.length} functions`], ['In review', 'Data model'], ['In progress', 'API and event contracts']],
      milestones: [['4 Jan 2027', 'BRD r0.4 approved, go for stage 2', 1], ['14 Jan 2027', '4 ADRs approved', 1], ['22 Jan 2027', 'Go or no-go for stage 3', 0]],
      docs: [['Architecture', 'SIARAM-ARC-001', 'In review', 'r0.3'], ['Principles and patterns', 'SIARAM-PRN-001', 'Approved', 'r0.2'], ['Standards', 'SIARAM-STD-001', 'Approved', 'r0.2'], ['Solution design', 'SIARAM-SOL-PROJECT', 'Draft', 'r0.4'], ['Data model', 'SIARAM-DAT-PROJECT', 'In review', 'r0.2'], ['API and event contracts', 'SIARAM-API-PROJECT', 'Draft', '0.4']], decisions: adrs
    },
    4: {
      status: 'In progress', percent: pct(ready, STORIES.length), dates: 'since 25 Jan 2027', sia: '#/planning',
      ask: 'Product owner, by 29 Jan 2027',
      criteria: [['Every BRD item is in a story', count(BRD.length, BRD.length), `${inStory} in one story, ${everywhere} count for every story`], ['Every function and every call is in a story', badge('Passed', `${FUNCTIONS.length} of ${FUNCTIONS.length}`), `With all ${CALLS.length} calls`], ['Gap score from Solution Design is 85 or more', scoreBadge(LATER.storiesGap, 1), 'Solution design to stories'], ['Quality score of the stories is 75 or more', scoreBadge(LATER.stories), 'Epics and stories'], ['Every story is ready', count(ready, STORIES.length), 'ST-08 is in review']],
      extra: () => card('Are all stories complete?', `${table('Coverage of BRD, design and stories', ['BRD item', 'What it says', 'Design', 'Story'], BRD.map(x => [id(x.id), x.text, x.fn ? id(x.fn, app.sia.url && `${app.sia.url}#/solution/${x.fn}`) : 'For all functions', x.story ? id(x.story, app.sia.url && `${app.sia.url}#/planning/${x.story}`) : 'Every story']))}${small('Nothing is left out: each BRD item has a design and a story.')}`),
      steps: [['Completed', 'Cut the design into epics and stories'], ['Completed', 'Write down when each story is done'], ['In review', `Read every story: ${ready} of ${STORIES.length} are ready`], ['Not started', 'Decide whether the build can start']],
      milestones: [['22 Jan 2027', 'Go for stage 3', 1], ['29 Jan 2027', 'Go or no-go for stage 4', 0], ['1 Feb 2027', 'The build starts', 0]],
      docs: [['Epics and stories', `${STORIES.length} stories in 3 epics`, 'In review', '']], decisions: []
    },
    5: {
      status: 'In progress', percent: pct(merged, STORIES.length), dates: 'since 1 Feb 2027', sia: '#/build',
      ask: 'Product owner, by 19 Feb 2027',
      criteria: [['Every story is merged', count(merged, STORIES.length), '<a href="#/build">Build matrix</a>'], ['Every merged story had a failing test first', count(merged, merged), '<a href="#/build">Build matrix</a>'], ['Every merged story was read by a second person', count(merged, merged), '<a href="#/build">Build matrix</a>'], ['Quality score', badge('Not applicable'), 'Code is checked by tests, not by a score']],
      steps: [['Completed', 'ST-01 to ST-04: ideas, projects, suggestions'], ['In progress', 'ST-05: folders'], ['Not started', 'ST-06 and ST-07: approval and history'], ['Not started', 'ST-08: archive and restore']],
      milestones: [...STORIES.filter(s => s.merged).map(s => [s.merged, `${s.id} merged`, 1]), ['19 Feb 2027', 'All stories merged', 0]],
      docs: [], none: 'This stage writes code, not documents. The code is in the <a href="#/repository">repository</a>.', decisions: []
    },
    6: {
      status: 'In progress', percent: pct(testsPassed, TESTS), dates: 'since 22 Feb 2027', sia: '#/testing',
      ask: 'Product owner, by 12 Mar 2027',
      criteria: [['Every requirement has a test', count(BRD.length, BRD.length), `${TESTS} tests`], ['Every test was run', count(testsRun, TESTS), `${TESTS - testsRun} are planned for 12 Mar 2027`], ['At least 95% of the tests that were run pass', badge('Conditional', `${pct(testsPassed, testsRun)}%`), `${testsPassed} of ${testsRun}. ${testsRun - testsPassed} failed`], ['No high defect is open', badge('Fail', `${high.length} open`), high.map(d => d.id).join(', ')], ['Gap score from stories to tests', badge('No rubric yet'), 'It is still to be written']],
      extra: () => card('Defects', table('Defects', ['Id', 'What happens', 'How bad', 'Found', 'Status'], DEFECTS.map(d => [id(d.id), d.text, d.severity, line(d.found), openThen.includes(d) ? badge('In progress', 'Open') : badge('Completed', 'Closed')]))),
      steps: [['Completed', 'Write the test design'], ['In progress', `Run the tests: ${testsRun} of ${TESTS}`], ['In progress', 'Correct the defects']],
      milestones: [['22 Feb 2027', 'Tests started', 1], ['12 Mar 2027', 'All tests run, DEF-002 closed', 0]],
      docs: [], none: 'The tests are in the repository. Their results are above.', decisions: []
    },
    7: {
      status: 'In progress', percent: pct(met, CHECKLIST.length), dates: 'since 15 Mar 2027', sia: '#/release',
      after: 'RAM shows the evening of this day. The page in SIA shows the morning, just before the decision.',
      fromSia: { go: 'Go', by: 'Ravi Menon, product owner', on: '24 Mar 2027', why: `${LOW.id} is corrected in the first week.` },
      criteria: CHECKLIST.map(([s, text, on, by]) => [text, badge(s), `${by}, ${on}`]),
      steps: [['Completed', 'Check the 10 points of the release'], ['Completed', 'Decide: go or no-go'], ['Not started', 'Inform the users'], ['Not started', 'Install release 1.0']],
      milestones: [['18 Mar 2027', 'Users agree', 1], ['24 Mar 2027', 'Go for release 1.0', 1], ['29 Mar 2027', 'Go-live', 0]],
      docs: [['Release checklist', 'Release 1.0', 'Approved', '']], decisions: [['Release 1.0', `Go, although ${LOW.id} is still open`, '24 Mar 2027', 'Approved']]
    },
    8: {
      status: 'In progress', percent: pct(11, 14), dates: 'since 29 Mar 2027', sia: '#/go-live',
      wait: 'The decision to end this stage is possible from 12 Apr 2027, when the 14 days have passed.',
      criteria: [['14 days have passed', badge('In progress', '11 of 14'), 'Until 11 Apr 2027'], ['No high problem in the last 5 days', badge('Passed'), `${REPORTED.length} reported, none high`], ['Every open point is a change request', badge('Passed'), '<a href="#/changes">CR-003</a>'], ['The backup was checked every day', badge('Passed'), 'Tom Berg, dev lead']],
      extra: () => card('What users reported', `<p>${REPORTED.length} points, ${solved} solved and ${REPORTED.length - solved} open. ${CHANGES.length} change requests came in.</p><p style="margin-top:8px"><a href="#/changes">Open change requests</a></p>`),
      steps: [['Completed', 'Install release 1.0'], ['In progress', 'Watch it closely: day 11 of 14'], ['Not started', 'End the close watch']],
      milestones: [['29 Mar 2027', 'Go-live', 1], ['1 Apr 2027', `${LOW.id} corrected`, 1], ['11 Apr 2027', 'The close watch ends', 0]],
      docs: [['Go-live checklist', 'Release 1.0', 'Draft', '']], decisions: [['CR-002', 'Yes, for release 1.1', '6 Apr 2027', 'Approved'], ['CR-001', 'Yes', '31 Mar 2027', 'Approved']]
    }
  });
  const said = d => `${esc(d.go)} recorded by ${esc(d.by)}, on ${d.on}. ${esc(d.why)}`;

  Early.stagePage = n => {
    const p = PAGES()[n];
    if (!p) return null;
    const s = STAGES[n], day = DAY[n], key = `Stage ${n}`, mine = gates[key], d = mine || p.go || p.fromSia, m = metricsOf(n);
    const decision = p.fromSia ? `<span>Go recorded in SIA by ${p.fromSia.by}, on ${p.fromSia.on}. ${p.fromSia.why}</span><span class="tag">RAM only shows it</span>`
      : p.wait ? `<span class="muted">${p.wait}</span>` : p.go ? `<span>${said(p.go)}</span>`
        : mine ? `<span>${said(mine)}</span><button id="gate">Change decision</button>` : `<button class="primary" id="gate">Record go or no-go</button><span class="muted small">${p.ask}. Scores inform the decision. A person makes it.</span>`;
    const step = (k, word) => STAGES[k] ? `<a class="btn" href="#/stage/${k}">${word}: Stage ${k}</a>` : '';
    return dress({
      label: s.name, title: `${key}: ${s.name}`, sia: p.sia, day, before: `stage ${n} had not started`,
      intro: `${badge(p.status)} ${p.percent}% complete · ${p.dates}`,
      html: `
        ${card(`Exit gate ${badge(d ? d.go : 'Awaiting decision')}`, `${table('Exit gate', ['Criterion', 'Result', 'Evidence'], p.criteria.map(([a, b, c]) => [['what', a], b, ['what', c]]))}
          <div class="row" style="margin-top:16px">${decision}</div>${p.after ? small(p.after) : ''}${mine?.go === 'No-go' ? small('SIA stops the later stages until the decision changes, or someone there continues with a caveat.') : ''}`)}
        ${p.extra ? p.extra() : ''}
        <div class="two">${card('Documents', p.docs.length ? `<ul class="list small">${p.docs.map(([name, code, st, rev, href]) => `<li><b>${href ? `<a href="${href}">${name}</a>` : name}</b> <span class="tag mono">${code}</span> ${badge(st, rev ? `${st} ${rev}` : st)}</li>`).join('')}</ul>` : `<p class="muted">${p.none}</p>`)}
        ${card('Steps', checks(p.steps.map(([a, b]) => [a, b])))}
        ${card('Milestones', checks(p.milestones.map(([on, text, done]) => [done ? 'Completed' : 'Not started', `<b>${on}</b> ${text}`]).map(([a, b]) => [a, b])))}
        ${card('Decisions', p.decisions.length ? `<ul class="list small">${p.decisions.map(([a, b, on, st]) => `<li><b>${a}</b> ${b} <span class="muted">${on}</span>${st === 'Approved' ? '' : ` ${badge(st)}`}</li>`).join('')}</ul><p class="small" style="margin-top:8px"><a href="${n === 8 ? '#/changes' : '#/decisions'}">${n === 8 ? 'All change requests' : 'All decisions'}</a></p>` : '<p class="muted">No decision was recorded in this stage.</p>')}
        ${card('Delivery metrics', `<p>${m.length} metrics belong to this stage. ${n > 4 && n < 7 ? '<a href="#/metrics/later">See the results until 10 Mar 2027</a>' : `<a href="#/metrics">See what is measured</a>`}</p>${small(n < 3 ? 'Nothing is measured yet.' : n < 5 ? 'The first results come on 12 Feb 2027.' : n > 6 ? 'Their results are not drawn in this mockup.' : 'They inform. They change neither the health nor this gate.')}`)}</div>
        <nav class="row noprint" aria-label="Stages in order">${step(n - 1, 'Back')}${step(+n + 1, 'Next')}</nav>`,
      after: v => {
        const b = v.querySelector('#gate');
        if (b) b.onclick = () => gate({ key, title: `Go or no-go for stage ${n}`, scores: 'Look at every criterion first.', on: day, ref: key, href: `#/stage/${n}` });
      }
    }, [['Overview', '#/'], key]);
  };
})();
