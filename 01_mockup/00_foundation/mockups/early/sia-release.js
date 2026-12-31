/* Early ideas for SIA, stages 7 and 8: release checklist, go-live checklist, change requests. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge, toast, dialog } = Shell;
  const { TESTS: all, LOW: low, CHECKLIST: LIST, REPORTED, CHANGE_STEPS: STEPS, CHANGES, STORIES, sum, table, card, tiles, id, line, checks, list, small, wrong, on, add, app } = Early;
  let decision = null;

  add('/release', sub => sub ? null : {
    intro: 'Release 1.0, Project setup · planned for 29 Mar 2027. People decide on facts, not on a feeling.',
    html: `
      ${card(`Go or no-go for the release ${badge(decision ? decision.go : 'Awaiting decision')}`, decision
        ? `<p>${decision.go} by Ravi Menon, product owner, on 24 Mar 2027, entered by Rajesh V. "${esc(decision.why)}"</p><div class="row" style="margin-top:12px">${decision.go === 'Go' ? '<a class="btn primary" href="#/go-live">Open the go-live checklist</a>' : ''}<button id="go">Change decision</button></div>`
        : '<p style="margin-bottom:12px">9 points are met, and 1 has a warning. The product owner decides.</p><button class="primary" id="go">Record go or no-go</button>')}
      ${card('Checklist', table('Release checklist', ['Result', 'Point', 'Checked', 'By', 'Proof'], LIST.map(([s, text, on, by, href]) => [badge(s), text, line(on), by, line(href ? `<a href="${href}">Open<span class="sr">: ${text}</span></a>` : '<span class="muted">Noted here</span>')])))}
      <div class="two">${card('What is in it', `${list(STORIES.map(s => `<a href="#/planning/${s.id}">${s.id}</a> ${s.name}`))}${small('Signing in and roles are a function with a BRD and stories of its own. This example follows Project setup only.')}`)}
      ${card('Known problem', `<p><b>${low.id}</b> ${low.text}</p><p class="muted" style="margin-top:8px">Low. It will be corrected in the first days after go-live.</p>`)}
      ${card('Who installs it', '<p>The installation runs outside SIA. SIA keeps the checklist, the decision and the result.</p>')}</div>`,
    after: v => {
      v.querySelector('#go').onclick = () => dialog({
        title: 'Go or no-go for release 1.0', confirm: 'Record decision',
        body: `<p style="margin-bottom:12px">Ravi Menon, product owner, decides. You enter it for Ravi, and SIA records both names.</p><fieldset class="plain" style="margin-bottom:12px"><legend>Decision</legend><div class="row"><label><input type="radio" name="go" value="Go" checked> Go</label><label><input type="radio" name="go" value="No-go"> No-go</label></div></fieldset>
          <div class="field"><label for="why">Reason or conditions</label><textarea id="why" name="why" aria-describedby="whyh"></textarea><span class="hint" id="whyh">For example: ${low.id} is corrected in the first week.</span></div>`,
        onConfirm: (f, d) => {
          const why = f.get('why').trim();
          if (!why) return wrong(d, 'why', 'Write the reason.');
          decision = { go: f.get('go'), why }; app.runs.touch(); app.activity.add(`entered ${decision.go} for release 1.0: "${why}"`, { ...on(7), kind: '7 Release & Deployment', run: app.runs.active()?.id });
          app.render(); toast(`${decision.go} recorded. RAM shows it after the next publish.`);
        }
      });
    }
  });

  /* ---- Stage 8: the day of go-live, and the two weeks after it ---- */
  add('/go-live', sub => sub ? null : {
    title: 'Go-live checklist', intro: 'Release 1.0 went live on 29 Mar 2027. For 14 days the team watches it closely, until 11 Apr 2027.',
    html: `
      ${tiles([['Close watch', 'Day 11 of 14', 'Until 11 Apr 2027'], ['People who signed in', '38 of 50', 'Since 29 Mar 2027'], ['Reported', REPORTED.length, `${sum(REPORTED, r => r[4])} solved, ${REPORTED.length - sum(REPORTED, r => r[4])} open`], ['Stopped working', 'Never', 'Since go-live']])}
      ${card('29 Mar 2027, step by step', checks([['Completed', '<b>07:00</b> Backup made and checked. Tom Berg'], ['Completed', '<b>07:30</b> Release 1.0 installed. Tom Berg'], ['Completed', '<b>08:00</b> Health check, and one project set up as a trial. Tom Berg'], ['Completed', '<b>08:30</b> Go for everybody. Ravi Menon, product owner'], ['Completed', '<b>09:00</b> Users informed. Rajesh V']]))}
      ${card('What was reported', table('What was reported', ['Date', 'What', 'By', 'Result'], REPORTED.map(r => [line(r[0]), r[1], line(r[2]), r[3]])))}
      ${card('When the close watch ends', `${checks([['Passed', 'No high problem in the last 5 days'], ['Passed', 'Every open point is a change request'], ['Passed', 'The daily backup was checked every day'], ['In progress', '14 days have passed: 3 days are left']])}<div class="row" style="margin-top:16px"><button disabled aria-describedby="end">End the close watch</button><span class="small muted" id="end">Possible from 12 Apr 2027. After that, everything new is a <a href="#/changes">change request</a>.</span></div>`)}`
  });

  /* ---- Stage 8: change requests, always the same 10 steps ---- */
  const status = c => c.at > 10 ? badge('Completed') : badge('In progress', `Step ${c.at} of 10`);
  add('/changes', sub => {
    if (!sub) return {
      intro: 'After go-live, every wish and every correction takes the same way. So nothing changes without a decision.',
      actions: '<button class="primary" id="newcr">New change request</button>',
      html: `
        ${card('Change requests', table('Change requests', ['Id', 'What', 'Asked for by', 'Since', 'Size', 'Status'], CHANGES.map(c => [id(c.id, `#/changes/${c.id}`), esc(c.name), esc(c.by), line(c.on), c.size, status(c)])))}
        ${card('The 10 steps', `<ol class="chunks" style="padding:0;list-style:none">${STEPS.map(([n, text], i) => `<li class="chunk"><b>${i + 1}. ${n}</b><span class="small muted">${text}</span></li>`).join('')}</ol>${small(`A small change can pass a step with one sentence, but no step is left out.${app.ram.url ? ` RAM shows the list to everybody who follows the project. <a href="${app.ram.url}#/changes">Open it in RAM</a>` : ''}`)}`)}`,
      after: v => {
        v.querySelector('#newcr').onclick = () => dialog({
          title: 'New change request', confirm: 'Add change request', body: '<div class="field"><label for="cr">What should be different?</label><input id="cr" name="cr" maxlength="80" aria-describedby="crh"><span class="hint" id="crh">One line, up to 80 characters.</span></div>',
          onConfirm: (f, d) => {
            const name = f.get('cr').trim();
            if (!name) return wrong(d, 'cr', 'Say what should be different.');
            const c = { id: `CR-${String(CHANGES.length + 1).padStart(3, '0')}`, name, by: 'Rajesh V, project admin', on: '8 Apr 2027', size: 'Not known yet', at: 1, effect: ['Not looked at yet'], said: 'Not decided yet.' };
            CHANGES.push(c); app.runs.touch(); app.activity.add(`added ${c.id}: "${name}"`, { ...on(8), kind: '8 Go-Live & Hypercare', run: app.runs.active()?.id }); app.render(); toast(`${c.id} added.`);
          }
        });
      }
    };
    const c = CHANGES.find(x => x.id === sub);
    return c && {
      title: `${c.id}: ${c.name}`, intro: `${status(c)} ${esc(c.by)} · ${c.on}`,
      html: `<div class="two">${card('What it changes', list(c.effect))}${card('Decision', `<p>${c.said}</p>`)}</div>
        ${card('The 10 steps', checks(STEPS.map(([n, text, href], i) => [i + 1 < c.at ? 'Completed' : i + 1 === c.at ? 'In progress' : 'Not started', `<b>${i + 1}. ${n}.</b> ${text}${href ? ` <a href="${href}">Open<span class="sr"> the page for step ${i + 1}</span></a>` : ''}`])))}
        <a class="btn" href="#/changes">All change requests</a>`
    };
  });
})();
