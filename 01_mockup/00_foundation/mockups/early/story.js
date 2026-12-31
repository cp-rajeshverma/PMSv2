/* Early ideas for pages that no capability has designed yet: the one story behind them, and the parts they share.
   All data is invented. An early page approves nothing. As soon as a capability has a page of its own, that one is shown.
   The figures are here once, so that every page, in SIA and in RAM, says the same. */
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

  /* ---- Stages 3, 5, 7 and 8: what SIA and RAM both show ---- */
  const ADRS = [
    { id: 'ADR-001', name: 'Use the database inside Node.js', status: 'Approved', on: '8 Jan 2027', why: 'SIA needs a database on one server. Few people will look after it.', options: [['The database inside Node.js', 'Nothing to install', 'Still young'], ['A database server', 'Known by many', 'One more program to run and to protect']], choice: 'The database inside Node.js.', then: ['One server for each application is enough.', 'If many more people come, the database is replaced in one place.'] },
    { id: 'ADR-002', name: 'Keep the text of documents in the database', status: 'Approved', on: '8 Jan 2027', why: 'The word "Validated" is worth something only when it is certain which text it belongs to.', options: [['Text in the database, files as copies', 'A save is complete or not done', 'A changed file has no effect'], ['Text in files', 'Any program can change it', 'Text and status can differ']], choice: 'Text in the database, files as copies.', then: ['SIA writes a copy into the folder of the project.', 'A text that was written by hand is registered as a draft.'] },
    { id: 'ADR-003', name: 'SIA and RAM exchange numbered files', status: 'Approved', on: '12 Jan 2027', why: 'SIA and RAM have to work when the other one is stopped.', options: [['Numbered files in one folder', 'No side waits for the other', 'Seconds, not at once'], ['One asks the other over the network', 'At once', 'Fails when the other is stopped']], choice: 'Numbered files in one folder.', then: ['RAM shows a publish after a few seconds.', 'The decisions of RAM come back to SIA in the same way.'] },
    { id: 'ADR-004', name: 'One database for all projects', status: 'Approved', on: '14 Jan 2027', why: '50 projects of several customers are expected.', options: [['One database', 'Simple to run and to back up', 'Every question has to name the project'], ['One database for each project', 'Separate by nature', '50 databases to look after']], choice: 'One database. A customer who asks gets an installation of its own.', then: ['Every record belongs to exactly one project.', 'A test proves that no project sees another.'] },
    { id: 'ADR-005', name: 'Mark a project as archived, never delete it', status: 'In review', on: '19 Jan 2027', why: 'A finished project has to leave the list, and its records have to stay.', options: [['Mark it', 'Can be brought back', 'The database grows'], ['Move it into an archive file', 'The database stays small', 'Bringing it back takes work']], choice: 'Proposed: mark it.', then: ['The title and the code stay taken.', 'How long records are kept has to be decided by the compliance owner.'] }
  ];
  const BUILD_STEPS = ['Failing test', 'Code', 'All tests pass', 'Review', 'Merged'];
  /* How many steps a story has done on 12 Feb 2027. 5: merged */
  const far = s => s.merged ? 5 : s.id === 'ST-05' ? 1 : 0;
  /* On 24 Mar 2027 only DEF-003 is open, and one test fails because of it */
  const TESTS = BRD.reduce((n, x) => n + x.tests, 0), LOW = DEFECTS.find(d => d.id === 'DEF-003');
  const CHECKLIST = [
    ['Passed', `All ${STORIES.length} stories are merged`, '19 Feb 2027', 'Tom Berg, dev lead', '#/build'],
    ['Warning', `${TESTS - 1} of ${TESTS} tests pass. The other one belongs to ${LOW.id}, which is low`, '23 Mar 2027', 'Tom Berg, on behalf of QA', '#/testing'],
    ['Passed', 'No open defect is high or medium', '12 Mar 2027', 'Tom Berg, on behalf of QA', '#/testing'],
    ['Passed', 'Users tried it and agree', '18 Mar 2027', 'Ravi Menon, product owner', ''],
    ['Passed', 'The rules of DPDP are met', '16 Mar 2027', 'Priya Das, data protection officer. Entered by Rajesh V', '#/data-model'],
    ['Passed', 'A backup was brought back in a trial', '17 Mar 2027', 'Tom Berg, dev lead', ''],
    ['Passed', 'The way back to the earlier state was tried', '17 Mar 2027', 'Tom Berg, dev lead', ''],
    ['Passed', 'The installation was tried on a test server', '19 Mar 2027', 'Tom Berg, dev lead', ''],
    ['Passed', 'What is new is written down for users', '22 Mar 2027', 'Rajesh V, business analyst', ''],
    ['Passed', 'It is clear who helps in the first two weeks', '22 Mar 2027', 'Rajesh V, project admin', '#/go-live']
  ];
  /* date, what, by, result, solved */
  const REPORTED = [
    ['30 Mar 2027', 'The list does not say who sent a project for approval', 'Meera Shah', 'Solved with <a href="#/changes/CR-001">CR-001</a>', 1],
    ['30 Mar 2027', 'The invitation email was in the spam folder', 'A new user', 'Solved: the sender is known to the mail server now', 1],
    ['31 Mar 2027', 'After archiving, the keyboard starts at the top', 'Tom Berg', 'Solved: DEF-003 was corrected on 1 Apr 2027', 1],
    ['2 Apr 2027', 'It is not clear what "None of these" means for data', 'Rajesh V', 'Solved: one sentence was added to the page', 1],
    ['7 Apr 2027', 'No pack for rules on artificial intelligence', 'Priya Das', 'Open: it became <a href="#/changes/CR-003">CR-003</a>', 0]
  ];
  const CHANGE_STEPS = [
    ['Take in and sort', 'What is wanted, by whom, how urgent', ''], ['Look at the effect, then decide', 'What changes, what it costs, yes or no', ''], ['Change the screens', 'Only what is different', '#/journeys'], ['Change the BRD', 'Only what is different', '#/brd'], ['Change the design', 'Only what is different', '#/solution'],
    ['Plan', 'Stories for the change', '#/planning'], ['Build', 'Failing test first', '#/build'], ['Test', 'The change, and everything before it again', '#/testing'], ['Release', 'The same checklist', '#/release'], ['Close', 'All documents say what is true now', '']
  ];
  /* at: the step it is in. 11: all are done */
  const CHANGES = [
    { id: 'CR-001', name: 'Show who sent a project for approval', by: 'Meera Shah, platform admin', on: '30 Mar 2027', size: 'Small', at: 11, effect: ['1 screen: list of projects', '1 BRD item: FR-PROJECT-10', '1 story, 2 tests'], said: 'Yes. Ravi Menon, product owner, on 31 Mar 2027. Closed on 7 Apr 2027.' },
    { id: 'CR-002', name: 'Print a project on one page', by: 'Ravi Menon, product owner', on: '31 Mar 2027', size: 'Medium', at: 3, effect: ['1 new screen: print view', '1 new BRD item, from NT-0020', '1 new function, about 2 stories'], said: 'Yes, for release 1.1. Ravi Menon, product owner, on 6 Apr 2027.' },
    { id: 'CR-003', name: 'Suggest a pack for rules on artificial intelligence', by: 'Priya Das, data protection officer, entered by Rajesh V', on: '7 Apr 2027', size: 'Not known yet', at: 1, effect: ['Not looked at yet'], said: 'Not decided yet.' }
  ];

  /* ---- The order of the pages, for "Back" and "Next" ---- */
  const PATH = [['/vision', 'Vision canvas'], ['/expectations', 'Expectations'], ['/journeys', 'Journeys and screens'], ['/brd', 'BRD'], ['/review', 'Section review'], ['/architecture', 'Architecture'], ['/principles', 'Principles and patterns'], ['/adr', 'ADRs'], ['/standards', 'Standards'], ['/solution', 'Solution design'], ['/data-model', 'Data model'], ['/contracts', 'API and event contracts'], ['/planning', 'Epics and stories'], ['/build', 'Stories in build'], ['/testing', 'Tests and defects'], ['/release', 'Release checklist'], ['/go-live', 'Go-live checklist'], ['/changes', 'Change requests'], ['/runs', 'Runs']];
  /* The matching page of RAM. Planning, build and change requests have a link of their own in the text */
  const IN_RAM = { '/expectations': '/stage/1', '/journeys': '/artifacts/SIARAM-UXJ-PROJECT', '/brd': '/gaps', '/review': '/runs', '/architecture': '/stage/3', '/principles': '/stage/3', '/adr': '/decisions', '/standards': '/stage/3', '/solution': '/stage/3', '/data-model': '/stage/3', '/contracts': '/stage/3', '/testing': '/stage/6', '/release': '/stage/7', '/go-live': '/stage/8' };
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
      actions: `${hit.actions || ''}${app.ram.url && IN_RAM[`/${base}`] ? `<a class="btn" href="${app.ram.url}#${IN_RAM[`/${base}`]}">Open in RAM</a>` : ''}${stage ? '<button id="decide">Record a decision or risk</button>' : ''}`,
      html: `${day ? `<div class="note"><div><b>Looks ahead to ${day}.</b> Today, 26 Dec 2026, stage ${stage[0]} has not started. This is how the page could look then.</div></div>` : ''}${hit.html}
        <nav class="row noprint" aria-label="Pages in order" style="margin-top:24px"><a class="btn" href="#${before[0]}">Back: ${before[1]}</a><a class="btn" href="#${after[0]}">Next: ${after[1]}</a></nav>`,
      after: v => { const b = v.querySelector('#decide'); if (b) b.onclick = () => decide(area); hit.after?.(v); }
    };
  }

  /* ==== RAM: what SIA published on 24 Dec 2026, 18:30. SIA itself is two days further ==== */
  const PUBLISHED = '24 Dec 2026, 18:30';
  const MODULES = ['Project setup', 'Signing in and roles', 'Whole application'];
  /* code, name, type, module, stage, status, revision, approved or changed on, who, page in SIA, what it is made from, versions, where the score comes from */
  const ARTIFACTS = [
    { id: 'SIARAM-PROFILE', name: 'Project profile', type: 'Profile', module: MODULES[2], stage: 0, status: 'Approved', rev: 'r0.2', on: '30 Nov 2026', by: 'Meera Shah, platform admin', sia: '#/setup/SIARAM', from: [], versions: [['r0.2', '22 Dec 2026', 'The pack ISO 27001 was added. A later change needs no new approval'], ['r0.1', '30 Nov 2026', 'Approved by Meera Shah, platform admin']] },
    { id: 'SIARAM-VISION-001', name: 'Vision', type: 'Vision', module: MODULES[2], stage: 0, status: 'Approved', rev: 'r0.4', on: '19 Dec 2026', by: 'Ravi Menon, product owner', sia: '#/runs/RUN-003/read/SIARAM-VISION-001', from: ['SIARAM-PROFILE'], versions: [['r0.4', '19 Dec 2026', 'RUN-003. All 5 chunks validated'], ['r0.3', '12 Dec 2026', 'RUN-002. All 5 chunks validated'], ['r0.1', '3 Dec 2026', 'RUN-001. 2 of 5 chunks validated']] },
    { id: 'SIARAM-UXJ-PROJECT', name: 'Journeys and screens', type: 'Journeys', module: MODULES[0], stage: 1, status: 'Approved', rev: 'r0.2', on: '24 Dec 2026', by: 'Ravi Menon, product owner', sia: '#/journeys', from: ['SIARAM-VISION-001'], versions: [['r0.2', '24 Dec 2026', 'RUN-003. Both journeys validated'], ['r0.1', '11 Dec 2026', 'RUN-002. 1 journey in review, 1 draft']] },
    ...[['01', 'List of projects'], ['02', 'Setup of one project'], ['03', 'Archive a project']].map(([n, name]) => ({ id: `SCR-PROJECT-${n}`, name: `Mockup: ${name}`, type: 'Mockup', module: MODULES[0], stage: 1, status: 'Approved', rev: 'r0.1', on: '24 Dec 2026', by: 'Ravi Menon, product owner', sia: '#/journeys', from: ['SIARAM-UXJ-PROJECT'], versions: [['r0.1', '24 Dec 2026', 'Approved together with the journeys']] })),
    { id: 'SIARAM-BRD-PROJECT', name: 'BRD for Project setup', type: 'BRD', module: MODULES[0], stage: 2, status: 'Draft', rev: 'r0.3', on: '24 Dec 2026', by: 'Rajesh V, business analyst', sia: '#/brd', from: ['SIARAM-UXJ-PROJECT', 'SCR-PROJECT-01', 'SCR-PROJECT-02', 'SCR-PROJECT-03'], versions: [['r0.3', '24 Dec 2026', 'Chunks A and C in review, chunk B a draft'], ['r0.2', '23 Dec 2026', 'Chunk A corrected and sent for review'], ['r0.1', '22 Dec 2026', 'First draft of chunk A']] },
    { id: 'SIARAM-BRD-ACCESS', name: 'BRD for Signing in and roles', type: 'BRD', module: MODULES[1], stage: 2, status: 'Not started', rev: '', on: '', by: '', sia: '#/brd', from: ['SIARAM-VISION-001'], versions: [] },
    { id: 'SIARAM-BRD-APP', name: 'BRD for the whole application', type: 'BRD', module: MODULES[2], stage: 2, status: 'Not started', rev: '', on: '', by: '', sia: '#/brd', from: ['SIARAM-VISION-001'], versions: [] }
  ];
  const approvedIn = module => { const all = ARTIFACTS.filter(a => !module || a.module === module); return [all.filter(a => a.status === 'Approved').length, all.length]; };

  /* The run as it was published. In SIA chunk C was sent back one day later */
  const RUN = { id: 'RUN-003', purpose: 'BRD with one use case per chunk', started: '18 Dec 2026', docs: [
    ['Vision', 'SIARAM-VISION-001', 'r0.4', ['A', 'B', 'C', 'D', 'E'].map((c, i) => [c, ['§1–§4', '§5–§7', '§8–§9', '§10', '§11–§16'][i], 'Validated'])],
    ['Journeys and screens', 'SIARAM-UXJ-PROJECT', 'r0.2', [['UJ-01', 'Set up a project', 'Validated'], ['UJ-02', 'Archive a project', 'Validated']]],
    ['BRD', 'SIARAM-BRD-PROJECT', 'r0.3', [['A', '§1–§6', 'In review'], ['B', '§7 Set up a project', 'Draft'], ['C', '§7 Archive a project', 'In review'], ['D', '§8–§17', 'Not started']]]
  ] };
  const CHUNKS = RUN.docs.flatMap(d => d[3]);
  /* role, person, what waits */
  const PENDING = [['Product owner', 'Ravi Menon', ['BRD chunk A', 'Confirm NT-0020']], ['Business analyst', 'Rajesh V', ['BRD chunk A', 'Confirm NT-0019, as the person who asked']], ['Dev lead', 'Tom Berg', ['BRD chunk C']]];

  /* question, from, used for now, who answers, blocks, day. The ones that block work soonest come first */
  const QUESTIONS = [
    ['May a project have a second business area?', 'Expectations', 'Yes, at most one', 'Rajesh V', 'BRD chunk B, 29 Dec 2026'],
    ['Is the go or no-go for a release recorded in SIA or in RAM?', 'Vision', 'In SIA', 'No owner yet', 'Stage 3, 5 Jan 2027'],
    ['How long are usage records kept?', 'Journeys and screens', 'Five years', 'Priya Das', 'Data model, 12 Jan 2027'],
    ['Is one server enough?', 'Vision', 'Yes, for 50 people', 'Tom Berg', 'Architecture, 18 Jan 2027'],
    ['How long is the name of a person kept who left?', 'Vision', 'No answer yet', 'Priya Das', 'Data model, 20 Jan 2027'],
    ['Who helps users in the first two weeks?', 'Vision', 'The project team', 'Rajesh V', 'Release checklist, 22 Mar 2027'],
    ['Can a project be printed on one page?', 'Expectations', 'Not in the first release', 'Ravi Menon', '']
  ];
  const ANSWERED = [['How many letters may a project code have?', 'BRD for Project setup', 'Three to six', 'Rajesh V, 23 Dec 2026', 'DEC-014']];

  /* id, what, kind, how bad, between, owner, due, status */
  const ITEMS = [
    { id: 'OI-006', text: 'Two confirmed requirements are not covered by the BRD: NT-0010 and NT-0018.', kind: 'Missing', severity: 'High', between: ['SIARAM-UXJ-PROJECT', 'SIARAM-BRD-PROJECT'], owner: 'Rajesh V', due: '29 Dec 2026', open: 1 },
    { id: 'OI-005', text: 'The rule BR-PROJECT-04 is written down, but no requirement uses it.', kind: 'Does not fit', severity: 'Medium', between: ['SIARAM-BRD-PROJECT'], owner: 'Rajesh V', due: '4 Jan 2027', open: 1 },
    { id: 'OI-004', text: 'The BRD changed after it was scored. The score is out of date.', kind: 'Out of date', severity: 'Medium', between: ['SIARAM-BRD-PROJECT'], owner: 'Ravi Menon', due: '4 Jan 2027', open: 1 },
    { id: 'OI-003', text: 'NT-0018 is in no journey. It happens in the background.', kind: 'Missing', severity: 'Low', between: ['SIARAM-UXJ-PROJECT'], owner: 'Ravi Menon', due: '4 Jan 2027', open: 1 },
    { id: 'OI-002', text: 'The journeys had too many steps.', kind: 'Unclear', severity: 'Medium', between: ['SIARAM-UXJ-PROJECT'], owner: 'Ravi Menon', due: '21 Dec 2026', open: 0, closed: '21 Dec 2026' },
    { id: 'OI-001', text: 'The vision named only 10 projects. It has to say how many are really expected.', kind: 'Missing', severity: 'High', between: ['SIARAM-VISION-001'], owner: 'Rajesh V', due: '19 Dec 2026', open: 0, closed: '19 Dec 2026' }
  ];
  /* day, what, artifact, who, result, comment */
  const REVIEWS = [
    ['24 Dec 2026', 'Journey UJ-02', 'SIARAM-UXJ-PROJECT', 'Ravi Menon, product owner', 'Validated', ''], ['24 Dec 2026', 'Journey UJ-01', 'SIARAM-UXJ-PROJECT', 'Ravi Menon, product owner', 'Validated', ''],
    ['19 Dec 2026', 'Vision, chunks A to E', 'SIARAM-VISION-001', 'Ravi Menon, product owner', 'Validated', ''], ['15 Dec 2026', 'Stage 1, exit gate', '', 'Ravi Menon, product owner', 'Go', 'Two journeys are enough to begin. Both are written again in the next run.'], ['4 Dec 2026', 'Stage 0, exit gate', '', 'Ravi Menon, product owner', 'Go', 'The idea is clear enough. Volumes and risks follow in the next run.'],
    ['30 Nov 2026', 'Project profile', 'SIARAM-PROFILE', 'Meera Shah, platform admin', 'Approved', '']
  ];

  /* id, decision, area, stage, day, who, artifact it is written in */
  const DECISIONS = [
    ['DEC-014', 'A project code has three to six letters', 'Requirements', 2, '23 Dec 2026', 'Rajesh V', 'SIARAM-BRD-PROJECT'], ['DEC-013', 'Each BRD chunk covers one use case', 'Way of working', 2, '18 Dec 2026', 'Rajesh V', 'SIARAM-BRD-PROJECT'],
    ['DEC-012', 'The BRD follows the template r0.4', 'Way of working', 2, '15 Dec 2026', 'Meera Shah', 'SIARAM-BRD-PROJECT'], ['DEC-011', 'Archiving gets a journey of its own', 'Experience', 1, '11 Dec 2026', 'Ravi Menon', 'SIARAM-UXJ-PROJECT'],
    ['DEC-010', 'Tom Berg reviews as architect and as dev lead', 'Way of working', 1, '11 Dec 2026', 'Rajesh V', 'SIARAM-PROFILE'], ['DEC-009', 'A phone is for reading and short actions', 'Experience', 1, '10 Dec 2026', 'Ravi Menon', 'SIARAM-UXJ-PROJECT'],
    ['DEC-008', 'A journey has as few steps as possible', 'Experience', 1, '9 Dec 2026', 'Ravi Menon', 'SIARAM-UXJ-PROJECT'], ['DEC-007', 'SIA and RAM are installed separately', 'Scope', 1, '7 Dec 2026', 'Tom Berg', 'SIARAM-VISION-001'],
    ['DEC-006', 'Volumes and risks are written in the next run', 'Scope', 0, '4 Dec 2026', 'Ravi Menon', 'SIARAM-VISION-001'], ['DEC-005', 'Every requirement needs a test', 'Quality', 0, '3 Dec 2026', 'Ravi Menon', 'SIARAM-VISION-001'],
    ['DEC-004', 'The first function is Project setup', 'Scope', 0, '1 Dec 2026', 'Ravi Menon', 'SIARAM-VISION-001'], ['DEC-003', 'The rules of DPDP apply, because names of people are kept', 'Compliance', 0, '30 Nov 2026', 'Priya Das, entered by Rajesh V', 'SIARAM-PROFILE'],
    ['DEC-002', 'One person can have more than one role', 'Way of working', 0, '30 Nov 2026', 'Meera Shah', 'SIARAM-PROFILE'], ['DEC-001', 'The project has the code SIARAM', 'Scope', 0, '28 Nov 2026', 'Rajesh V', 'SIARAM-PROFILE']
  ].map(([id, text, area, stage, on, by, doc]) => ({ id, text, area, stage, on, by, doc }));

  /* likelihood and impact: Low, Medium, High */
  const RISKS = [
    { id: 'RISK-01', text: 'An answer looks right but is not.', chance: 'Medium', impact: 'High', owner: 'Tom Berg', then: 'Nothing counts before a person has read it.', since: '19 Dec 2026', open: 1 },
    { id: 'RISK-02', text: 'Stage 3 starts late, because two requirements are not covered yet.', chance: 'Medium', impact: 'Medium', owner: 'Rajesh V', then: 'Both are added to the BRD by 29 Dec 2026.', since: '24 Dec 2026', open: 1 },
    { id: 'RISK-03', text: 'One person has several review roles and overlooks something.', chance: 'Medium', impact: 'Medium', owner: 'Rajesh V', then: 'A second role reads every chunk.', since: '11 Dec 2026', open: 1 },
    { id: 'RISK-04', text: 'Names of people are kept longer than allowed.', chance: 'Low', impact: 'High', owner: 'Priya Das', then: 'The time is decided before the data model.', since: '19 Dec 2026', open: 1 },
    { id: 'RISK-05', text: 'The drafts cost more than planned.', chance: 'Medium', impact: 'Low', owner: 'Rajesh V', then: 'The use is looked at every week.', since: '19 Dec 2026', open: 1 },
    { id: 'RISK-06', text: 'More projects come than the vision expects.', chance: 'High', impact: 'Medium', owner: 'Rajesh V', then: 'The vision now names 50 projects instead of 10.', since: '4 Dec 2026', open: 0, closed: '19 Dec 2026' }
  ];

  /* ---- Scores. The pass mark is 75 for quality and 85 for a gap ---- */
  /* id, artifact or pair, revision, day, score, confirmed by. The newest one of each counts */
  const SCORES = [
    { id: 'GS-002', gap: 1, doc: 'SIARAM-BRD-PROJECT', from: 'SIARAM-UXJ-PROJECT', name: 'Discovery & UX to Business Requirements', stage: 2, rev: 'r0.3', on: '24 Dec 2026', score: 76, by: '', rules: [['Requirements that the BRD names', 50, 40, '8 of 10. NT-0010 and NT-0018 are missing', 1], ['BRD items with a source', 20, 18, 'One rule has no requirement', 0], ['Both say the same', 20, 12, 'The second business area is not decided', 0], ['Open items between the two', 10, 6, '1 high item', 0]] },
    { id: 'QS-006', doc: 'SIARAM-UXJ-PROJECT', name: 'Journeys and screens', stage: 1, rev: 'r0.2', on: '24 Dec 2026', score: 79, by: 'Ravi Menon, product owner', rules: [['Every journey names its requirements', 30, 25, 'NT-0018 is in no journey', 1], ['Every step is on a screen', 25, 20, 'Bringing back is only named', 0], ['Errors are described', 25, 16, 'Only for the setup of a project', 0], ['It can be read without help', 20, 18, 'Short sentences', 0]] },
    { id: 'QS-005', doc: 'SIARAM-BRD-PROJECT', name: 'BRD for Project setup', stage: 2, rev: 'r0.2', on: '23 Dec 2026', score: 68, by: '', old: 1, rules: [['Every requirement names its source', 30, 26, 'Chunk A only', 1], ['Every requirement can be tested', 30, 18, 'No limits for speed yet', 1], ['All sections are there', 25, 12, '1 of 4 chunks written', 0], ['It can be read without help', 15, 12, 'Two terms are not explained', 0]] },
    { id: 'QS-003', doc: 'SIARAM-VISION-001', name: 'Vision', stage: 0, rev: 'r0.4', on: '19 Dec 2026', score: 82, by: 'Ravi Menon, product owner', rules: [['Goals can be measured', 30, 26, 'Two goals have a number', 1], ['Users and features fit together', 25, 21, 'Every feature names a user', 0], ['Volumes are stated', 25, 20, 'Estimates for five years', 0], ['Risks have a next step', 20, 15, 'One risk has none', 0]] }
  ];
  const FORMER = [['GS-001', 'gap', 'r0.1', '22 Dec 2026', 70], ['QS-004', 'SIARAM-BRD-PROJECT', 'r0.1', '22 Dec 2026', 61], ['QS-002', 'SIARAM-UXJ-PROJECT', 'r0.1', '15 Dec 2026', 74], ['QS-001', 'SIARAM-VISION-001', 'r0.3', '12 Dec 2026', 77]];
  const formerOf = s => FORMER.filter(f => f[1] === (s.gap ? 'gap' : s.doc));
  const goal = gap => gap ? 85 : 75;
  const band = (score, gap) => score >= goal(gap) ? 'Pass' : score >= goal(gap) - 15 ? 'Conditional' : 'Fail';
  const scoreBadge = (score, gap) => badge(band(score, gap), `${band(score, gap)} ${score}`);
  /* Later scores, for the pages that look ahead: stage, quality on its day */
  const LATER = { brd: 84, brdGap: 94, design: 77, designGap: 78, designEnd: 83, designGapEnd: 95, stories: 81, storiesGap: 96 };
  const RUBRICS = { quality: [['Vision', 0], ['Journeys and screens', 1], ['BRD', 2], ['Architecture', 3], ['ADRs', 3], ['Solution design', 3], ['Data model', 3], ['API and event contracts', 3], ['Epics and stories', 4]], gap: [['Journeys to BRD', 2], ['BRD to solution design', 3], ['Architecture to solution design', 3], ['Solution design to contracts', 3], ['Solution design to stories', 4]] };

  /* ---- The nine stages: planned first and last day ---- */
  const STAGES = [
    ['Initiation & Governance', '28 Nov 2026', '4 Dec 2026'], ['Discovery & UX', '4 Dec 2026', '15 Dec 2026'], ['Business Requirements', '16 Dec 2026', '4 Jan 2027'], ['Solution Design', '5 Jan 2027', '22 Jan 2027'], ['Agile Planning', '25 Jan 2027', '29 Jan 2027'],
    ['Build', '1 Feb 2027', '19 Feb 2027'], ['Testing', '22 Feb 2027', '12 Mar 2027'], ['Release & Deployment', '15 Mar 2027', '26 Mar 2027'], ['Go-Live & Hypercare', '29 Mar 2027', '11 Apr 2027']
  ].map(([name, from, to]) => ({ name, from, to }));

  /* ---- 34 delivery metrics in 7 groups, 23 of them proposed as mandatory ---- */
  const testsRun = TESTS - sum2('waiting'), testsPassed = testsRun - sum2('failed');
  function sum2(k) { return BRD.reduce((n, x) => n + x[k], 0); }
  const pct = (a, b) => Math.round(a / b * 100);
  const F12 = '12 Feb 2027', F26 = '26 Feb 2027', M10 = '10 Mar 2027';
  const seen = (...v) => [F12, F26, M10].slice(3 - v.length).map((d, i) => [d, v[i]]);
  /* name, mandatory, at least or at most, target, near when, unit, results until 10 Mar 2027 or the reason why there is none, how it is measured */
  const METRICS = [
    ['X', 'Overall', 0, [
      ['Stages finished on time', 1, '≥', 90, 80, '%', seen(100, 100, 100), 'Stages finished by the planned day, of all finished stages'],
      ['Average quality score', 1, '≥', 75, 60, '', seen(82, 82, 82), 'Average of the newest score of each finished stage'],
      ['Lowest gap score', 1, '≥', 85, 70, '', seen(94, 94, 94), 'The lowest of the newest gap scores'],
      ['Open points past their day', 1, '≤', 0, 0, '', seen(1, 1, 1), 'Open questions and open items whose day has passed'],
      ['How content users are', 0, '≥', 4, 3.5, ' of 5', 'People are asked after go-live', 'A short survey']]],
    ['1', 'Initiation and planning', 0, [
      ['Projects approved before work starts', 1, '≥', 100, 100, '%', seen(100, 100, 100), 'Approval before the first run'],
      ['Requirements changed after approval', 1, '≤', 10, 15, '%', seen(0, 0, 0), 'Changed BRD items, of all BRD items'],
      ['Risks with an owner', 1, '≥', 100, 90, '%', seen(100, 100, 100), 'Open risks that name an owner'],
      ['Estimate compared with result', 0, '≤', 20, 30, '%', 'Nobody entered an estimate', 'Difference between planned and real days']]],
    ['2', 'Requirements and design', 2, [
      ['Confirmed requirements in the BRD', 1, '≥', 100, 95, '%', seen(100, 100, 100), 'Confirmed requirements that a BRD item names'],
      ['BRD items with a design', 1, '≥', 100, 95, '%', seen(100, 100, 100), 'BRD items that a function names'],
      ['Chunks validated at the first review', 1, '≥', 70, 55, '%', 'SIA does not publish this yet', 'Chunks that were never sent back'],
      ['Days from draft to validated', 0, '≤', 3, 5, ' days', seen(2.4, 2.4, 2.4), 'Average of all chunks']]],
    ['3', 'Build', 5, [
      ['Stories merged', 1, '≥', 100, 90, '%', seen(pct(STORIES.filter(s => s.merged).length, STORIES.length), 100, 100), 'Merged stories, of all stories'],
      ['Test written before the code', 1, '≥', 100, 90, '%', seen(100, 100, 100), 'Stories whose test failed first'],
      ['Code read by a second person', 1, '≥', 100, 90, '%', seen(100, 100, 100), 'Merged stories with a review'],
      ['Code covered by tests', 0, '≥', 80, 70, '%', seen(78, 83, 84), 'Lines that a test runs through'],
      ['Working days for one story', 0, '≤', 3, 4, ' days', seen(2.5, 1.9, 1.9), 'Days of the build, divided by merged stories'],
      ['Checks that failed before a merge', 0, '≤', 10, 20, '%', 'SIA does not read this from the repository yet', 'Failed checks, of all checks']]],
    ['4', 'Testing', 6, [
      ['Requirements with a test', 1, '≥', 100, 95, '%', seen(100, 100), 'BRD items that at least one test names'],
      ['Tests that were run', 1, '≥', 100, 90, '%', seen(61, pct(testsRun, TESTS)), 'Tests with a result, of all tests'],
      ['Tests that passed', 1, '≥', 95, 85, '%', seen(100, pct(testsPassed, testsRun)), 'Passed tests, of the tests that were run'],
      ['Open high defects', 1, '≤', 0, 0, '', seen(0, 1), 'Open defects that are high'],
      ['Days to correct a defect', 1, '≤', 5, 7, ' days', seen(2), 'Average of the closed defects'],
      ['Defects for each story', 0, '≤', 0.5, 0.8, '', seen(0, 0.4), 'All defects, divided by the stories'],
      ['Tests that run by themselves', 0, '≥', 70, 60, '%', seen(75, 75), 'Of all tests']]],
    ['5', 'Release', 7, [
      ['Points of the release checklist met', 1, '≥', 90, 80, '%', 'Starts in stage 7', 'Points that passed, of all points'],
      ['Backup brought back in a trial', 1, '≥', 1, 1, ' time', 'Starts in stage 7', 'Trials before the release'],
      ['Installations without going back', 1, '≥', 95, 90, '%', 'Starts in stage 7', 'Of all installations'],
      ['Time for an installation', 0, '≤', 60, 90, ' minutes', 'Starts in stage 7', 'From the backup to the health check']]],
    ['6', 'Operation', 8, [
      ['Time in which it can be used', 1, '≥', 99.5, 99, '%', 'Starts in stage 8', 'Of the agreed hours'],
      ['Problems solved within two days', 1, '≥', 90, 80, '%', 'Starts in stage 8', 'Of all reported problems'],
      ['Change requests decided within five days', 0, '≥', 90, 80, '%', 'Starts in stage 8', 'Of all change requests'],
      ['People who sign in each week', 0, '≥', 60, 45, '%', 'Starts in stage 8', 'Of all people with an account']]]
  ].flatMap(([g, group, stage, rows]) => rows.map(([name, must, sign, target, near, unit, results, how], i) => ({ id: `MET-${g}-${String(i + 1).padStart(2, '0')}`, g, group, stage, name, must, sign, target, near, unit, how, results: Array.isArray(results) ? results : [], why: Array.isArray(results) ? '' : results })));
  /* Which group belongs to which stage */
  const metricsOf = stage => METRICS.filter(m => m.g === ['1', '2', '2', '2', '1', '3', '4', '5', '6'][stage]);
  /* id, metric, what went wrong, what is done, owner, due */
  const ACTIONS = [
    ['CA-001', 'MET-4-04', 'The folder check does not see capital letters (DEF-002)', 'Correct ST-05 and run its tests again', 'Tom Berg', '12 Mar 2027'],
    ['CA-002', 'MET-4-02', 'Two tests wait for the test server', 'Run both on 12 Mar 2027', 'Tom Berg', '12 Mar 2027'],
    ['CA-003', 'MET-X-04', 'Nobody decided how long the name of a person is kept who left', 'Decide it before the release', 'Priya Das', '16 Mar 2027']
  ];

  /* ---- Parts of the pages of RAM ---- */
  const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const dayOf = text => { const [d, m, y] = text.split(' '); return Date.UTC(+y, MONTHS.indexOf(m), +d) / 864e5; };
  const short = text => text.replace(/ \d{4}$/, '');
  /* One line, in the accent colour. points: [day, value]. The dashed line is the target. Each point tells its day and value */
  function chart({ title, points, max, min = 0, target, unit = '', from, to }) {
    /* Narrow enough for a phone, so that the newest value is never cut */
    const W = 304, H = 180, L = 34, R = target === undefined ? 20 : 80, T = 24, B = 30, a = dayOf(from || points[0][0]), b = dayOf(to || points.at(-1)[0]);
    const x = d => b === a ? (L + W - R) / 2 : L + (dayOf(d) - a) / (b - a) * (W - L - R), y = v => T + (max - v) / (max - min) * (H - T - B);
    const text = (px, py, t, more = '') => `<text x="${px}" y="${py}" style="font-size:var(--fs-label);fill:var(--muted)" ${more}>${t}</text>`;
    const grid = [min, (min + max) / 2, max].map(v => `<path d="M${L} ${y(v)}H${W - R}" style="stroke:var(--line)"/>${text(L - 8, y(v) + 4, v, 'text-anchor="end"')}`).join('');
    const goalLine = target === undefined ? '' : `<path d="M${L} ${y(target)}H${W - R}" style="stroke:var(--line-strong);stroke-dasharray:4 4"/>${text(W - R + 18, y(target) + 4, `Target ${target}`)}`;
    const dots = points.map(([d, v]) => `<g><title>${d}: ${v}${unit}</title><circle cx="${x(d)}" cy="${y(v)}" r="14" style="fill:transparent"/><circle cx="${x(d)}" cy="${y(v)}" r="4.5" style="fill:var(--accent);stroke:var(--panel);stroke-width:2"/><text x="${x(d)}" y="${y(v) - 10}" text-anchor="middle" style="font-size:var(--fs-label);font-weight:600;fill:var(--ink);paint-order:stroke;stroke:var(--panel);stroke-width:4px;">${v}</text></g>`).join('');
    const ends = [...new Set([from || points[0][0], to || points.at(-1)[0]])].map((d, i) => text(x(d), H - 8, short(d), `text-anchor="${i ? 'end' : points.length === 1 || b === a ? 'middle' : 'start'}"`)).join('');
    return `<figure style="margin:0"><figcaption><h3>${title}</h3></figcaption><div class="scroll" tabindex="0" role="region" aria-label="Chart: ${title}"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${title}. ${points.map(([d, v]) => `${d}: ${v}${unit}`).join('. ')}">${grid}${goalLine}<path d="${points.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d)} ${y(v)}`).join('')}" style="fill:none;stroke:var(--accent);stroke-width:2;stroke-linejoin:round"/>${dots}${ends}</svg></div>
      <details class="small"><summary>Read as a table</summary>${table(title, ['Day', 'Value'], points.map(([d, v]) => [line(d), ['num', `${v}${unit}`]]))}</details></figure>`;
  }

  const ramPages = {}, addRam = (address, page) => { ramPages[address] = page; };
  /* A link to the matching page of the other application. Nothing when its address is empty */
  const toSia = (href, text = 'Open in SIA', kind = 'btn') => app.sia?.url ? `<a class="${kind}" href="${app.sia.url}${href}">${text}</a>` : '';
  const idea = '<span class="tag" title="A first idea to talk about. Nothing here is approved."><span aria-hidden="true">☺ </span>Early idea</span>';
  const ahead = (day, before) => `<div class="note"><div><b>Looks ahead to ${day}.</b> On 24 Dec 2026, when SIA published last, ${before}. This is how the page could look then.</div></div>`;
  function ramPage({ path }) {
    const [, base, sub] = path.split('/'), hit = ramPages[`/${base}`]?.(sub);
    return hit ? dress(hit, sub ? [['Overview', '#/'], [hit.label, `#/${base}`], hit.crumb || sub] : [['Overview', '#/'], hit.label]) : null;
  }
  const dress = (hit, crumbs) => ({
    title: hit.title || hit.label, crumbs, after: hit.after, actions: `${hit.actions || ''}${hit.sia ? toSia(hit.sia) : ''}`,
    intro: `<span class="row">${idea}<span>${hit.intro}${hit.day ? '' : ` · published by SIA on ${PUBLISHED}`}</span></span>`,
    html: `${hit.day ? ahead(hit.day, hit.before) : ''}${hit.html}`
  });
  /* A person decides. Kept in RAM with name, role and date */
  const gates = {};
  function gate({ key, title, scores, on: at, ref, href }) {
    dialog({
      title, confirm: 'Record decision',
      body: `<p style="margin-bottom:12px">${scores} The decision is kept in RAM with your name and role.</p><fieldset class="plain" style="margin-bottom:12px"><legend>Decision</legend><div class="row"><label><input type="radio" name="go" value="Go" checked> Go</label><label><input type="radio" name="go" value="No-go"> No-go</label></div></fieldset>
        <div class="field"><label for="gwhy">Reason or conditions</label><textarea id="gwhy" name="gwhy" aria-describedby="gwhyh"></textarea><span class="hint" id="gwhyh">Others read it, so write whole sentences.</span></div>`,
      onConfirm: (f, d) => {
        const why = f.get('gwhy').trim();
        if (!why) return wrong(d, 'gwhy', 'Write the reason.');
        gates[key] = { go: f.get('go'), why, by: `${app.user().name}, ${app.user().role.toLowerCase()}`, on: at };
        app.activity.add(`${f.get('go')} for ${title.replace('Go or no-go for ', '')}: "${why}"`, { at: `${at}, 10:30`, who: app.user().name, role: app.user().role.toLowerCase(), kind: 'Gate', ref, href, own: 1 });
        app.render(); toast(`${f.get('go')} recorded.`);
      }
    });
  }
  const startRam = given => { Object.assign(app, given); return { page: ramPage, stage: (n, st) => Early.stagePage?.(n, st) }; };

  window.Early = { PUBLISHED, MODULES, ARTIFACTS, approvedIn, RUN, CHUNKS, PENDING, QUESTIONS, ANSWERED, ITEMS, REVIEWS, DECISIONS, RISKS, SCORES, formerOf, goal, band, scoreBadge, LATER, RUBRICS, STAGES, METRICS, metricsOf, ACTIONS, dayOf, short, chart, addRam, toSia, dress, ahead, gates, gate, startRam, pct, testsRun, testsPassed, ADRS, BUILD_STEPS, far, TESTS, LOW, CHECKLIST, REPORTED, CHANGE_STEPS, CHANGES, MODULE, WISHES, NEEDS, TECHNICAL, BRD, FUNCTIONS, CALLS, EPICS, STORIES, DEFECTS, DAY, due, sum, table, card, tiles, id, line, checks, list, chunks, small, gap, wrong, on, add, app, start, statusOf, setStatus, waiting, esc };
})();
