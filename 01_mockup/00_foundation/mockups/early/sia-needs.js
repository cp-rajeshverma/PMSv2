/* Early ideas for SIA, stages 1 and 2: expectations, journeys and screens, BRD. All data is invented. See story.js */
(function () {
  'use strict';
  const { esc, badge, toast, dialog, saveBar, setDirty } = Shell;
  const { WISHES, NEEDS, TECHNICAL, table, card, id, line, checks, list, chunks, small, wrong, add, app, statusOf, setStatus } = Early;
  const need = x => NEEDS.find(n => n.id === x);
  const confirmed = () => NEEDS.filter(n => !n.open && !n.gone);
  /* Covered: a chunk with a text that is still right names it */
  const outdated = n => n.replaces && statusOf('B') === 'Needs regeneration';
  const covered = n => Boolean(n.by) && !outdated(n);

  /* ---- Stage 1: expectations ---- */
  let rev = 'r0.2', changed = false;
  const wishStatus = w => { const own = w[3].map(need).filter(Boolean); return !w[3].length ? badge('Draft') : own.some(n => n.open) ? badge('In review', 'To confirm') : badge('Validated', 'Confirmed'); };
  add('/expectations', sub => {
    if (sub) return null;
    const open = NEEDS.filter(n => n.open);
    const playback = n => {
      const w = WISHES.find(x => x[3].includes(n.id));
      const old = n.replaces ? `<p style="margin:12px 0 8px"><b>This changes something that is already confirmed.</b></p><div class="two"><div><h3>Today, ${n.replaces}</h3><p>${need(n.replaces).text}</p></div><div><h3>Proposed, ${n.id}</h3><p>${n.text}</p></div></div>` : '';
      return card(`${w[0]}: is this what you meant? ${badge('In review', 'To confirm')}`, `
        <p class="muted">${w[2]} said: "${esc(w[1])}"</p>
        ${old || `<p style="margin:12px 0 0"><b>${n.id}</b> ${n.text}</p>`}
        ${n.fresh ? `<div class="note info" style="margin:12px 0 0"><div><b>This is a new feature. It is not in the vision.</b> Only the product owner, Ravi Menon, can confirm it.</div></div>`
          : `<div class="field" style="margin-top:12px"><label for="as">SIA assumed: at most one second area</label><input id="as" value="Yes, at most one"><span class="hint">Recommended answer. Change it if it is wrong.</span></div><div class="row"><button class="primary" data-yes="${n.id}">Yes, confirm</button><button data-no="${n.id}">No, correct it</button></div>`}`, n.id);
    };
    return {
      intro: `What people want, in their own words, and what SIA understood. For ${Early.MODULE}.`,
      html: `
        ${card('1. What people want', `${table('Expectations', ['Id', 'In everyday words', 'Raised by', 'Became', 'Status'], WISHES.map(w => [id(w[0]), esc(w[1]), line(esc(w[2])), ['mono', w[3].join('<br>') || '<span class="muted">Not translated yet</span>'], wishStatus(w)]))}
          <div class="field" style="margin-top:16px"><label for="wish">Add another one</label><textarea id="wish" aria-describedby="wishh" style="min-height:70px"></textarea><span class="hint" id="wishh">For example: managers should be able to approve on their phone.</span></div>
          <div class="field"><label for="raised">Raised by</label><input id="raised" value="Rajesh V"></div><button id="addwish">Add</button>
          ${small('SIA knows the goals, users and features of the vision. <a href="#/vision/context">See what the vision passes on</a>')}`)}
        ${open.length ? `<h2 style="margin:24px 0 12px">2. Answers needed: ${open.length}</h2>${open.map(playback).join('')}` : '<div class="note"><div><b>Everything is confirmed.</b> The BRD can use all of it.</div></div>'}
        ${card('3. Requirement packs', `${table('Requirement packs', ['Pack', 'Confirmed', 'To confirm', 'Used by'], [
          ['Business requirements', ['num', confirmed().length], ['num', open.length], 'Journeys, BRD'], ['Technical requirements', ['num', TECHNICAL.length], ['num', 0], 'Solution design']])}
          <details style="margin-top:12px"><summary>Read all requirements</summary>${table('All requirements', ['Id', 'Requirement', 'Status'], [...NEEDS.map(n => [id(n.id), n.text, n.gone ? '<span class="tag">Replaced by NT-0019</span>' : n.open ? badge('In review', 'To confirm') : badge('Validated', 'Confirmed')]), ...TECHNICAL.map(([a, b]) => [id(a), b, badge('Validated', 'Confirmed')])])}</details>`)}
        ${saveBar({ rev, blocked: changed ? '' : 'Nothing has changed.' })}`,
      after: v => {
        v.querySelector('#addwish').onclick = () => {
          const t = v.querySelector('#wish').value.trim();
          if (!t) return wrong(v, 'wish', 'Write down what is wanted.');
          WISHES.push([`EXP-${String(WISHES.length + 1).padStart(3, '0')}`, t, v.querySelector('#raised').value.trim() || 'Not said', []]);
          changed = true; setDirty(true); render(); toast('Added. SIA translates it into requirements next.');
        };
        v.querySelectorAll('[data-yes]').forEach(b => { b.onclick = () => confirm(need(b.dataset.yes)); });
        v.querySelectorAll('[data-no]').forEach(b => { b.onclick = () => dialog({
          title: 'What did you mean?', confirm: 'Ask again', body: '<div class="field"><label for="fix">In your own words</label><textarea id="fix" name="fix" aria-describedby="fixh"></textarea><span class="hint" id="fixh">SIA translates it again and shows the result here.</span></div>',
          onConfirm: (f, d) => f.get('fix').trim() ? toast('Your correction was added to the prompt.') : wrong(d, 'fix', 'Write what you meant.') }); });
        v.querySelectorAll('[data-save]').forEach(b => { b.onclick = () => { rev = b.dataset.save; changed = false; setDirty(false); app.runs.touch(); app.activity.add(`saved the expectations in ${rev}`, { kind: '1 Discovery & UX', run: app.runs.active()?.id }); render(); toast(`Saved in ${rev}. Not published yet.`); }; });
      }
    };
  });
  const render = () => app.render();
  function confirm(n) {
    dialog({
      title: `Confirm ${n.id}?`, confirm: 'Yes, confirm', body: `<p>${n.id} replaces ${n.replaces}. BRD chunk B names ${n.replaces}, so it will need regeneration.</p>`,
      onConfirm: () => { n.open = false; need(n.replaces).gone = true; setStatus('B', 'Needs regeneration'); app.runs.touch(); app.activity.add(`confirmed ${n.id}, which replaces ${n.replaces}`, { kind: '1 Discovery & UX', run: app.runs.active()?.id }); render(); toast(`${n.id} confirmed. 1 chunk needs regeneration.`); }
    });
  }

  /* ---- Stage 1: journeys and screens ---- */
  const SCREENS = [
    ['SCR-01', 'List of projects', 'Project admin, platform admin', 'NT-0009, NT-0017', '#/setup'],
    ['SCR-02', 'Setup of one project', 'Project admin', 'NT-0010 to NT-0015', '#/setup/SIARAM'],
    ['SCR-03', 'Archive a project', 'Project admin', 'NT-0016', '#/setup/SIARAM']
  ];
  add('/journeys', sub => {
    if (sub) return null;
    const lost = confirmed().filter(n => !n.journey);
    return {
      intro: '<span class="mono">SIARAM-UXJ-001</span> r0.2 · reviewed by the product owner',
      html: `
        ${card('Journeys', `${table('Journeys', ['Id', 'Journey', 'Who', 'Steps', 'Screens', 'Covers', 'Status'], [
          [id('UJ-01'), 'Set up a project', 'Project admin', '1. Enter the title.<br>2. Choose the domain and the packs.<br>3. Send it for approval.', ['mono', 'SCR-01<br>SCR-02'], ['num', `${confirmed().filter(n => n.journey === 'UJ-01').length} requirements`], badge('Validated')],
          [id('UJ-02'), 'Archive a project', 'Project admin', '1. Select "Archive project".<br>2. Its run is deactivated.<br>3. Its records stay.', ['mono', 'SCR-01<br>SCR-03'], ['num', `${confirmed().filter(n => n.journey === 'UJ-02').length} requirements`], badge('Validated')]])}
          ${small('Each journey is one chunk. Ravi Menon, product owner, validated both on 24 Dec 2026.')}`)}
        ${card('Screens', `${table('Screens', ['Id', 'Screen', 'For', 'Covers', 'Mockup'], SCREENS.map(([a, b, c, d, href]) => [id(a), b, c, d, `<a href="${href}">Open<span class="sr"> the mockup of ${b}</span></a>`]))}
          ${small('SIA drafts a clickable mockup for each screen. People try it before anything is built.')}`)}
        <div class="two">${card('A first look: SCR-02', `<div inert aria-hidden="true"><div class="field"><span class="lbl">Title of the idea</span><input value="AI SDLC Pipe Platform" tabindex="-1"></div><div class="field"><span class="lbl">Code</span><input class="short" value="SIARAM" tabindex="-1"></div><div class="row"><span class="tag">Suggested: Information Technology</span><span class="btn">Use this</span></div></div>`)}
        ${card('Checks', checks([['Passed', 'Every journey and every screen names a confirmed requirement.'], ['Passed', 'Every screen that a journey names is described.'], ...lost.map(n => ['Warning', `${n.id} is in no journey: "${n.text}" It happens in the background.`])]))}</div>`
    };
  });

  /* ---- Stage 2: BRD ---- */
  const PARTS = [['A', '§1–§6', 'Goals, people and scope'], ['B', '§7', 'Set up a project'], ['C', '§7', 'Archive a project'], ['D', '§8–§17', 'Rules, quality, data and approval']];
  const href = c => `#/brd/${c}`;
  add('/brd', sub => {
    if (sub) return chunk(sub);
    const all = confirmed(), ok = all.filter(covered), open = NEEDS.filter(n => n.open);
    return {
      intro: '<span class="mono">SIARAM-BRD-PROJECT</span> r0.3 · what the business needs, one use case at a time',
      actions: '<a class="btn primary" href="#/brd/B">Go on with chunk B</a>',
      html: `
        ${card('1. What it is built from', checks([['Passed', `<a href="#/expectations">${all.length} confirmed business requirements</a>`], ...open.length ? [['Warning', `<a href="#/expectations">${open.length === 1 ? '1 requirement is' : `${open.length} requirements are`} still to confirm</a>. The BRD leaves ${open.length === 1 ? 'it' : 'them'} out until then.`]] : [], ['Passed', '<a href="#/journeys">2 journeys and 3 screens</a>, validated'], ['Passed', '<a href="#/runs/RUN-003/read/SIARAM-VISION-001">Vision</a>'], ['Passed', 'BRD template r0.4']]))}
        ${card('2. Chunks', chunks(PARTS.map(([c, s, t]) => [c, `${s} ${t}`, statusOf(c), href(c)])))}
        ${card(`3. Is every requirement covered? <span class="tag num">${ok.length} of ${all.length}</span>`, `
          ${ok.length < all.length ? `<div class="note warn"><div><b>${all.length - ok.length} confirmed requirements are not covered.</b> Chunk B cannot be validated before each of them is named.</div></div>` : ''}
          ${table('Coverage', ['Requirement', 'What it says', 'Named by', 'Chunk'], all.map(n => [id(n.id), n.text, covered(n) ? ['mono', n.by] : badge('Blocking', outdated(n) ? 'Out of date' : 'Not covered'), n.chunk || '<span class="muted">None</span>']))}${small('NT is a requirement that a person confirmed. FR is what the application has to do, BR a rule, and NFR how well it has to work.')}`)}
        <div class="two">${card('4. Compare with an approved BRD', `<p>For a customer who already has an approved BRD: SIA writes its own, and shows where the two differ. So you see how good the result of SIA is.</p><p class="muted" style="margin:8px 0">This project has none yet.</p>
          <details><summary>See an example</summary>${table('Example', ['Counted', 'Approved', 'From SIA'], [['Requirements', ['num', '24'], ['num', '22']], ['Rules', ['num', '9'], ['num', '9']], ['Screens named', ['num', '6'], ['num', '5']]])}</details>`)}
        ${card('5. Other BRDs', list([`<b>The whole application</b> <span class="tag mono">SIARAM-BRD-APP</span> ${badge('Not started')}<br><span class="small muted">What all functions share, for example languages and volumes</span>`, `<b>Signing in and roles</b> <span class="tag mono">SIARAM-BRD-ACCESS</span> ${badge('Not started')}<br><span class="small muted">A supporting function that others use</span>`]))}</div>`
    };
  });
  /* Chunk B has its own page in the frame. The others show what they are about */
  const TEXT = {
    A: ['2. Goals\nEvery application is described once, and work starts only after an approval.', '5. Scope\nSetting up, approving and archiving projects.'],
    C: ['7. Functional requirements: Archive a project\nFR-PROJECT-07 A project admin can archive a finished project. Source: NT-0016', 'FR-PROJECT-08 An archived project can be brought back. Source: NT-0017'],
    D: []
  };
  function chunk(c) {
    const p = PARTS.find(x => x[0] === c);
    if (!p || c === 'B') return null;
    const st = statusOf(c), note = c === 'C' ? '<div class="note bad"><div><b>This chunk was sent back.</b> Tom Berg, dev lead, on 25 Dec 2026: "Say what happens to open reviews." Its text stays until somebody saves another one.</div><a class="btn" href="#/review/SIARAM-BRD-PROJECT/C">See the review</a></div>'
      : c === 'D' ? '<div class="note"><div><b>This chunk comes last.</b> It sums up chunks A to C.</div></div>' : st === 'In review' ? '<div class="note info"><div><b>This chunk is waiting for a review.</b> It can be read here.</div><a class="btn" href="#/review/SIARAM-BRD-PROJECT/A">Review it</a></div>' : '';
    return {
      title: `Chunk ${c}: ${p[2]}`, crumb: `Chunk ${c}`, intro: `${badge(st)} <span class="mono">SIARAM-BRD-PROJECT</span> r0.3 · ${p[1]}`,
      html: `${note}${card('Text', TEXT[c].length ? TEXT[c].map(t => `<p style="white-space:pre-line;margin-bottom:12px">${esc(t)}</p>`).join('') : '<p class="muted">No text yet</p>')}
        <p class="muted">Every chunk is drafted in the same five steps. <a href="#/brd/B">Chunk B shows them</a></p>`
    };
  }
})();
