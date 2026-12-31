/* Early ideas for SIA, stages 4 to 6: epics and stories, stories in build, tests and defects. All data is invented. See story.js */
(function () {
  'use strict';
  const { badge } = Shell;
  const { BRD, FUNCTIONS, CALLS, EPICS, STORIES, DEFECTS, sum, table, card, tiles, id, line, checks, list, small, add, app } = Early;
  const items = s => BRD.filter(x => x.story === s.id), functionsOf = s => [...new Set(items(s).map(x => x.fn))];
  const inAll = BRD.filter(x => !x.story);

  /* ---- Stage 4 ---- */
  const ready = s => s.id !== 'ST-08';
  add('/planning', sub => {
    if (!sub) return {
      intro: 'The approved BRD and design, cut into stories that one person can finish in a few days.',
      html: `
        ${tiles([['Stories', STORIES.length, `In ${EPICS.length} epics`], ['Ready to build', `${STORIES.filter(ready).length} of ${STORIES.length}`, 'ST-08 is in review'], ['BRD items covered', `${BRD.length} of ${BRD.length}`, `${inAll.length} of them in every story`], ['Functions covered', `${FUNCTIONS.length} of ${FUNCTIONS.length}`, `With all ${CALLS.length} calls`]])}
        ${EPICS.map(([e, name]) => card(`${e}: ${name}`, table(`Stories of ${e}`, ['Id', 'Story', 'Covers', 'Function', 'Size', 'Status'], STORIES.filter(s => s.epic === e).map(s => [id(s.id, `#/planning/${s.id}`), s.name, ['mono', items(s).map(x => x.id).join('<br>')], ['mono', functionsOf(s).join(', ')], s.size, ready(s) ? badge('Validated', 'Ready') : badge('In review')])))).join('')}
        ${card('Can the build start?', `${checks([['Passed', `Every one of the ${BRD.length} BRD items is in a story. ${inAll.map(x => x.id).join(' and ')} count for every story.`], ['Passed', `Every function and every call is in a story.`], ['Passed', 'Every story has at least two points to check.'], ['Warning', 'ST-08 is not validated yet. It is built last, so the others can start.']])}${small(`The decision about stage 4 is made in RAM.${app.ram.url ? ` <a href="${app.ram.url}#/stage/4">Open stage 4 in RAM</a>` : ''}`)}`)}`
    };
    const s = STORIES.find(x => x.id === sub);
    return s && {
      title: `${s.id}: ${s.name}`, intro: `${ready(s) ? badge('Validated', 'Ready') : badge('In review')} ${EPICS.find(e => e[0] === s.epic).join(': ')} · ${s.size}`,
      html: `${card('What is wanted', `<p>${s.want}</p>`)}<div class="two">${card('It is done when', checks(s.accept.map(a => ['Not started', a])))}
        ${card('Where it comes from', list([...items(s).map(x => `<span class="mono">${x.id}</span> ${x.text}`), ...functionsOf(s).map(f => `<a href="#/solution/${f}">${f} ${FUNCTIONS.find(x => x.id === f).name}</a>`)]))}</div>
        <a class="btn" href="#/planning">All stories</a>`
    };
  });

  /* ---- Stage 5 ---- */
  const STEPS = ['Failing test', 'Code', 'All tests pass', 'Review', 'Merged'];
  const far = s => s.merged ? 5 : s.id === 'ST-05' ? 1 : 0;
  const cell = (n, k) => n > k ? '<span class="mark ok" aria-hidden="true">✓</span><span class="sr">Done</span>' : n === k && n ? '<span class="mark warn" aria-hidden="true">◐</span><span class="sr">In progress</span>' : '<span class="mark" aria-hidden="true">○</span><span class="sr">Not started</span>';
  const now = STORIES.find(s => far(s) === 1);
  add('/build', sub => sub ? null : {
    intro: 'One story at a time. First a test that fails, then the code that makes it pass.',
    html: `
      ${tiles([['Stories done', `${STORIES.filter(s => far(s) === 5).length} of ${STORIES.length}`, 'Merged'], ['In build', now.id, now.name], ['Still to come', STORIES.filter(s => !far(s)).length, 'In the order of the plan']])}
      ${card(`${now.id}: ${now.name} ${badge('In progress')}`, `<p>${now.want}</p><h3 style="margin:16px 0 8px">Steps</h3>${checks([['Completed', '<b>1. Failing test.</b> 3 tests written, all 3 fail as expected. 11 Feb 2027'], ['In progress', '<b>2. Code.</b> SIA gives the prompt with the design of <a href="#/solution/FN-03">FN-03</a>, its <a href="#/contracts">calls</a> and the tests'], ['Not started', '<b>3. All tests pass.</b> Also those of the stories before'], ['Not started', '<b>4. Review.</b> By somebody who did not write it'], ['Not started', '<b>5. Merged.</b> The next story can start']])}
        <div class="row" style="margin-top:16px"><a class="btn primary" href="#/planning/${now.id}">Open the story</a><span class="small muted">The code is in the folder of the project, not in SIA. SIA keeps the story, the prompt and the result.</span></div>`)}
      ${card('All stories', `${table('Story by step', ['Story', ...STEPS, 'Merged on'], STORIES.map(s => [`<a class="mono" href="#/planning/${s.id}">${s.id}</a> ${s.name}`, ...STEPS.map((x, k) => cell(far(s), k)), line(s.merged || '<span class="muted">Not yet</span>')]))}${small(`Merged means: it is now part of the application. RAM shows the same table to everybody who follows the project.${app.ram.url ? ` <a href="${app.ram.url}#/build">Open it in RAM</a>` : ''}`)}`)}`
  });

  /* ---- Stage 6 ---- */
  const tests = k => sum(BRD, x => x[k]), all = tests('tests'), failed = tests('failed'), waiting = tests('waiting');
  const openOn10March = DEFECTS.filter(d => d.id !== 'DEF-001');
  const result = x => x.failed ? badge('Fail', `${x.failed} failed`) : x.waiting ? badge('Not started', 'Not run yet') : badge('Passed');
  add('/testing', sub => sub ? null : {
    intro: 'Every requirement has a test. A test that fails becomes a defect.',
    html: `
      ${tiles([['Tests', all, `For ${BRD.length} BRD items`], ['Passed', all - failed - waiting, `Of ${all - waiting} that were run`], ['Failed', failed, openOn10March.map(d => d.id).join(', ')], ['Not run yet', waiting, 'Planned for 12 Mar 2027'], ['Open defects', openOn10March.length, `${openOn10March.filter(d => d.severity === 'High').length} of them is high`]])}
      ${card('Defects', table('Defects', ['Id', 'What happens', 'Breaks', 'Story', 'How bad', 'Found', 'Status'], DEFECTS.map(d => [id(d.id), d.text, id(d.brd), id(d.story, `#/planning/${d.story}`), d.severity, line(d.found), d.id === 'DEF-001' ? badge('Completed', 'Closed') : badge('In progress', 'Open')])))}
      ${card('From requirement to test', table('From requirement to test', ['Wanted', 'BRD item', 'What it says', 'Story', 'Tests', 'Result'], BRD.map(x => [id(x.need, '#/expectations'), id(x.id), x.text, x.story ? id(x.story, `#/planning/${x.story}`) : 'Every story', ['num', x.tests], result(x)])))}
      ${card('How it is tested', `${table('Kinds of tests', ['Kind', 'What it proves', 'Who'], [['With each story', 'One rule or one call', 'Developer, before the code'], ['The whole way', 'A person sets up a project, from the title to the approval', 'Tom Berg, on behalf of QA'], ['Speed and keyboard', '<span class="mono">NFR-PROJECT-01</span> and <span class="mono">NFR-PROJECT-02</span>', 'Tom Berg, on behalf of QA'], ['Trial by users', 'It fits the daily work', 'Ravi Menon, product owner']])}${small('Nobody has the role QA at the moment. The account of Omar Haddad is blocked.')}`)}`
  });
})();
