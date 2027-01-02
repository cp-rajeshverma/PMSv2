/* SIA mockup, capability 05_vision: overview, questions with volumes, missing questions, draft chunks, context. All data is invented.
   Shown inside the SIA frame: 00_foundation/mockups/sia/index.html#/vision */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog, saveBar, setDirty } = Shell;
  const DOC = 'SIARAM-VISION-001', REV = 'r0.2', START = '=== SIA TEXT ===';

  /* id, question, example, answer, needed, may not apply, what the project already says */
  const q = (id, text, example, answer, { needed, na, several, hint } = {}) => ({ id, text, example, answer, needed, na, several, hint });
  const STEPS = [
    ['Your idea', [
      q('Q01', 'In one or two sentences, what do you want to build?', 'An app in which our employees record attendance, apply for leave and get their payslips.', 'A platform that takes a software idea through all stages in small, checked steps.', { needed: true, hint: 'Your project says: Run the software lifecycle in small chunks, and show its progress and quality.' }),
      q('Q02', 'How is this work done today, and what goes wrong?', 'HR keeps attendance in a spreadsheet. Every month-end some salaries are wrong.', 'Documents are written in one go. Mistakes are found weeks later.', { needed: true }),
      q('Q03', 'Why do you want it now?', 'We grow from 300 to 500 employees this year.', 'Three projects start in spring.')]],
    ['Your business', [
      q('Q04', 'What kind of business or area is this for?', 'Human resources and payroll of an IT services company.', 'Software development for customers.', { needed: true, hint: 'Your project says: Information technology' }),
      q('Q05', 'Which countries or regions will it serve?', 'India, with offices in Noida and Pune.', 'India', { hint: 'Your project says: India' }),
      q('Q06', 'Which laws or rules must it follow? Describe them in your own words.', 'Labour law for leave, tax on salaries, and employee data must stay private.', 'Data of our customers must stay private.', { hint: 'Your project says: DPDP' }),
      q('Q07', 'Which products or services do you offer through this application?', 'None. It is for internal use only.', 'Not applicable', { na: true }),
      q('Q08', 'Who are your customers or your market, and who else offers something similar?', 'Small clinics in two cities. Two other companies offer online booking.', '', { na: true })]],
    ['What you want to achieve', [q('Q09', 'What should be better once this is live? Give up to five goals, with a number if you can.', 'Salaries are ready in 1 day instead of 4. No paper registers for leave.', 'A part of a document is drafted, checked and approved within a day.\nEvery requirement has a test.', { needed: true, several: true })]],
    ['Who will use it', [
      q('Q10', 'Who will use the application, and what does each kind of user mainly do?', 'Employee: marks attendance, applies for leave. Manager: approves leave. HR admin: runs payroll.', 'Business analyst: drafts requirements.\nReviewer: checks and approves.', { needed: true, several: true }),
      q('Q11', 'How comfortable is each kind of user with technology, and which device do they use?', 'Employees: medium, mostly a phone. HR admin: high, a laptop.', 'High, on a laptop. Reviewers often use a phone.')]],
    ['What it must do', [q('Q12', 'What are the main things it must do? Mark those that you cannot live without.', 'Apply for leave (must). Approve leave on a phone (must). Report of leave balances (nice to have).', 'Draft a document in chunks (must).\nCheck a draft (must).\nShow quality to the sponsor (must).', { needed: true, several: true })]],
    ['How big', [
      q('Q13', 'How many people will use it in the first year, by kind of user?', '300 employees, 30 managers and 3 HR admins.', '50 people: 30 analysts and developers, 20 reviewers.', { needed: true }),
      q('Q14', 'How many people will use it at the same time at the busiest moment, and when is that?', 'About 200, between 9 and 10 on the last working day of the month.', '20, before a release.'),
      q('Q15', 'How many customers does the business serve, and how many products or services does it offer?', '1,200 clinics, 3 services.', '', { na: true }),
      q('Q16', 'Roughly how many actions happen in a day, a week and a month, normally and at the busiest time?', '300 attendance entries a day, 60 leave requests a week, 300 payslips a month, all on the last day.', 'About 40 saved chunks a day.'),
      q('Q17', 'Do you expect other growth than 15% a year, or a sudden jump?', 'A new office with 100 people in the second year.', ''),
      { id: 'volumes', text: 'Put your figures into the table.', table: true }]],
    ['Limits and givens', [
      q('Q18', 'Which limits are there for budget, deadline or organization?', 'First version by March, no new hardware.', 'First version by spring.'),
      q('Q19', 'Which technology must or must not be used? Skip this if you do not know.', 'It must use the sign-in of our company.', 'It must run on our own server.'),
      q('Q20', 'What is clearly not part of the first version?', 'Performance reviews and travel claims.', 'Sign-in with the company account.')]]
  ];
  const flat = STEPS.flatMap(([title, list], step) => list.map(one => ({ ...one, title, step })));
  const questions = flat.filter(one => !one.table);
  const SAMPLE = Object.fromEntries(questions.map(one => [one.id, one.answer]));
  const ROWS = () => [['VOL-01', 'Registered users', 'Everybody', '50', '', ''], ['VOL-02', 'Users at the same time', '', '10', '20', 'Before a release'], ['VOL-03', 'Customers served', '', '', '', ''], ['VOL-04', 'Products and services', '', '', '', ''], ['VOL-05', 'Actions in a day', 'Saved chunks', '40', '120', 'Before a release'], ['VOL-06', 'Actions in a week', '', '', '', ''], ['VOL-07', 'Actions in a month', '', '', '', '']];
  const CHUNKS = [
    ['A', '§1–§4', 'Document control, introduction, vision, business', 'Draft', '## 3. Vision statement\nTeams turn an idea into approved documents, one small chunk at a time.'],
    ['B', '§5–§7', 'Objectives, products and services, market', 'Needs regeneration', '## 5. Objectives\n| Id | Objective | Target |\n| OBJ-01 | A chunk is approved within a day | 1 day |'],
    ['C', '§8–§9', 'Users and key features', 'Draft', '## 9. Key features\n| Id | Feature | Users | Objectives |\n| FEAT-01 | Draft in chunks | PER-01 | OBJ-01 |'],
    ['D', '§10', 'Volumes and growth', 'Not started', ''],
    ['E', '§11–§16', 'Expectations, limits, scope, risks, open questions', 'Not started', '']
  ];
  const next = c => CHUNKS[CHUNKS.findIndex(x => x[0] === c) + 1]?.[0];

  window.VisionScreens = function ({ review, usage, calls, common, retry, runs, activity, render, sample, current }) {
    let answers = { ...SAMPLE }, rows = ROWS(), growth = '15', at = 0, savedAs = REV;
    let step = 'ready', missing = 'ready', known = 2, draftText = null, draftOf = '';
    let open = [{ id: 'OQ-001', text: 'By when does a chunk have to be approved?', from: 'Chunk B', now: 'Within one day', blocks: 'Target of OBJ-01', owner: 'Ravi Menon, product owner', done: false }, { id: 'OQ-002', text: 'Do reviewers need the pages in Hindi?', from: 'Chunk C', now: 'Not known yet', blocks: '', owner: '', done: false }];
    const isEmpty = st => st === 'Empty' || current() !== sample;
    const reader = st => st === 'Cannot save here';
    const isOff = st => st === 'No active run' || !runs.active();
    const run = () => runs.active()?.id || 'RUN-003';
    const has = id => id === 'Q13' ? Boolean(answers.Q13 || rows.some(r => r[0] === 'VOL-01' && r[3])) : Boolean(answers[id]);
    const answered = () => questions.filter(one => has(one.id)).length;
    const needed = () => questions.filter(one => one.needed && !has(one.id));
    const log = text => activity.add(text, { kind: '0 Initiation & Governance', run: run(), doc: DOC });
    const crumbs = (...more) => ['0 Initiation & Governance', ...(more.length ? [['Vision canvas', '#/vision'], ...more] : ['Vision canvas'])];
    const why = st => isOff(st) ? 'No run is active, so nothing can be saved. A project admin can activate one.' : reader(st) ? 'Your role can read this. Ask a project admin if you need to write here.' : '';
    const on = (v, sel, fn) => v.querySelectorAll(sel).forEach(b => { b.onclick = e => fn(b, e); });
    const notes = st => `${isOff(st) ? '<div class="note warn"><div><b>No run is active.</b> You can read everything here. What you type stays in this browser and can be saved once the run is active again.</div><a class="btn" href="#/runs">Go to runs</a></div>' : ''}${reader(st) ? '<div class="note info"><div><b>You can read this page.</b> Project admins, team members, sponsors, product owners and business analysts write here.</div></div>' : ''}${st === 'No vision template' ? '<div class="note bad"><div><b>The questions of the vision are not loaded yet.</b> A platform admin has to import the library that came with this version of SIA.</div></div>' : ''}${st === 'Changed by someone else' ? '<div class="note bad" role="alert"><div><b>Meera Shah saved the answers in the meantime, so nothing was done.</b> Q03 and Q12 differ. Your text is still here.</div><button data-theirs>Use the saved version</button><button data-mine>Keep my text</button></div>' : ''}${st === 'Unsaved text is back' ? '<div class="note info"><div><b>Text that you had not saved is back.</b> It is from 26 Dec 2026, 09:12.</div><button data-discard>Discard</button></div>' : ''}${st === 'Save failed' ? '<div class="note bad" role="alert"><div><b>Nothing was saved.</b> The SIA server did not answer. Your text is still here.</div></div>' : ''}`;
    const frame = (page, st) => { page.html = common(st === 'Empty' ? '' : st, page.title) || (st === 'No vision template' ? notes(st) : ''); return Boolean(page.html); };
    const commonEvents = v => { retry(v); const populated = () => { document.getElementById('mock').value = 'Populated'; render(); }; on(v, '[data-theirs], [data-mine], [data-discard]', populated); };

    /* ---- Overview: how far it is, and the next step ---- */
    function overview({ state: st }) {
      const page = { crumbs: crumbs(), title: 'Vision canvas', intro: `Say in your own words what you want to build. SIA turns it into a vision document of 16 sections. ${run()}.`, after: v => overviewEvents(v) };
      if (frame(page, st)) return page;
      const empty = isEmpty(st), off = why(st), left = empty ? questions.filter(one => one.needed) : needed(), n = empty ? 0 : answered();
      if (empty) {
        page.html = notes(st) + state({ title: 'No answers yet', text: 'There are 20 questions in 7 steps. You do not have to answer them all at once, and no technical knowledge is needed.', action: `<div class="row" style="justify-content:center"><a class="btn primary" href="#/vision/questions/Q01">Start with the questions</a>${off ? '' : '<button id="take">Take over the answers of RUN-002</button>'}</div>` });
        return page;
      }
      const waiting = open.filter(o => !o.done);
      page.html = `${notes(st)}
        <section class="card"><h2>1. Your answers <span class="tag">${savedAs}</span></h2>
          <p class="num">${n} of 20 questions answered</p><progress value="${n}" max="20" style="width:100%" aria-label="${n} of 20 questions answered"></progress>
          <p style="margin:8px 0 12px">${left.length ? `Still needed: ${left.map(one => `<a href="#/vision/questions/${one.id}">${one.id}</a>`).join(', ')}` : `${badge('Completed', 'Everything needed is answered')}`}</p>
          <a class="btn" href="#/vision/questions/${left[0]?.id || 'Q01'}">Open the questions</a></section>
        <section class="card"><h2>2. Ask me what is missing</h2>
          <p style="margin-bottom:12px">Up to 4 questions come back, each with a recommended answer. ${known ? `${known} earlier answers count already. ` : ''}You can ask more than once, or go on without.</p>
          <a class="btn" href="#/vision/missing">Ask me what is missing</a></section>
        <section class="card"><h2>3. The vision <span class="tag mono">${DOC}</span> <span class="tag">r0.3</span> <a class="small" href="#/runs/${run()}/read/${DOC}">Read<span class="sr"> the vision</span></a></h2>
          ${left.length ? '<p class="muted" style="margin-bottom:12px">The draft can start once everything needed is answered.</p>' : ''}
          <div class="chunks">${CHUNKS.map(([c, s, name, status]) => `<a class="chunk" href="#/vision/${c}"><b>${c}</b><span class="small muted">${s} ${name}</span>${badge(status)}</a>`).join('')}</div></section>
        <section class="card" id="open"><h2>4. Open questions <span class="tag num">${waiting.length}</span></h2>
          ${open.length ? `<div class="scroll" tabindex="0" role="region" aria-label="Open questions"><table><thead><tr><th>Id</th><th>Question</th><th>Answer used for now</th><th>Blocks</th><th>Who answers</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${open.map(o => `<tr><td class="mono">${o.id}</td><td>${esc(o.text)}<br><span class="small muted">${o.from}</span></td><td>${o.done ? badge('Completed', 'Answered') + '<br>' : ''}${esc(o.now)}</td><td>${esc(o.blocks) || '<span class="muted">Not said yet</span>'}</td><td>${esc(o.owner) || '<span class="muted">No owner yet</span>'}</td><td class="act">${off ? '' : `<button class="quiet" data-edit="${o.id}">Change<span class="sr"> ${o.id}</span></button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">None. Questions that nobody can answer yet are kept here.</p>'}</section>
        <section class="card"><h2>5. For the next stage</h2><p style="margin-bottom:12px">Goals, users, features, volumes and technical givens of the saved vision. Expectations use them.</p><a class="btn" href="#/vision/context">See what the next stage gets</a></section>`;
      return page;
    }
    function overviewEvents(v) {
      commonEvents(v);
      on(v, '#take', () => dialog({ title: 'Take over the answers of RUN-002?', confirm: 'Take over', body: '<p>All answers and volumes of RUN-002 are copied. You can change them here, and RUN-002 stays as it is. Its draft is not copied.</p>', onConfirm: () => { log('took over the answers of RUN-002'); document.getElementById('mock').value = 'Populated'; render(); toast('Answers of RUN-002 taken over.'); } }));
      on(v, '[data-edit]', b => {
        const o = open.find(x => x.id === b.dataset.edit);
        dialog({ title: `${o.id}: ${o.text}`, confirm: 'Save', body: `<div class="field"><label for="own">Who answers</label><input id="own" name="own" value="${esc(o.owner)}"></div><div class="field"><label for="now">Answer</label><textarea id="now" name="now">${esc(o.now)}</textarea></div><div class="field"><label for="blk">What it blocks</label><input id="blk" name="blk" value="${esc(o.blocks)}"></div><label class="pick"><input type="checkbox" name="done" ${o.done ? 'checked' : ''}><span>This is the final answer</span></label>`,
          onConfirm: f => { Object.assign(o, { owner: f.get('own').trim(), now: f.get('now').trim(), blocks: f.get('blk').trim(), done: f.has('done') }); log(`${o.done ? 'answered' : 'changed'} ${o.id}`); runs.touch(); render(); toast(`${o.id} saved.`); } });
      });
    }

    /* ---- One question at a time, and the table ---- */
    function projection(value) { const g = BigInt(100 + (Number(growth) || 0)); return Array.from({ length: 5 }, (_, n) => { const top = BigInt(value) * g ** BigInt(n), by = 100n ** BigInt(n); return Number((top * 2n + by) / (by * 2n)).toLocaleString('en-GB'); }); }
    const years = () => rows.filter(r => /^\d+$/.test(r[3]));
    const fiveYears = () => years().length ? `<h2 style="margin:16px 0 8px">Five years at ${esc(growth || '15')}% a year</h2><div class="scroll" tabindex="0" role="region" aria-label="Five years"><table><thead><tr><th>What</th>${[1, 2, 3, 4, 5].map(n => `<th>Year ${n}</th>`).join('')}</tr></thead><tbody>${years().map(r => `<tr><th scope="row">${esc(r[1])}</th>${projection(r[3]).map(n => `<td class="num">${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted small" style="margin-top:12px">The five years appear once a row has a normal figure.</p>';
    const volumeTable = off => `<p class="muted" style="margin-bottom:12px">Rough figures are fine. Leave a row empty when it does not apply. SIA uses the figures exactly as you type them.</p>
      <div class="scroll" tabindex="0" role="region" aria-label="Volumes"><table><thead><tr><th>Id</th><th>What</th><th>Who or which</th><th>Normal, first year</th><th>Busiest</th><th>When is it busiest</th><th><span class="sr">Actions</span></th></tr></thead><tbody>${rows.map((r, k) => `<tr><td class="mono">${r[0]}</td>${[1, 2, 3, 4, 5].map(f => `<td><input data-row="${k}" data-field="${f}" value="${esc(r[f])}" ${f === 3 || f === 4 ? 'inputmode="numeric" size="8"' : f === 1 ? 'size="22"' : 'size="16"'} aria-label="${['', 'What', 'Who or which', 'Normal in the first year', 'Busiest', 'When is it busiest'][f]}, ${r[0]}" ${off ? 'readonly' : ''}></td>`).join('')}<td class="act">${off ? '' : `<button class="quiet" data-remove="${k}">Remove<span class="sr"> ${r[0]}</span></button>`}</td></tr>`).join('')}</tbody></table></div>
      <div class="row" style="margin-top:12px">${off ? '' : '<button id="add">Add a row</button>'}<label for="growth">Growth in a year, in %</label><input id="growth" value="${esc(growth)}" inputmode="numeric" size="4" ${off ? 'readonly' : ''}></div><div id="five">${fiveYears()}</div>`;
    function questionPage({ params: [id], state: st }) {
      const found = flat.findIndex(one => one.id === id);
      if (found < 0) return null;
      at = found;
      const one = flat[at], page = { crumbs: crumbs('Questions'), title: 'Questions', intro: 'Answer in your own words. You can stop at any time and go on later.', after: v => questionEvents(v, st) };
      if (frame(page, st)) return page;
      const off = reader(st), value = isEmpty(st) ? '' : answers[one.id] ?? '', n = isEmpty(st) ? 0 : answered();
      page.html = `${notes(st)}
        <section class="card"><details><summary><b>Step ${one.step + 1} of 7: ${esc(one.title)}</b> <span class="muted num">· ${n} of 20 answered</span></summary>
          <nav aria-label="Steps"><div class="chunks" style="margin-top:12px">${STEPS.map(([title, list], k) => { const own = list.filter(x => !x.table), done = isEmpty(st) ? 0 : own.filter(x => has(x.id)).length; return `<a class="chunk" href="#/vision/questions/${list[0].id}" ${k === one.step ? 'aria-current="step"' : ''}><b>${k + 1} ${esc(title)}</b>${badge(done === own.length ? 'Completed' : done ? 'In progress' : 'Not started', `${done} of ${own.length}`)}</a>`; }).join('')}</div></nav></details>
          <progress value="${at + 1}" max="${flat.length}" style="width:100%;margin-top:12px" aria-label="Place in the questions"></progress></section>
        <section class="card"><h2 id="qt">${one.table ? '' : `<span class="tag mono">${one.id}</span> `}${esc(one.text)}${one.needed ? ' <span class="tag">Needed</span>' : ''}</h2>
          ${one.table ? volumeTable(off) : `<p class="muted" style="margin-bottom:12px" id="ex">For example: ${esc(one.example)}</p>
          <textarea id="answer" aria-labelledby="qt" aria-describedby="ex" ${off ? 'readonly' : ''}>${esc(value)}</textarea>
          ${one.several ? '<p class="small muted">One in each line.</p>' : ''}${one.id === 'Q17' ? '<p class="small muted">Leave it empty for 15% a year without jumps.</p>' : ''}
          ${one.hint && !value && !off ? `<div class="row" style="margin-top:8px"><span class="small">${esc(one.hint)}</span><button class="quiet" id="use">Use this</button></div>` : ''}`}
          <div class="row" style="margin-top:16px"><button id="back" ${at ? '' : 'disabled'}>Back</button>${one.na && !off ? '<button id="na">Does not apply</button>' : ''}${at < flat.length - 1 ? '<button id="next">Next</button>' : '<a class="btn" href="#/vision">See all answers</a>'}</div></section>
        ${saveBar({ rev: savedAs, blocked: why(st) })}`;
      return page;
    }
    function questionEvents(v, st) {
      commonEvents(v);
      const move = to => { const was = Shell.isDirty(); setDirty(false); location.hash = `#/vision/questions/${flat[to].id}`; if (was) setTimeout(() => setDirty(true)); };
      const field = v.querySelector('#answer'), five = () => { v.querySelector('#five').innerHTML = fiveYears(); };
      if (field) field.oninput = () => { answers[flat[at].id] = field.value.trim(); setDirty(true); };
      on(v, '#back', () => move(at - 1)); on(v, '#next', () => move(at + 1));
      on(v, '#na', () => { answers[flat[at].id] = 'Not applicable'; setDirty(true); move(at + 1); });
      on(v, '#use', () => { field.value = flat[at].hint.replace('Your project says: ', ''); field.oninput(); field.focus(); });
      v.querySelectorAll('[data-row]').forEach(i => { i.oninput = () => {
        const isNumber = ['3', '4'].includes(i.dataset.field), wrong = isNumber && i.value.trim() && !/^[\d ,]+$/.test(i.value);
        i.toggleAttribute('aria-invalid', false); if (wrong) i.setAttribute('aria-invalid', 'true');
        rows[i.dataset.row][i.dataset.field] = isNumber ? i.value.replace(/[ ,]/g, '') : i.value; setDirty(true); if (!wrong) five();
      }; });
      const g = v.querySelector('#growth'); if (g) g.oninput = () => { growth = g.value.replace(/\D/g, ''); setDirty(true); five(); };
      on(v, '#add', () => { rows.push([`VOL-${String(Math.max(...rows.map(r => +r[0].slice(4))) + 1).padStart(2, '0')}`, '', '', '', '', '']); setDirty(true); render(); });
      on(v, '[data-remove]', b => { rows.splice(b.dataset.remove, 1); setDirty(true); render(); });
      on(v, '[data-save]', b => { if (st === 'Save failed') return v.querySelector('[role=alert]').scrollIntoView({ block: 'center' }); savedAs = b.dataset.save; setDirty(false); log(`saved the answers of the vision in ${savedAs}`); render(); toast(`Answers saved in ${savedAs}.`); });
    }

    /* ---- Prompt and answer, the same for missing questions and for a chunk ---- */
    const promptCard = (size, extra) => `<section class="card"><h2>1. Prompt</h2><div class="row" style="margin-bottom:12px"><span class="tag num">${size} characters</span>${extra}</div>
      <div class="row"><button class="${calls.asks() ? '' : 'primary'}" id="copy">Copy prompt</button><span class="small muted">Run it in the assistant of your choice. What you copy leaves SIA, so use only an assistant that your company allows.</span></div>
      <details style="margin-top:12px"><summary>Read the prompt</summary><textarea readonly aria-label="Prompt" style="margin-top:8px">You write one part of the vision document of an application, from the answers of a person who may have no technical knowledge. (The filled-in prompt appears here.)</textarea></details></section>`;
    const answerCard = (shown, prompt, st) => `<section class="card"><h2>2. Answer</h2>${calls.answerCard({ prompt, st, manual: `<div class="field"><label for="ans">Whole answer</label><textarea id="ans" aria-describedby="ansh">${shown ? esc(`${START}\n…\n=== SIA END ===`) : ''}</textarea><span id="ansh" class="hint">Use the copy button of the code block, and paste everything from the first line to the last.</span></div>${usage.choice()}<button id="read">Read the answer</button>` })}</section>`;
    const promptEvents = (v, prompt, done) => {
      calls.answerEvents(v, { prompt, done });
      usage.choiceEvents(v);
      on(v, '#copy', () => toast('Prompt copied.'));
      on(v, '#read', () => {
        const a = v.querySelector('#ans'), h = v.querySelector('#ansh');
        if (!a.value.trim()) { a.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Paste the answer first.'; a.focus(); return; }
        done();
      });
    };
    function missingPage({ state: st }) {
      const page = { crumbs: crumbs('What is missing'), title: 'Ask me what is missing', intro: 'Copy the prompt, paste the answer, and decide about each question.', after: v => missingEvents(v) };
      if (frame(page, st)) return page;
      if (isEmpty(st)) { page.html = notes(st) + state({ title: 'Nothing to ask about yet', text: 'Answer the first question, then SIA can look for what is missing.', action: '<a class="btn primary" href="#/vision/questions/Q01">Open the questions</a>' }); return page; }
      const off = why(st);
      if (off) { page.html = notes(st) + state({ title: 'Nothing can be asked now', text: off, action: '<a class="btn" href="#/vision">Back to the vision canvas</a>' }); return page; }
      page.html = `${notes(st)}${promptCard('6,900', calls.suggested('missing', st))}${answerCard(missing !== 'ready', 'missing', st)}
        ${missing === 'read' ? `<section class="card"><h2>3. Questions that came back</h2><p class="small muted" style="margin-bottom:12px">The recommended answer is filled in. Keep it, change it, or empty the field to skip the question.</p>
          <div class="field"><label for="m1">How long may a review take?</label><textarea id="m1">One working day</textarea><span class="hint">§5 Objectives. The goal has no time yet.</span></div>
          <div class="field"><label for="m2">Who may see the figures about cost?</label><textarea id="m2">Not known yet</textarea><span class="hint">§8 Users. Two kinds of users read the reports.</span></div>
          <button class="primary" id="add">Use these answers</button></section>` : missing === 'none' ? '<div class="note"><div><b>Nothing important is missing.</b> You can start with the draft.</div><a class="btn" href="#/vision/A">Open chunk A</a></div>' : ''}
        <a class="btn" href="#/vision">Back to the vision canvas</a>`;
      return page;
    }
    function missingEvents(v) {
      commonEvents(v);
      promptEvents(v, 'missing', () => { missing = known > 2 ? 'none' : 'read'; render(); });
      on(v, '#add', () => { known += [...v.querySelectorAll('#m1, #m2')].filter(x => x.value.trim()).length; missing = 'ready'; log('answered questions about what was missing'); render(); toast('Answers added. Ask again, or start with the draft.'); });
    }

    /* ---- One chunk of the draft ---- */
    const USE = 'Add your answer and ask again, or keep the question open.';
    const CHECKS = {
      A: ['Sections 1 to 4 are complete.'], B: ['Sections 5 to 7 are complete.', 'Every goal has an id of its own.'], C: ['Sections 8 and 9 are complete.', 'Every feature names a user and a goal that exist.'],
      D: ['Section 10 is complete.', 'All 3 volumes and their five years are as you typed them.'], E: ['Sections 11 to 16 are complete.', 'Every goal and feature that is named exists.']
    };
    function chunkPage({ params: [id], state: st }) {
      const [, sections, name, status, text] = CHUNKS.find(x => x[0] === id), before = CHUNKS[CHUNKS.findIndex(x => x[0] === id) - 1];
      if (draftOf !== id) { draftOf = id; draftText = null; }
      const locked = st === 'Locked revision', shown = locked ? 'Validated' : isEmpty(st) ? 'Not started' : status;
      const page = { crumbs: crumbs(`Chunk ${id}`), title: `Chunk ${id}: ${name}`, intro: `<span class="row">${badge(shown)}<span>${DOC} r0.3 · ${sections}</span></span>`, after: v => chunkEvents(v, id, st) };
      if (frame(page, st)) return page;
      const left = isEmpty(st) ? questions.filter(one => one.needed) : needed();
      if (left.length) { page.html = notes(st) + state({ title: 'Some answers are still missing', text: `The draft needs ${left.map(one => one.id).join(', ')}.`, action: `<a class="btn primary" href="#/vision/questions/${left[0].id}">Open the questions</a>` }); return page; }
      const block = st === 'Blocking problem', read = block || step === `read ${id}`, off = why(st), current = draftText ?? text;
      const blocked = off || (block ? 'Correct 1 blocking problem before saving.' : read ? USE : !read && !draftText ? (text ? 'Nothing has changed.' : 'Read the answer before saving.') : '');
      const checks = [...(block ? [['Blocking', id === 'D' ? '10.1, VOL-05, normal: the draft says 400, you typed 40. Correct it in the text, or run the prompt again.' : 'Section 7 is missing. Run the prompt again, or write the section into the text.']] : []), ['Warning', 'The text names "ChatGPT". Customers may read this document.'], ...(block ? [] : CHECKS[id]).map(t => ['Passed', t])];
      page.html = `${notes(st)}
        ${shown === 'Needs regeneration' ? '<div class="note bad"><div><b>This chunk needs regeneration.</b> The answer to Q09 changed after it was drafted. Its text stays until you save another one.</div></div>' : ''}
        ${before && !locked ? `<div class="note warn"><div><b>Chunk ${before[0]} is not validated yet.</b> If it changes, this chunk may need regeneration.</div><button class="quiet" id="anyway">Continue anyway</button></div>` : ''}
        ${off ? '' : promptCard('9,400', '<span class="tag">Compliance packs: no rule for the vision</span>' + calls.suggested(id, st)) + answerCard(read, id, st)}
        ${read ? `<section class="card"><h2>3. Check</h2><ul class="checks">${checks.map(([s, t]) => `<li>${badge(s)}<span>${esc(t)}</span></li>`).join('')}</ul></section>
        <section class="card"><h2>4. Questions that came back</h2><div class="field"><label for="c1">By when does the first version have to be ready?</label><textarea id="c1">31 March 2027</textarea><span class="hint">§5 Objectives. The recommended answer is filled in.</span></div>
          <fieldset class="plain"><legend>What happens with it</legend><label class="pick"><input type="radio" id="c1-use" name="c1w" value="use" checked><span>Use this answer</span></label><label class="pick"><input type="radio" id="c1-open" name="c1w" value="open"><span>Keep it as an open question, with this answer for now</span></label><label class="pick"><input type="radio" id="c1-out" name="c1w" value="out"><span>Leave it out</span></label></fieldset>
          <button id="again">Add my answers and ask again</button></section>` : ''}
        ${read || text ? `<section class="card"><h2>${read ? '5. ' : ''}Text</h2><div class="field"><label for="txt">Text of ${sections}</label><textarea id="txt" class="mono" style="min-height:220px" ${off ? 'readonly' : ''} aria-describedby="txth">${esc(current || `## ${sections.replace(/§(\d+).*/, '$1')}. ${name}\n…`)}</textarea><span class="hint" id="txth">Correct small things here. SIA checks the text again when you save.</span></div>${off ? '' : '<button id="checktext">Check the text</button>'}</section>` : ''}
        ${review.card({ doc: DOC, chunk: id, status: shown, why: off, unsaved: draftText })}
        ${saveBar({ rev: 'r0.3', locked, blocked })}`;
      return page;
    }
    function chunkEvents(v, id, st) {
      commonEvents(v);
      on(v, '#anyway', b => b.closest('.note').remove());
      promptEvents(v, id, () => { step = `read ${id}`; render(); toast('Answer read. 1 warning, nothing blocking.'); });
      on(v, '#again', () => { const w = v.querySelector('[name=c1w]:checked').value; if (w === 'use') known++; step = 'ready'; log('answered questions about what was missing'); render(); toast(w === 'use' ? 'Answer added. The prompt is new.' : 'No answer was added.'); });
      on(v, '#checktext', () => { step = `read ${id}`; render(); });
      const own = CHUNKS.find(x => x[0] === id); review.startCard(v, { doc: DOC, chunk: id, title: own[2], text: own[4], set: status => { own[3] = status; } });
      const t = v.querySelector('#txt'); if (t) t.oninput = () => { draftText = t.value; setDirty(true); canSave(); };
      /* A used answer that was not sent yet would be lost with the save */
      const canSave = () => {
        if (why(st) || st === 'Blocking problem') return;
        const toSend = v.querySelector('[name=c1w]:checked')?.value === 'use';
        v.querySelectorAll('[data-save]').forEach(b => { b.disabled = toSend; });
        v.querySelector('#why').textContent = toSend ? USE : 'Save updates r0.3. Save as revision keeps r0.3 and starts r0.4.';
      };
      on(v, '[name=c1w]', canSave);
      on(v, '[data-save]', b => {
        if (st === 'Save failed') return v.querySelector('[role=alert]').scrollIntoView({ block: 'center' });
        if (v.querySelector('[name=c1w]:checked')?.value === 'open') open.push({ id: `OQ-${String(open.length + 1).padStart(3, '0')}`, text: 'By when does the first version have to be ready?', from: `Chunk ${id}`, now: v.querySelector('#c1').value, blocks: '', owner: '', done: false });
        const c = CHUNKS.find(x => x[0] === id); c[3] = 'Draft'; c[4] = t.value; draftText = null; step = 'ready'; setDirty(false); runs.touch(); log(`saved Vision chunk ${id} in ${b.dataset.save}`);
        if (next(id)) location.hash = `#/vision/${next(id)}`; else location.hash = '#/vision';
        toast(`Chunk ${id} saved in ${b.dataset.save}. Not published yet.`);
      });
    }

    /* ---- What stage 1 gets ---- */
    function contextPage({ state: st }) {
      const page = { crumbs: crumbs('For the next stage'), title: 'For the next stage', intro: `Read from the saved vision, ${DOC} r0.3. It is never a copy, so it is always up to date.`, after: commonEvents };
      if (frame(page, st)) return page;
      if (isEmpty(st)) { page.html = state({ title: 'Nothing to pass on yet', text: 'Goals, users and features appear here once chunks B, C and E are saved.', action: '<a class="btn primary" href="#/vision">Back to the vision canvas</a>' }); return page; }
      const table = (title, head, body, from) => `<section class="card"><h2>${title} <span class="tag">${from}</span></h2>${body.length ? `<div class="scroll" tabindex="0" role="region" aria-label="${title}"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Not there yet. Chunk E has no text.</p>'}</section>`;
      page.html = `<div class="note warn"><div><b>Not everything is final.</b> Chunk B needs regeneration, and chunk E has no text yet.</div></div>
        ${table('Goals', ['Id', 'Goal', 'Target', 'Priority'], [['OBJ-01', 'A chunk is approved within a day', '1 day', 'Must'], ['OBJ-02', 'Every requirement has a test', '100%', 'Must']], 'Chunk B, needs regeneration')}
        ${table('Users', ['Id', 'User', 'Main goals', 'Devices'], [['PER-01', 'Business analyst', 'Draft requirements', 'Laptop'], ['PER-02', 'Reviewer', 'Check and approve', 'Phone, laptop']], 'Chunk C, draft')}
        ${table('Features', ['Id', 'Feature', 'Users', 'Goals', 'Priority', 'Phase'], [['FEAT-01', 'Draft in chunks', 'PER-01', 'OBJ-01', 'Must', 'First version'], ['FEAT-02', 'Check a draft', 'PER-01, PER-02', 'OBJ-01', 'Must', 'First version']], 'Chunk C, draft')}
        ${table('Volumes', ['Id', 'What', 'Normal', 'Busiest'], years().map(r => [r[0], r[1], r[3], r[4] || 'Not stated']), `Your answers, ${savedAs}`)}
        ${table('Technical givens', ['Id', 'Statement', 'Area'], [], 'Chunk E')}`;
      return page;
    }
    return { routes: [[/^\/vision$/, overview], [/^\/vision\/questions\/([\w-]+)$/, questionPage], [/^\/vision\/missing$/, missingPage], [/^\/vision\/context$/, contextPage], [/^\/vision\/([A-E])$/, chunkPage]] };
  };
})();
