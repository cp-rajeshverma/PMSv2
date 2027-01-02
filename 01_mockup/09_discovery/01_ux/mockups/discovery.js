/* SIA mockup, capability 09_discovery: expectations, translation, requirement packs, journeys, mockups of screens. All data is invented.
   Shown inside the SIA frame: 00_foundation/mockups/sia/index.html#/expectations
   Wishes and requirements come from early/story.js, so every page of SIA and RAM says the same. */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog, saveBar, setDirty } = Shell;
  const DOC = 'SIARAM-UXJ-001', MOCK = 'SIARAM-MOCKUP-001', REV = 'r0.2', PO = 'Ravi Menon';

  /* ---- Journeys and screens. covers: requirements; step: [person, application, screen, requirement] ---- */
  const JOURNEYS = [
    { id: 'UJ-01', name: 'Set up a project', who: 'PER-01 Project admin', goal: 'Agree on an idea, so that work can start', begins: 'Somebody has an idea', ends: 'The project is approved', screens: ['SCR-01', 'SCR-02'],
      steps: [['Selects "New project"', 'Opens an empty form', 'SCR-01', 'NT-0009'], ['Enters title and customer', 'Suggests a code', 'SCR-02', 'NT-0012, NT-0010'], ['Reads the suggested business area and packs, and keeps what fits', 'Shows the reason of each suggestion', 'SCR-02', 'NT-0011, NT-0013'], ['Keeps the folders', 'Checks that both can be used', 'SCR-02', 'NT-0014'], ['Sends the project for approval', 'Shows who can approve it', 'SCR-02', 'NT-0015']],
      wrong: [['Title or code is used already', 'The name of the other project. Nothing is saved'], ['Nobody can approve', 'Whom to ask']] },
    { id: 'UJ-02', name: 'Archive a project', who: 'PER-01 Project admin', goal: 'Keep the list short without losing a record', begins: 'A project is finished', ends: 'It is out of the list, or back in it', screens: ['SCR-01', 'SCR-03'],
      steps: [['Opens the finished project and selects "Archive project"', 'Says what stays and what stops', 'SCR-03', 'NT-0016'], ['Confirms', 'Deactivates the run and takes the project out of the list', 'SCR-01', 'NT-0016'], ['Later selects "Restore" in the list of archived projects', 'Brings it back. Its run stays inactive', 'SCR-01', 'NT-0017']],
      wrong: [['The project is in review', 'It has to be taken back first']] }
  ];
  const SCREENS = [
    { id: 'SCR-01', name: 'List of projects', home: 'UJ-01', purpose: 'Find a project, or begin a new one', fields: [['Show archived ones', 'Tick box', 'No']], actions: [['New project', 'SCR-02'], ['Open a project', 'SCR-02'], ['Restore', 'SCR-01']], states: 'No projects yet, loading, load error',
      body: '<h1>Projects</h1><p><button class="main">New project</button></p><table><tr><th>Project</th><th>Customer</th><th>Status</th></tr><tr><td>Online booking</td><td>Example Clinics</td><td>Approved</td></tr><tr><td>Leave and payslips</td><td>Example Services</td><td>Draft</td></tr></table><p><label class="tick"><input type="checkbox"> Show archived ones</label></p>' },
    { id: 'SCR-02', name: 'Setup of one project', home: 'UJ-01', purpose: 'Describe an idea and agree on it', fields: [['Title', 'Text', 'Yes'], ['Code', 'Text', 'Yes'], ['Customer', 'Text', 'Yes'], ['Business area', 'List', 'No'], ['Compliance packs', 'Tick boxes', 'No']], actions: [['Save', 'SCR-02'], ['Send for approval', 'SCR-01']], states: 'New, draft, in review, approved',
      body: '<h1>Online booking</h1><label>Title <input value="Online booking"></label><label>Code <input value="BOOK" size="8"></label><label>Customer <input value="Example Clinics"></label><label>Business area <select><option>Healthcare</option><option>Retail</option></select></label><p class="hint">Suggested, because the title says "booking" and the text says "clinic".</p><fieldset><legend>Compliance packs</legend><label class="tick"><input type="checkbox" checked> Personal data</label><label class="tick"><input type="checkbox"> Information security</label></fieldset><p><button class="main">Send for approval</button> <button>Save</button></p>' },
    { id: 'SCR-03', name: 'Archive a project', home: 'UJ-02', purpose: 'Be sure before a project leaves the list', fields: [], actions: [['Archive project', 'SCR-01'], ['Cancel', 'SCR-02']], states: 'In review: not possible', body: '' }
  ];
  const NO_JOURNEY = [['NT-0018', 'Happens in the background. The application writes it with every change']];
  const screen = id => SCREENS.find(s => s.id === id), journey = id => JOURNEYS.find(j => j.id === id);
  /* A mockup gets the style of SIA and nothing else. In SIA the server sends it with a policy of its own, see the solution */
  const styleOf = () => { const t = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return `body{margin:16px;font:14px/1.5 ${t('--font')};background:${t('--panel')};color:${t('--ink')}}h1{font-size:20px;margin:0 0 12px}label{display:block;margin:0 0 10px;font-weight:600}input,select{display:block;font:inherit;padding:6px 8px;border:1px solid ${t('--line-strong')};border-radius:6px;background:${t('--panel')};color:${t('--ink')};max-width:100%;box-sizing:border-box}.tick{font-weight:400}.tick input{display:inline}button{font:inherit;padding:6px 12px;border:1px solid ${t('--line-strong')};border-radius:8px;background:${t('--panel')};color:${t('--ink')}}button.main{background:${t('--accent')};color:${t('--accent-ink')}}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid ${t('--line')}}fieldset{border:1px solid ${t('--line')};border-radius:8px;margin:0 0 12px}.hint{color:${t('--muted')};margin:-4px 0 12px}`; };

  window.DiscoveryScreens = function ({ review, usage, calls, common, retry, runs, activity, render, sample, current }) {
    const { table, card, checks, id, line, small, wrong } = Early;
    const need = x => Early.NEEDS.find(n => n.id === x);
    const inForce = () => Early.NEEDS.filter(n => !n.open && !n.gone && !n.declined);
    const by = { 'NT-0011': ['Rajesh V', '8 Dec 2026'] };
    let saved = REV, adding = false, step = {}, text = {}, wide = true, at = 0, packsAll = false, dropped = {}, drawn = false;
    const status = { PLAN: 'Validated', 'UJ-01': 'Validated', 'UJ-02': 'Validated', 'SCR-01': 'Validated', 'SCR-02': 'Validated', 'SCR-03': 'Not started' }, reason = {};
    const isEmpty = st => st === 'Empty' || current() !== sample;
    const isOwner = st => st === 'As product owner';
    const run = () => runs.active()?.id || 'RUN-003';
    const log = t => { runs.touch(); activity.add(t, { kind: '1 Discovery & UX', run: run() }); };
    const on = (v, sel, fn) => v.querySelectorAll(sel).forEach(b => { b.onclick = e => fn(b, e); });
    const why = st => st === 'No active run' || !runs.active() ? 'No run is active, so nothing can be saved. A project admin can activate one.' : st === 'Cannot save here' ? 'Your role can read this. Ask a project admin if you need to write here.' : '';
    const note = (kind, title, rest = '', action = '') => `<div class="note ${kind}" ${kind === 'bad' ? 'role="alert"' : ''}><div><b>${title}</b> ${rest}</div>${action}</div>`;
    const notes = st => `${st === 'No active run' || !runs.active() ? note('warn', 'No run is active.', 'You can read everything here. What you type stays in this browser and can be saved once the run is active again.', '<a class="btn" href="#/runs">Go to runs</a>') : ''}${st === 'Cannot save here' ? note('info', 'You can read this page.', 'Ask a project admin for a role that writes here.') : ''}${st === 'Changed by someone else' ? note('bad', 'Meera Shah changed EXP-008 in the meantime, so nothing was saved.', 'Your text is still here.', '<button data-calm>Use the saved version</button><button data-calm>Keep my text</button>') : ''}${st === 'Unsaved text is back' ? note('info', 'Text that you had not saved is back.', 'It is from 26 Dec 2026, 09:12.', '<button data-calm>Discard</button>') : ''}${st === 'Save failed' ? note('bad', 'Nothing was saved.', 'The SIA server did not answer. Your text is still here.') : ''}`;
    const frame = (page, st) => { page.html = common(st === 'Empty' ? '' : st, page.title); return Boolean(page.html); };
    const calm = v => { retry(v); on(v, '[data-calm]', () => { document.getElementById('mock').value = 'Populated'; render(); }); };
    const crumbs = (...more) => ['1 Discovery & UX', ...more];
    const feature = n => n.fresh ? 'New feature' : n.id === 'NT-0018' ? 'Whole application' : ['NT-0016', 'NT-0017'].includes(n.id) ? 'FEAT-03 Finish a project' : 'FEAT-01 Set up a project';

    /* ---- Expectations, with "Is this what you meant?" ---- */
    const wishStatus = w => { const own = w[3].map(need).filter(Boolean); return !w[3].length ? badge('Draft') : own.some(n => n.open) ? badge('In review', 'To confirm') : badge('Validated', own.length && own.every(n => n.declined) ? 'Declined' : 'Confirmed'); };
    const marked = (today, next) => next.split(' ').map(x => today.split(' ').includes(x) ? esc(x) : `<u><b>${esc(x)}</b></u>`).join(' ');
    function playback(n, st) {
      const w = Early.WISHES.find(x => x[3].includes(n.id)), off = why(st), old = n.replaces && need(n.replaces);
      const said = { 'NT-0019': 'A project can belong to two business areas. SIA suggests both, and you decide.', 'NT-0020': 'You want to hand a project to somebody on a single printed page.' }[n.id] || 'You want exactly this, and nothing that exists covers it yet.';
      return card(`${w[0]}: is this what you meant? ${badge('In review', 'To confirm')}`, `
        <p class="muted">${esc(w[2])} said: "${esc(w[1])}"</p>
        <p style="margin:12px 0"><b>SIA understood:</b> ${said}</p>
        ${old ? `<h3>This changes something that is already confirmed</h3><div class="two" style="margin-top:8px"><div><p><b>Today, ${old.id}</b><br>${esc(old.text)}</p><p class="small muted">Confirmed by ${by[old.id][0]} on ${by[old.id][1]}</p></div><div><p><b>Proposed, ${n.id}</b><br>${marked(old.text, n.text)}</p><p class="small muted">What is new is bold and underlined.</p></div></div>
          <p class="small" style="margin-top:12px">Journey UJ-01 names ${old.id}. The plan and UJ-01 will need regeneration.</p>` : `<p><span class="mono">${n.id}</span> <span class="tag">Business</span> ${n.fresh ? '<span class="tag">New feature</span>' : ''}<br>${esc(n.text)}</p>`}
        ${n.fresh ? `<div class="note info" style="margin:12px 0 0"><div><b>This is a new feature. It is not in the vision.</b> ${isOwner(st) ? 'You are the product owner, so you decide.' : `Only the product owner, ${PO}, can confirm it.`}</div></div>` : ''}
        ${off ? '' : `<div class="row" style="margin-top:12px">${n.fresh ? isOwner(st) ? `<button class="primary" data-yes="${n.id}">Confirm the new feature</button><button data-decline="${n.id}">Decline</button>` : '' : `<button class="primary" data-yes="${n.id}">Yes, confirm</button>`}<button data-word="${n.id}">Change the wording</button><button data-again="${w[0]}">No, explain it again</button></div>`}`, n.id);
    }
    function expectations({ state: st }) {
      const page = { crumbs: crumbs('Expectations'), title: 'Expectations', intro: `What people want, in their own words, and what SIA understood. ${run()}.`, after: v => expectationEvents(v, st) };
      if (frame(page, st)) return page;
      const off = why(st);
      if (isEmpty(st) && !adding) {
        page.html = notes(st) + state({ title: 'No expectations yet', text: 'Write down what people want, one wish in each entry. For example: managers should be able to approve on their phone.', action: off ? '' : '<div class="row" style="justify-content:center"><button class="primary" id="first">Add an expectation</button><button id="take">Take over the expectations of RUN-002</button></div>' });
        return page;
      }
      const list = isEmpty(st) ? [] : Early.WISHES, open = isEmpty(st) ? [] : Early.NEEDS.filter(n => n.open), drafts = list.filter(w => !w[3].length);
      page.actions = '<a class="btn" href="#/expectations/packs">Requirement packs</a>';
      page.html = `${notes(st)}${drafts.length ? note('info', `${drafts.length} ${drafts.length === 1 ? 'expectation is' : 'expectations are'} not translated yet.`, '', off ? '' : '<a class="btn" href="#/expectations/translate">Translate</a>') : ''}
        ${open.length ? `<h2 style="margin:0 0 12px" id="waiting" tabindex="-1">Answers needed: ${open.length}</h2>${open.map(n => playback(n, st)).join('')}` : ''}
        ${card('What people want', `${list.length ? table('Expectations', ['Id', 'In everyday words', 'Raised by', 'Became', 'Status', '<span class="sr">Actions</span>'], list.map(w => [id(w[0]), `${esc(w[1])}${dropped[w[0]] ? `<br><span class="small muted">Explained again: "${esc(dropped[w[0]])}"</span>` : ''}`, line(esc(w[2])), ['mono', w[3].map(x => `<a href="#/expectations/packs">${x}</a>`).join('<br>') || '<span class="muted">Nothing yet</span>'], ['oneline', wishStatus(w)], ['act', !w[3].length && !off ? `<button class="quiet" data-remove="${w[0]}">Remove<span class="sr"> ${w[0]}</span></button>` : '']])) : '<p class="muted">None yet.</p>'}
          ${off ? '' : `<div class="field" style="margin-top:16px"><label for="wish">Add another one</label><textarea id="wish" aria-describedby="wishh" style="min-height:70px"></textarea><span class="hint" id="wishh">One wish in each entry. For example: managers should be able to approve on their phone.</span></div>
          <div class="field"><label for="raised">Raised by</label><input id="raised" value="Rajesh V"></div><button id="addwish">Add</button>`}
          ${small('SIA knows the goals, users and features of the vision. <a href="#/vision/context">See what the vision passes on</a>')}`, 'list')}
        ${saveBar({ rev: saved, blocked: off || (Shell.isDirty() ? '' : 'Nothing has changed.') })}`;
      return page;
    }
    const mark = (code, text) => { if (!['Not started', 'Needs regeneration'].includes(status[code])) { status[code] = 'Needs regeneration'; reason[code] = text; } };
    function expectationEvents(v, st) {
      calm(v);
      on(v, '#first', () => { adding = true; render(); document.getElementById('wish')?.focus(); });
      on(v, '#take', () => dialog({ title: 'Take over the expectations of RUN-002?', confirm: 'Take over', body: '<p>9 expectations and 15 requirements are copied, with who confirmed them. Nobody has to confirm them again. Journeys and mockups are not copied, and RUN-002 stays as it is.</p>', onConfirm: () => { log('took over the expectations of RUN-002'); document.getElementById('mock').value = 'Populated'; render(); toast('Expectations of RUN-002 taken over.'); } }));
      on(v, '#addwish', () => {
        const t = v.querySelector('#wish').value.trim();
        if (!t) return wrong(v, 'wish', 'Write down what is wanted.');
        Early.WISHES.push([`EXP-${String(Early.WISHES.length + 1).padStart(3, '0')}`, t, v.querySelector('#raised').value.trim() || 'Not said', []]);
        if (st === 'Empty') document.getElementById('mock').value = 'Populated';
        setDirty(true); render(); toast('Added. Save it, then translate it.');
      });
      on(v, '[data-remove]', b => { Early.WISHES.splice(Early.WISHES.findIndex(w => w[0] === b.dataset.remove), 1); setDirty(true); render(); });
      on(v, '[data-save]', b => { if (st === 'Save failed') return v.querySelector('[role=alert]').scrollIntoView({ block: 'center' }); saved = b.dataset.save; setDirty(false); log(`saved the expectations in ${saved}`); render(); toast(`Saved in ${saved}. Not published yet.`); });
      const next = () => { render(); const to = document.querySelector('#view [id^=NT-] h2') || document.querySelector('#list h2'); to.tabIndex = -1; setTimeout(() => to.focus()); /* after the dialog, which gives the focus back when it closes */ };
      on(v, '[data-yes]', b => {
        const n = need(b.dataset.yes), w = Early.WISHES.find(x => x[3].includes(n.id));
        dialog({ title: `Confirm ${n.id}?`, confirm: 'Yes, confirm', body: `<p style="margin-bottom:12px">${esc(n.text)}</p>${n.replaces ? `<p style="margin-bottom:12px">It replaces ${n.replaces}. The plan, UJ-01 and BRD chunk B will need regeneration.</p>` : ''}${n.fresh ? '<p>You confirm this as product owner. The vision does not know the feature yet.</p>' : `<div class="field"><label for="for">On whose behalf?</label><input id="for" name="for" value="${esc(w[2])}"><span class="hint">Your own name is kept too.</span></div>`}`,
          onConfirm: () => {
            n.open = false; if (n.replaces) { need(n.replaces).gone = true; Early.setStatus('B', 'Needs regeneration'); mark('PLAN', `${n.id} replaced ${n.replaces} after this was drafted.`); mark('UJ-01', `${n.id} replaced ${n.replaces} after this was drafted.`); } else mark('PLAN', `${n.id} was confirmed after this was drafted.`);
            log(n.replaces ? `confirmed ${n.id}, which replaces ${n.replaces}` : `confirmed the new feature ${n.id}`); next(); toast(`${n.id} confirmed.`);
          } });
      });
      on(v, '[data-decline]', b => dialog({ title: `Decline ${b.dataset.decline}?`, confirm: 'Decline', body: '<div class="field"><label for="no">Why not?</label><textarea id="no" name="no" aria-describedby="noh"></textarea><span class="hint" id="noh">The person who asked reads it.</span></div>',
        onConfirm: (f, d) => { if (!f.get('no').trim()) return wrong(d, 'no', 'Say why it is declined.'); const n = need(b.dataset.decline); Object.assign(n, { open: false, declined: f.get('no').trim() }); log(`declined the new feature ${n.id}`); next(); toast(`${n.id} declined.`); } }));
      on(v, '[data-word]', b => { const n = need(b.dataset.word); dialog({ title: `Wording of ${n.id}`, confirm: 'Save the wording', body: `<div class="field"><label for="w">Requirement</label><textarea id="w" name="w" aria-describedby="wh">${esc(n.text)}</textarea><span class="hint" id="wh">It still has to be confirmed.</span></div>`, onConfirm: (f, d) => { if (!f.get('w').trim()) return wrong(d, 'w', 'Write what is required.'); n.text = f.get('w').trim(); log(`changed the wording of ${n.id}`); render(); toast(`${n.id} changed. It still has to be confirmed.`); } }); });
      on(v, '[data-again]', b => dialog({ title: 'What did you mean?', confirm: 'Translate again', body: '<div class="field"><label for="fix">In your own words</label><textarea id="fix" name="fix" aria-describedby="fixh"></textarea><span class="hint" id="fixh">The proposed requirement is dropped. The next prompt has your explanation.</span></div>',
        onConfirm: (f, d) => { const t = f.get('fix').trim(); if (!t) return wrong(d, 'fix', 'Write what you meant.'); const w = Early.WISHES.find(x => x[0] === b.dataset.again); w[3].map(need).filter(n => n.open).forEach(n => { n.open = false; n.declined = 'Explained again'; }); w[3] = []; dropped[w[0]] = t; log(`explained ${w[0]} again`); render(); toast(`${w[0]} is a draft again.`); } }));
    }

    /* ---- Prompt and answer, the same on every page ---- */
    const promptCard = (size, tags) => `<section class="card"><h2>1. Prompt</h2><div class="row" style="margin-bottom:12px"><span class="tag num">${size} characters</span>${tags}</div><div class="row"><button class="${calls.asks() ? '' : 'primary'}" id="copy">Copy prompt</button><span class="small muted">Run it in the assistant of your choice. What you copy leaves SIA, so use only an assistant that your company allows.</span></div><details style="margin-top:12px"><summary>Read the prompt</summary><textarea readonly aria-label="Prompt" style="margin-top:8px">(The filled-in prompt appears here.)</textarea></details></section>`;
    const answerCard = (shown, prompt, st) => `<section class="card"><h2>2. Answer</h2>${calls.answerCard({ prompt, st, manual: `<div class="field"><label for="ans">Whole answer</label><textarea id="ans" aria-describedby="ansh">${shown ? '=== SIA TEXT ===\n…\n=== SIA END ===' : ''}</textarea><span id="ansh" class="hint">Use the copy button of the code block, and paste everything from the first line to the last.</span></div>${usage.choice()}<button id="read">Read the answer</button>` })}</section>`;
    const promptEvents = (v, prompt, done) => { calls.answerEvents(v, { prompt, done }); usage.choiceEvents(v); on(v, '#copy', () => toast('Prompt copied.')); on(v, '#read', () => v.querySelector('#ans').value.trim() ? done() : wrong(v, 'ans', 'Paste the answer first.')); };
    const packTag = '<span class="tag">Compliance packs: no rule for journeys</span>';

    /* ---- Translate ---- */
    function translate({ state: st }) {
      const page = { crumbs: crumbs(['Expectations', '#/expectations'], 'Translate'), title: 'Translate expectations', intro: 'SIA turns everyday words into requirements. Nothing counts before a person confirms it.', after: v => translateEvents(v) };
      if (frame(page, st)) return page;
      const drafts = Early.WISHES.filter(w => !w[3].length).slice(0, 10), off = why(st), back = '<a class="btn" href="#/expectations">Back to the expectations</a>';
      if (st === 'No features in the vision') { page.html = state({ title: 'The vision has no features yet', text: 'SIA needs the users and features of the vision, to say what is new. They are in chunk C.', action: '<a class="btn primary" href="#/vision/C">Open chunk C</a>' }); return page; }
      if (off) { page.html = notes(st) + state({ title: 'Nothing can be translated now', text: off, action: back }); return page; }
      if (!drafts.length) { page.html = state({ title: 'Every expectation is translated', text: 'Add another one, or answer what is still to confirm.', action: back }); return page; }
      const block = st === 'Blocking problem', read = block || step.translate;
      page.html = `${card('What goes into this prompt', Early.list(drafts.map(w => `<span class="mono">${w[0]}</span> ${esc(w[1])}`)))}
        ${promptCard('11,200', calls.suggested('missing', st))}${answerCard(read, 'translate', st)}
        ${read ? `${card('3. Check', checks([...(block ? [['Blocking', `${drafts[0][0]} names the feature FEAT-09, which the vision does not have. Ask again, or add the feature to the vision.`]] : []), ['Warning', 'A new feature is among them. Only the product owner can confirm it.'], ['Passed', `${drafts.length === 1 ? 'The expectation has' : `All ${drafts.length} expectations have`} a requirement.`], ['Passed', 'No requirement says the same as a confirmed one.']]))}
          ${card('4. Questions that came back', '<div class="field"><label for="tq">Who may do this?</label><input id="tq" value="Project admins"><span class="hint">Recommended answer. The requirement assumes it. Change it if it is wrong.</span></div><button id="again">Add my answers and ask again</button>')}
          <button class="primary" id="show" ${block ? 'disabled aria-describedby="blk"' : ''}>Show them for confirmation</button> ${block ? '<span class="small" id="blk">Correct 1 blocking problem first.</span>' : ''}` : ''}<p style="margin-top:16px">${back}</p>`;
      return page;
    }
    function translateEvents(v) {
      calm(v);
      promptEvents(v, 'translate', () => { step.translate = true; render(); toast('Answer read. 1 warning, nothing blocking.'); });
      on(v, '#again', () => { step.translate = false; log('answered a question about the expectations'); render(); toast('Your answer was added. The prompt is new.'); });
      on(v, '#show', () => { const list = Early.WISHES.filter(w => !w[3].length).slice(0, 10); let n = Math.max(...Early.NEEDS.map(x => +x.id.slice(3))); for (const w of list) { const code = `NT-${String(++n).padStart(4, '0')}`; Early.NEEDS.push({ id: code, text: w[1], by: '', chunk: '', journey: '', open: true }); w[3] = [code]; } step.translate = false; log(`translated ${list.length} expectations`); location.hash = '#/expectations'; toast('Please confirm what SIA understood.'); });
    }

    /* ---- Requirement packs ---- */
    function packs({ state: st }) {
      const page = { crumbs: crumbs(['Expectations', '#/expectations'], 'Requirement packs'), title: 'Requirement packs', intro: 'What was confirmed. The next stages read it here, never a copy.', after: v => { calm(v); on(v, '#all', () => { packsAll = !packsAll; render(); document.getElementById('all').focus(); }); } };
      if (frame(page, st)) return page;
      if (isEmpty(st)) { page.html = state({ title: 'Nothing is confirmed yet', text: 'Requirements appear here once a person has confirmed what SIA understood.', action: '<a class="btn primary" href="#/expectations">Open expectations</a>' }); return page; }
      const open = Early.NEEDS.filter(n => n.open).length, gone = Early.NEEDS.filter(n => n.gone || n.declined), from = x => Early.WISHES.find(w => w[3].includes(x))?.[0] || '';
      const rows = [...inForce(), ...packsAll ? gone : []].map(n => [id(n.id), `${esc(n.text)}${n.gone ? '<br><span class="tag">Replaced by NT-0019</span>' : n.declined ? `<br><span class="tag">Declined</span> <span class="small">${esc(n.declined)}</span>` : ''}`, esc(feature(n)), line(n.declined ? '' : n.fresh ? `${PO}, product owner` : 'Rajesh V, business analyst'), id(from(n.id))]);
      page.html = `${card(`Business requirements <span class="tag num">${inForce().length} confirmed</span> ${open ? `<span class="tag num">${open} to confirm</span>` : ''}`, `<p class="small muted" style="margin-bottom:12px">For journeys and the BRD.</p>${table('Business requirements', ['Id', 'Requirement', 'Feature', 'Confirmed by', 'From'], rows)}${gone.length ? `<button id="all" style="margin-top:12px" aria-pressed="${packsAll}">${packsAll ? 'Hide' : 'Show'} replaced and declined ones</button>` : ''}`)}
        ${card(`Technical requirements <span class="tag num">${Early.TECHNICAL.length} confirmed</span>`, `<p class="small muted" style="margin-bottom:12px">For the solution design.</p>${table('Technical requirements', ['Id', 'Requirement', 'Confirmed by', 'From'], Early.TECHNICAL.map(([a, b]) => [id(a), b, line('Rajesh V, business analyst'), id(from(a))]))}`)}
        ${card('Features of the vision without a requirement', `<p>FEAT-02 Show quality to the sponsor</p><a class="btn" style="margin-top:8px" href="#/expectations">Write an expectation</a>${small('Only a hint. A feature can also be covered later.')}`)}`;
      return page;
    }

    /* ---- Journeys and screens: overview ---- */
    const PLAN_TEXT = () => `## 1. Journeys\n\n| Id | Journey | Who | Requirements | Screens |\n| --- | --- | --- | --- | --- |\n${JOURNEYS.map(j => `| ${j.id} | ${j.name} | ${j.who} | ${[...new Set(j.steps.flatMap(s => s[3].split(', ')))].join(', ')} | ${j.screens.join(', ')} |`).join('\n')}\n\n## 2. Screens\n\n| Id | Screen | What it is for |\n| --- | --- | --- |\n${SCREENS.map(s => `| ${s.id} | ${s.name} | ${s.purpose} |`).join('\n')}\n\n## 3. Requirements without a journey\n\n| Requirement | Why |\n| --- | --- |\n${NO_JOURNEY.map(r => `| ${r.join(' | ')} |`).join('\n')}`;
    const summary = s => `### ${s.id} ${s.name}\n\n${s.purpose}\n\n| Field | Control | Needed | Comes from |\n| --- | --- | --- | --- |\n${s.fields.map(f => `| ${f.join(' | ')} | The person |`).join('\n')}\n\n| Action | Who | Leads to |\n| --- | --- | --- |\n${s.actions.map(a => `| ${a.join(' | PER-01 | ')} |`).join('\n')}\n\nStates: ${s.states}`;
    const JOURNEY_TEXT = j => `## 1. The journey\n\n| Item | Value |\n| --- | --- |\n| Who | ${j.who} |\n| Wants to | ${j.goal} |\n| Begins when | ${j.begins} |\n| Ends when | ${j.ends} |\n\n## 2. Steps\n\n| No. | The person | The application | Screen | Requirement |\n| --- | --- | --- | --- | --- |\n${j.steps.map((s, n) => `| ${n + 1} | ${s.join(' | ')} |`).join('\n')}\n\n## 3. When something goes wrong\n\n| Situation | What the person sees |\n| --- | --- |\n${j.wrong.map(w => `| ${w.join(' | ')} |`).join('\n')}\n\n## 4. Screens\n\n${SCREENS.filter(s => s.home === j.id).map(summary).join('\n\n')}`;
    function journeys({ state: st }) {
      const page = { crumbs: crumbs('Journeys and screens'), title: 'Journeys and screens', intro: `<span class="mono">${DOC}</span> r0.2 · ${run()}`, after: calm };
      if (frame(page, st)) return page;
      if (isEmpty(st)) { page.html = state({ title: 'Nothing to plan yet', text: 'Journeys are made from confirmed requirements. Confirm the expectations first.', action: '<a class="btn primary" href="#/expectations">Open expectations</a>' }); return page; }
      const planned = new Set([...JOURNEYS.flatMap(j => j.steps.flatMap(s => s[3].split(', '))), ...NO_JOURNEY.map(r => r[0])]), lost = inForce().filter(n => !planned.has(n.id));
      page.actions = `<a class="btn primary" href="#/journeys/UJ-01/walk">Walk through UJ-01</a>`;
      page.html = `${notes(st)}${lost.length ? note('warn', `${lost.length} confirmed ${lost.length === 1 ? 'requirement is' : 'requirements are'} in no journey yet.`, `${lost.map(n => n.id).join(', ')}. Draft the plan again.`, '<a class="btn" href="#/journeys/PLAN">Open the plan</a>') : ''}
        ${card('1. The plan', `<p style="margin-bottom:12px">Which journeys and screens there are, made from ${inForce().length} confirmed business requirements.</p>${Early.chunks([['PLAN', '2 journeys, 3 screens', status.PLAN, '#/journeys/PLAN']])}`)}
        ${card('2. Journeys', `${table('Journeys', ['Id', 'Journey', 'Who', 'Steps', 'Screens', 'Status'], JOURNEYS.map(j => [id(j.id, `#/journeys/${j.id}`), j.name, line(j.who), ['num', j.steps.length], ['mono', j.screens.join('<br>')], ['oneline', badge(status[j.id])]]))}${small('Each journey is one chunk. It is drafted, checked and reviewed alone.')}`)}
        ${card('3. Screens and mockups', `${table('Screens', ['Id', 'Screen', 'Described in', 'Mockup'], SCREENS.map(s => [id(s.id, `#/journeys/${s.id}`), s.name, id(s.home, `#/journeys/${s.home}`), ['oneline', badge(status[s.id])]]))}`)}
        ${card('4. Requirements without a journey', table('Requirements without a journey', ['Id', 'Requirement', 'Why'], NO_JOURNEY.map(([a, b]) => [id(a), need(a).text, b])))}`;
      return page;
    }

    /* ---- One chunk: plan, journey or mockup ---- */
    const frameOf = (s, title) => `<button class="quiet" data-skip>Skip the mockup</button><p class="small muted" style="margin:4px 0">Mockup with invented data. Nothing is saved or sent.</p><div style="overflow:auto;border:1px solid var(--line-strong);border-radius:8px"><iframe sandbox title="Mockup: ${esc(title)}" data-mockup="${s.id}" style="display:block;border:0;height:420px;width:${wide ? '100%' : '390px'}"></iframe></div><span data-after tabindex="-1"></span>`;
    const fill = v => { v.querySelectorAll('[data-mockup]').forEach(f => { f.srcdoc = `<!doctype html><html lang="en"><meta charset="utf-8"><style>${styleOf()}</style><body>${screen(f.dataset.mockup).body}</body></html>`; }); on(v, '[data-skip]', () => v.querySelector('[data-after]').focus()); };
    const width = () => `<span class="seg" role="group" aria-label="Width"><button data-wide="1" aria-pressed="${wide}">Wide</button><button data-wide="" aria-pressed="${!wide}">Phone</button></span>`;
    const widthEvents = v => on(v, '[data-wide]', b => { wide = Boolean(b.dataset.wide); render(); document.querySelector(`[data-wide="${b.dataset.wide}"]`).focus(); });
    const PASSED = { PLAN: ['Every confirmed business requirement is in a journey, or has a reason why not.', 'Every screen is used by a journey.'], UJ: ['Every requirement of this journey is named by a step.', 'Every screen of a step is in the plan, and described.'], SCR: ['All fields and actions of the UX summary are there.', 'It has no script and loads nothing.'] };
    const BLOCKING = { PLAN: 'NT-0017 is in no journey and has no reason. Add it to a journey, or to section 3.', UJ: 'The plan gives NT-0014 to this journey, but no step names it.', SCR: 'The mockup has a script. Ask again, or take it out of the code. A mockup only shows, it does nothing.' };
    function chunk({ params: [code], state: st }) {
      const kind = code.replace(/-.*/, ''), isScreen = kind === 'SCR', item = isScreen ? screen(code) : journey(code);
      if (!item && code !== 'PLAN') return null;
      const title = item ? `${code}: ${item.name}` : 'Plan: journeys and screens', locked = st === 'Locked revision' || status[code] === 'Validated', outdated = status[code] === 'Needs regeneration';
      const page = { crumbs: crumbs(['Journeys and screens', '#/journeys'], item ? code : 'Plan'), title: isScreen ? `Mockup ${title}` : title, intro: `<span class="row">${badge(status[code])}<span><span class="mono">${isScreen ? MOCK : DOC}</span> r0.2</span></span>`, after: v => chunkEvents(v, code, st) };
      if (frame(page, st)) return page;
      if (isEmpty(st)) { page.html = state({ title: 'Nothing to draft from yet', text: isScreen ? 'The journey that describes this screen has no text yet.' : 'Confirm the expectations first.', action: '<a class="btn primary" href="#/journeys">Back to journeys and screens</a>' }); return page; }
      const off = why(st), block = st === 'Blocking problem', read = block || step[code], has = isScreen ? item.body && !(block && !step[code]) : status[code] !== 'Not started';
      const words = text[code] ?? (code === 'PLAN' ? PLAN_TEXT() : isScreen ? `The screen ${item.name}.\n\n\`\`\`html\n${item.body}\n\`\`\`` : JOURNEY_TEXT(item)), blocked = off || (block ? 'Correct 1 blocking problem before saving.' : read || text[code] ? '' : has ? 'Nothing has changed.' : 'Read the answer before saving.');
      page.html = `${notes(st)}${outdated ? note('bad', 'This chunk needs regeneration.', `${esc(reason[code])} Its text stays until you save another one.`) : ''}
        ${off ? '' : `${locked && !read ? `<details class="card"><summary><b>Draft it again</b></summary><div style="margin-top:12px">` : ''}${promptCard(isScreen ? '8,300' : code === 'PLAN' ? '12,600' : '10,100', (isScreen ? '<span class="tag">Compliance packs: no rule for mockups</span>' : packTag) + calls.suggested(code, st))}${answerCard(read, code, st)}${locked && !read ? '</div></details>' : ''}`}
        ${read ? card('3. Check', checks([...(block ? [['Blocking', BLOCKING[kind]]] : []), ...(block ? [PASSED[kind][kind === 'SCR' ? 0 : 1]] : PASSED[kind]).map(t => ['Passed', t])])) : ''}
        ${isScreen && has ? card(`The mockup`, `<div class="row" style="margin-bottom:12px">${width()}<button class="quiet" data-skipless onclick="this.closest('.card').querySelector('iframe').srcdoc += ' '">Show it again</button></div>${frameOf(item, item.name)}<h3 style="margin:16px 0 8px">Where the actions lead</h3>${Early.list(item.actions.map(([a, to]) => `${esc(a)}: <a href="#/journeys/${to}">${to} ${esc(screen(to).name)}</a>`))}`) : ''}
        ${has || read ? `<section class="card">${isScreen ? '<details><summary>Show the code</summary>' : '<h2>Text</h2>'}<div class="field" style="margin-top:8px"><label for="txt">${isScreen ? 'Code of the mockup' : 'Text'}</label><textarea id="txt" class="mono" style="min-height:260px" ${off ? 'readonly' : ''} aria-describedby="txth">${esc(words)}</textarea><span class="hint" id="txth">Correct small things here. SIA checks the text again when you save.</span></div>${off ? '' : '<button id="checktext">Check the text</button>'}${isScreen ? '</details>' : ''}</section>` : ''}
        ${code === 'PLAN' && read && !block ? note('info', 'Saving changes the journeys.', 'UJ-01 will need regeneration. UJ-02 stays as it is.') : ''}
        ${review.card({ doc: isScreen ? MOCK : DOC, chunk: code, status: status[code], why: off, unsaved: text[code] && Shell.isDirty() })}
        ${saveBar({ rev: 'r0.2', locked, blocked })}`;
      return page;
    }
    function chunkEvents(v, code, st) {
      calm(v); fill(v); widthEvents(v);
      promptEvents(v, code, () => { step[code] = true; if (code === 'SCR-03') screen(code).body = '<h1>Archive this project?</h1><p>Its records stay. Its run is deactivated, and it leaves the list.</p><p><button class="main">Archive project</button> <button>Cancel</button></p>'; render(); toast('Answer read. Nothing blocking.'); });
      on(v, '#checktext', () => { step[code] = true; render(); });
      review.startCard(v, { doc: code.startsWith('SCR') ? MOCK : DOC, chunk: code, title: code === 'PLAN' ? 'Journeys and screens' : (screen(code) || journey(code)).name, text: v.querySelector('#txt')?.value, set: to => { status[code] = to; } });
      const t = v.querySelector('#txt'); if (t) t.oninput = () => { text[code] = t.value; setDirty(true); if (why(st) || st === 'Blocking problem') return; v.querySelectorAll('[data-save]').forEach(b => { b.disabled = false; }); };
      on(v, '[data-save]', b => { if (st === 'Save failed') return v.querySelector('[role=alert]').scrollIntoView({ block: 'center' }); status[code] = 'Draft'; step[code] = false; setDirty(false); log(`saved ${code.startsWith('SCR') ? 'Mockups' : 'Journeys and screens'} chunk ${code} in ${b.dataset.save}`); location.hash = '#/journeys'; toast(`${code} saved in ${b.dataset.save}. Not published yet.`); });
    }

    /* ---- Walk through a journey ---- */
    function walk({ params: [code], state: st }) {
      const j = journey(code);
      if (!j) return null;
      const page = { crumbs: crumbs(['Journeys and screens', '#/journeys'], [code, `#/journeys/${code}`], 'Walk through'), title: `Walk through: ${j.name}`, intro: `${esc(j.who)}. ${esc(j.goal)}.`, after: v => { calm(v); fill(v); widthEvents(v); on(v, '[data-go]', b => { at = +b.dataset.go; render(); document.querySelector('#step')?.focus(); }); } };
      if (frame(page, st)) return page;
      at = Math.min(at, j.steps.length - 1);
      const [person, application, where, covers] = j.steps[at], s = screen(where);
      page.html = `<div class="two">${card('Steps', `<p class="muted num">Step ${at + 1} of ${j.steps.length}</p><h3 id="step" tabindex="-1" style="margin:8px 0">${esc(person)}</h3><p>${esc(application)}</p><p class="small muted" style="margin-top:8px">Serves ${covers}</p>
        <div class="row" style="margin-top:16px"><button data-go="${at - 1}" ${at ? '' : 'disabled'}>Back</button>${at < j.steps.length - 1 ? `<button class="primary" data-go="${at + 1}">Next step</button>` : '<a class="btn primary" href="#/journeys">Done</a>'}</div>
        <ol style="margin:16px 0 0;padding-left:20px">${j.steps.map((x, n) => `<li ${n === at ? 'aria-current="step" style="font-weight:600"' : ''}>${esc(x[0])}</li>`).join('')}</ol>`)}
        ${card(`${s.id} ${esc(s.name)}`, s.body ? `<div class="row" style="margin-bottom:12px">${width()}</div>${frameOf(s, s.name)}` : `<p class="muted">No mockup yet.</p><p style="margin:8px 0 12px">${esc(s.purpose)}.</p><a class="btn" href="#/journeys/${s.id}">Draft the mockup</a>`)}</div>`;
      return page;
    }
    return {
      STATES: ['As product owner', 'No features in the vision'],
      routes: [[/^\/expectations$/, expectations], [/^\/expectations\/translate$/, translate], [/^\/expectations\/packs$/, packs], [/^\/journeys$/, journeys], [/^\/journeys\/(PLAN|UJ-\d\d|SCR-\d\d)$/, chunk], [/^\/journeys\/(UJ-\d\d)\/walk$/, walk]]
    };
  };
})();
