/* Early ideas for pages that no capability has designed yet: the one story behind them, and the parts they share.
   All data is invented. An early page approves nothing. As soon as a capability has a page of its own, that one is shown.
   The figures are here once, so that every page, in SIA and later in RAM, says the same. */
(function () {
  'use strict';
  const { esc, badge, toast, dialog } = Shell;
  const MODULE = 'Project setup';

  /* ---- What people asked for, in stage 1 ---- */
  /* id, in everyday words, raised by, requirements that came from it */
  const WISHES = [
    ['EXP-001', 'I want to note an idea at once, even if I only have a name for it.', 'Rajesh V', ['NT-0012']],
    ['EXP-002', 'We work for several customers. Nothing may get mixed, and each one has its own costs.', 'Meera Shah', ['NT-0009', 'NT-0010', 'T-0001']],
    ['EXP-003', 'It should help me to find the right business area and the rules that apply.', 'Rajesh V', ['NT-0011', 'NT-0013']],
    ['EXP-004', 'I do not want to look for the same folders again and again.', 'Tom Berg', ['NT-0014', 'T-0002']],
    ['EXP-005', 'Nobody should start before we agreed on the idea.', 'Ravi Menon', ['NT-0015']],
    ['EXP-006', 'What is finished should leave my list, but not our records.', 'Ravi Menon', ['NT-0016', 'NT-0017']],
    ['EXP-007', 'When somebody asks, I have to show who approved what.', 'Priya Das', ['NT-0018', 'T-0003']],
    ['EXP-008', 'Some of our projects belong to two business areas.', 'Rajesh V', ['NT-0019']],
    ['EXP-009', 'I would like to hand out a project on one page.', 'Ravi Menon', ['NT-0020']]
  ];
  /* by: what names it in the BRD today, chunk: where. later: what names it in the approved BRD r0.4 */
  const NEEDS = [
    { id: 'NT-0009', text: 'One platform holds many projects, and each stays separate.', by: 'FR-PROJECT-02', chunk: 'B', journey: 'UJ-01' },
    { id: 'NT-0010', text: 'Each project names its customer, so that costs can be told apart.', by: '', chunk: '', journey: 'UJ-01' },
    { id: 'NT-0011', text: 'SIA suggests one business area, and a person decides.', by: 'FR-PROJECT-03', chunk: 'B', journey: 'UJ-01' },
    { id: 'NT-0012', text: 'An idea can be kept with only a title and a code.', by: 'FR-PROJECT-01', chunk: 'B', journey: 'UJ-01' },
    { id: 'NT-0013', text: 'SIA suggests the compliance packs that may apply, with the reason.', by: 'FR-PROJECT-04', chunk: 'B', journey: 'UJ-01' },
    { id: 'NT-0014', text: 'The folders of a project are chosen once.', by: 'FR-PROJECT-05', chunk: 'B', journey: 'UJ-01' },
    { id: 'NT-0015', text: 'Work starts only in an approved project.', by: 'FR-PROJECT-06', chunk: 'B', journey: 'UJ-01' },
    { id: 'NT-0016', text: 'A finished project can be archived. Its records stay.', by: 'FR-PROJECT-07', chunk: 'C', journey: 'UJ-02' },
    { id: 'NT-0017', text: 'An archived project can be brought back.', by: 'FR-PROJECT-08', chunk: 'C', journey: 'UJ-02' },
    { id: 'NT-0018', text: 'It is always known who approved or changed a project, and when.', by: '', chunk: '', journey: '' },
    { id: 'NT-0019', text: 'SIA suggests a business area and, where it fits, a second one. A person decides.', by: 'FR-PROJECT-03', chunk: 'B', journey: 'UJ-01', open: true, replaces: 'NT-0011' },
    { id: 'NT-0020', text: 'A project can be printed on one page.', by: '', chunk: '', journey: '', open: true, fresh: true }
  ];
  const TECHNICAL = [
    ['T-0001', 'Every record belongs to exactly one project.'],
    ['T-0002', 'Folders are on the server, inside the workspace.'],
    ['T-0003', 'Every change is recorded with person, role and time.']
  ];

  /* ---- The approved BRD r0.4: 10 functional requirements, 4 rules, 2 on quality. Everything after stage 2 uses these 16 ---- */
  /* id, text, comes from, function, story, tests, failed on 10 Mar, not run on 10 Mar */
  const BRD = [
    ['FR-PROJECT-01', 'Save an idea with only a title and a code', 'NT-0012', 'FN-01', 'ST-01', 2, 0, 0],
    ['FR-PROJECT-02', 'Keep many projects side by side, each separate', 'NT-0009', 'FN-01', 'ST-02', 2, 0, 0],
    ['FR-PROJECT-03', 'Suggest a business area and a second one', 'NT-0019', 'FN-02', 'ST-03', 2, 0, 0],
    ['FR-PROJECT-04', 'Suggest compliance packs with the reason', 'NT-0013', 'FN-02', 'ST-04', 2, 0, 0],
    ['FR-PROJECT-05', 'Choose and check the folders once', 'NT-0014', 'FN-03', 'ST-05', 3, 1, 0],
    ['FR-PROJECT-06', 'Work only in an approved project', 'NT-0015', 'FN-04', 'ST-06', 3, 0, 0],
    ['FR-PROJECT-07', 'Archive a project and keep its records', 'NT-0016', 'FN-05', 'ST-08', 2, 0, 0],
    ['FR-PROJECT-08', 'Bring an archived project back', 'NT-0017', 'FN-05', 'ST-08', 1, 0, 0],
    ['FR-PROJECT-09', 'Name the customer of a project', 'NT-0010', 'FN-01', 'ST-02', 1, 0, 0],
    ['FR-PROJECT-10', 'Show who approved or changed what, and when', 'NT-0018', 'FN-04', 'ST-07', 2, 0, 0],
    ['BR-PROJECT-01', 'The code has three to six letters and never changes', 'NT-0012', 'FN-01', 'ST-01', 2, 0, 0],
    ['BR-PROJECT-02', 'A suggestion is never taken over without a person', 'NT-0019', 'FN-02', 'ST-03', 1, 0, 0],
    ['BR-PROJECT-03', 'Sending back needs a comment', 'NT-0015', 'FN-04', 'ST-06', 1, 0, 0],
    ['BR-PROJECT-04', 'An archived project has no active run', 'NT-0016', 'FN-05', 'ST-08', 1, 0, 1],
    ['NFR-PROJECT-01', 'A page answers within one second', 'NT-0009', '', '', 1, 0, 1],
    ['NFR-PROJECT-02', 'Everything works with the keyboard', 'NT-0012', '', '', 2, 1, 0]
  ].map(([id, text, need, fn, story, tests, failed, waiting]) => ({ id, text, need, fn, story, tests, failed, waiting }));

  /* ---- Stage 3 ---- */
  /* status: on 20 Jan 2027 */
  const FUNCTIONS = [
    { id: 'FN-01', name: 'Create and save a project', status: 'Validated', entities: ['project', 'project_revision'], steps: ['The person enters a title. SIA suggests a code.', 'SIA checks that nobody uses the title or the code.', 'SIA saves the draft and writes an entry to the activity log.'], fails: 'The title or the code is already used: SIA says which project has it, and saves nothing.' },
    { id: 'FN-02', name: 'Suggest business areas and packs', status: 'Validated', entities: ['project_choice'], steps: ['SIA compares title and description with the words of the library.', 'It shows up to two areas and the packs that may apply, each with its reason.', 'The person keeps or removes each one.'], fails: 'No word fits: SIA says so, and the person chooses from the list.' },
    { id: 'FN-03', name: 'Choose and check the folders', status: 'Validated', entities: ['project_revision'], steps: ['SIA fills in the folders from customer and title.', 'The person keeps them, or chooses others inside the workspace.', 'SIA checks that both exist or can be made, and that no other project uses them.'], fails: 'Another project uses the folder: SIA names the problem, and the project cannot be sent for approval.' },
    { id: 'FN-04', name: 'Approve a project and keep its history', status: 'In review', entities: ['project_approval'], steps: ['The project admin sends the complete draft for approval.', 'A platform admin approves it, or sends it back with a comment.', 'RAM gets the new list of projects.'], fails: 'Somebody changed the draft meanwhile: nothing is approved, and the page shows the newest draft.' },
    { id: 'FN-05', name: 'Archive and restore a project', status: 'Not started', entities: ['project', 'project_approval'], steps: ['The project admin archives the project and confirms it.', 'SIA deactivates its run and takes the project out of the list.', 'Restoring brings the project back. Its run stays inactive.'], fails: 'The project is in review: SIA asks to take it back first.' }
  ];
  /* method, address, what it does, function, story */
  const CALLS = [
    ['GET', '/projects', 'The projects this person may see', 'FN-01', 'ST-02'], ['POST', '/projects', 'Save a new project as a draft', 'FN-01', 'ST-01'], ['PUT', '/projects/{code}', 'Save the whole form', 'FN-01', 'ST-01'],
    ['POST', '/project-suggestions', 'Areas and packs that fit, saves nothing', 'FN-02', 'ST-03'],
    ['GET', '/folders', 'Folders inside the workspace', 'FN-03', 'ST-05'], ['POST', '/folder-checks', 'Check both folders', 'FN-03', 'ST-05'],
    ['POST', '/projects/{code}/send', 'Send for approval', 'FN-04', 'ST-06'], ['POST', '/projects/{code}/approve', 'Approve', 'FN-04', 'ST-06'], ['POST', '/projects/{code}/send-back', 'Send back with a comment', 'FN-04', 'ST-06'],
    ['POST', '/projects/{code}/archive', 'Archive and deactivate its run', 'FN-05', 'ST-08'], ['POST', '/projects/{code}/restore', 'Bring it back', 'FN-05', 'ST-08']
  ];

  /* ---- Stages 4 to 6 ---- */
  const EPICS = [['EP-01', 'Set up a project'], ['EP-02', 'Agree on a project'], ['EP-03', 'Finish a project']];
  const STORIES = [
    { id: 'ST-01', epic: 'EP-01', name: 'Save an idea', want: 'As a project admin I save an idea with only a title and a code, so that it is not lost.', size: 'Small', merged: '2 Feb 2027', accept: ['A title and a code are enough to save.', 'A code that is already used is refused, with the name of the other project.', 'After the first save the code cannot be changed.'] },
    { id: 'ST-02', epic: 'EP-01', name: 'Keep projects apart', want: 'As a project admin I name the customer and see my projects in one list, so that nothing gets mixed.', size: 'Small', merged: '4 Feb 2027', accept: ['The list shows only projects in which I have a role.', 'The customer is on the project and in its usage.'] },
    { id: 'ST-03', epic: 'EP-01', name: 'Suggest business areas', want: 'As a project admin I get up to two suggested areas, so that I do not have to know the list.', size: 'Medium', merged: '9 Feb 2027', accept: ['Each suggestion says why.', 'Nothing changes before I accept it.'] },
    { id: 'ST-04', epic: 'EP-01', name: 'Suggest compliance packs', want: 'As a project admin I see which packs may apply, so that rules are known from the start.', size: 'Medium', merged: '11 Feb 2027', accept: ['Personal data in India suggests DPDP.', 'A pack that I removed is not suggested again.'] },
    { id: 'ST-05', epic: 'EP-01', name: 'Choose and check the folders', want: 'As a project admin I choose the folders once, so that the whole team uses the same ones.', size: 'Medium', merged: '', accept: ['Both folders are filled in from customer and title.', 'A folder outside the workspace is refused.', 'A folder of another project is refused.'] },
    { id: 'ST-06', epic: 'EP-02', name: 'Approve or send back', want: 'As a platform admin I approve a project or send it back, so that work starts only after an agreement.', size: 'Medium', merged: '', accept: ['Only a complete draft can be sent.', 'Sending back without a comment is refused.', 'No run can start before the approval.'] },
    { id: 'ST-07', epic: 'EP-02', name: 'Show the history', want: 'As a compliance owner I see who approved or changed what, so that I can answer for it.', size: 'Small', merged: '', accept: ['Every change has person, role and time.', 'Nobody can change or delete an entry.'] },
    { id: 'ST-08', epic: 'EP-03', name: 'Archive and restore', want: 'As a project admin I archive a finished project, so that my list stays short and the records stay.', size: 'Medium', merged: '', accept: ['An archived project has no active run.', 'A restored project returns to its earlier status.'] }
  ];
  const DEFECTS = [
    { id: 'DEF-001', text: 'The code could be changed after the first save.', brd: 'BR-PROJECT-01', story: 'ST-01', severity: 'Medium', found: '2 Mar 2027', closed: '4 Mar 2027' },
    { id: 'DEF-002', text: 'The folder of another project was accepted when it was written in capital letters.', brd: 'FR-PROJECT-05', story: 'ST-05', severity: 'High', found: '5 Mar 2027', closed: '12 Mar 2027' },
    { id: 'DEF-003', text: 'After archiving, the keyboard starts again at the top of the page.', brd: 'NFR-PROJECT-02', story: 'ST-08', severity: 'Low', found: '8 Mar 2027', closed: '1 Apr 2027' }
  ];

  /* ---- The order of the pages, for "Back" and "Next" ---- */
  const PATH = [['/vision', 'Vision canvas'], ['/expectations', 'Expectations'], ['/journeys', 'Journeys and screens'], ['/brd', 'BRD'], ['/review', 'Section review'], ['/architecture', 'Architecture'], ['/principles', 'Principles and patterns'], ['/adr', 'ADRs'], ['/standards', 'Standards'], ['/solution', 'Solution design'], ['/data-model', 'Data model'], ['/contracts', 'API and event contracts'], ['/planning', 'Epics and stories'], ['/build', 'Stories in build'], ['/testing', 'Tests and defects'], ['/release', 'Release checklist'], ['/go-live', 'Go-live checklist'], ['/changes', 'Change requests'], ['/runs', 'Runs']];
  const DAY = { 3: '20 Jan 2027', 4: '29 Jan 2027', 5: '12 Feb 2027', 6: '10 Mar 2027', 7: '24 Mar 2027', 8: '8 Apr 2027' };

  /* ---- Parts. Cells and bodies are trusted markup, written here. What a person types goes through esc ---- */
  const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
  const length = c => Array.isArray(c) ? 0 : String(c).replace(/<[^>]+>/g, '').length;
  /* The column with the longest text keeps a width that can be read on a phone. The table scrolls instead */
  const table = (label, head, rows) => {
    const most = head.map((h, k) => Math.max(0, ...rows.map(r => length(r[k])))), wide = Math.max(...most) > 24 ? most.indexOf(Math.max(...most)) : -1;
    const cell = (c, k) => Array.isArray(c) ? `<td class="${c[0]}">${c[1]}</td>` : `<td ${k === wide ? 'class="what"' : ''}>${c}</td>`;
    return `<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table class="log"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const card = (title, body, id = '') => `<section class="card" ${id ? `id="${id}"` : ''}><h2>${title}</h2>${body}</section>`;
  const tile = (label, value, line) => `<div class="kpi"><div class="l">${label}</div><div class="v num">${value}</div><div class="d">${line}</div></div>`;
  const tiles = list => `<div class="kpis">${list.map(t => tile(...t)).join('')}</div>`;
  const id = (text, href) => ['mono', href ? `<a href="${href}">${text}</a>` : text];
  const line = text => ['oneline', text];
  const checks = list => `<ul class="checks">${list.map(([s, t]) => `<li>${badge(s)}<span>${t}</span></li>`).join('')}</ul>`;
  const list = items => `<ul class="list">${items.map(i => `<li>${i}</li>`).join('')}</ul>`;
  const chunks = items => `<div class="chunks">${items.map(([name, text, status, href]) => `<${href ? `a href="${href}"` : 'div'} class="chunk"><b>${name}</b><span class="small muted">${text}</span>${badge(status)}</${href ? 'a' : 'div'}>`).join('')}</div>`;
  const gap = '<p style="margin-top:12px"></p>';
  const small = text => `<p class="small muted" style="margin-top:12px">${text}</p>`;
  const wrong = (d, field, text) => { const i = d.querySelector(`#${field}`), h = d.querySelector(`#${field}h`); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = text; i.focus(); return false; };

  /* ---- Pages register here. An app starts them with what they need from it ---- */
  const pages = {};
  const add = (address, page) => { pages[address] = page; };
  const app = {}; /* { runs, activity, render, ram } */
  const start = given => { Object.assign(app, given); return { page, waiting, statusOf, deeper: /^\/(?:brd|adr|solution|planning|changes)\/[\w-]+$/ }; };

  /* The BRD of the active run, as the run page shows it. So both always say the same */
  const chunkOf = name => app.runs.active()?.docs.find(d => d[1] === 'SIARAM-BRD-PROJECT')?.[3].find(c => c[0] === name);
  const START = { A: 'In review', B: 'Draft', C: 'Needs regeneration', D: 'Not started' };
  const statusOf = name => chunkOf(name)?.[2] || START[name];
  const setStatus = (name, status) => { const c = chunkOf(name); if (c) c[2] = status; START[name] = status; };

  /* What waits for a person: the roles that have not reviewed chunk A yet, and the requirements to confirm */
  const due = ['Product owner', 'Business analyst'];
  const waiting = () => (statusOf('A') === 'In review' ? due.length : 0) + NEEDS.filter(n => n.open).length;

  /* An entry made on a page that looks ahead has the day of that page */
  const on = n => DAY[n] ? { at: `${DAY[n]}, 10:30` } : {};

  function decide(stage) {
    dialog({
      title: 'Record a decision or a risk', confirm: 'Record',
      body: `<fieldset class="plain" style="margin-bottom:12px"><legend>What is it?</legend><div class="row"><label><input type="radio" name="kind" value="decision" checked> Decision</label><label><input type="radio" name="kind" value="risk"> Risk</label></div></fieldset>
        <div class="field"><label for="what">In one or two sentences</label><textarea id="what" name="what" aria-describedby="whath"></textarea><span class="hint" id="whath">For a decision also the reason. For a risk also what could be done.</span></div>`,
      onConfirm: (f, d) => {
        const text = f.get('what').trim();
        if (!text) return wrong(d, 'what', 'Write it down before recording it.');
        app.activity.add(`recorded a ${f.get('kind')}: "${text}"`, { ...on(stage[0]), kind: stage, run: app.runs.active()?.id }); app.runs.touch();
        toast(`${f.get('kind') === 'risk' ? 'Risk' : 'Decision'} recorded. RAM shows it after the next publish.`);
      }
    });
  }

  /* given: { path }. stage: [number, name] or nothing for a page that belongs to no stage. Gives nothing when there is no early page */
  function page({ path }, stage) {
    const [, base, sub] = path.split('/'), make = pages[`/${base}`], hit = make?.(sub);
    if (!hit) return null;
    const at = PATH.findIndex(p => p[0] === `/${base}`), [before, after] = [PATH[at - 1], PATH[at + 1]], day = stage && DAY[stage[0]], area = stage ? `${stage[0]} ${stage[1]}` : 'Work', label = PATH[at][1];
    return {
      title: hit.title || label,
      crumbs: sub ? [area, [label, `#/${base}`], hit.crumb || sub] : [area, label],
      intro: `<span class="row"><span class="tag" title="A first idea to talk about. Nothing here is approved."><span aria-hidden="true">☺ </span>Early idea</span><span>${hit.intro}</span></span>`,
      actions: `${hit.actions || ''}${stage ? '<button id="decide">Record a decision or risk</button>' : ''}`,
      html: `${day ? `<div class="note"><div><b>Looks ahead to ${day}.</b> Today, 26 Dec 2026, stage ${stage[0]} has not started. This is how the page could look then.</div></div>` : ''}${hit.html}
        <nav class="row noprint" aria-label="Pages in order" style="margin-top:24px"><a class="btn" href="#${before[0]}">Back: ${before[1]}</a><a class="btn" href="#${after[0]}">Next: ${after[1]}</a></nav>`,
      after: v => { const b = v.querySelector('#decide'); if (b) b.onclick = () => decide(area); hit.after?.(v); }
    };
  }

  window.Early = { MODULE, WISHES, NEEDS, TECHNICAL, BRD, FUNCTIONS, CALLS, EPICS, STORIES, DEFECTS, DAY, due, sum, table, card, tiles, id, line, checks, list, chunks, small, gap, wrong, on, add, app, start, statusOf, setStatus, waiting, esc };
})();
