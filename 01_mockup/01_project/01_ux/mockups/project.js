/* SIA mockup, capability 01_project: the project list and the setup of one project. All data is invented.
   Shown inside the SIA frame: 00_foundation/mockups/sia/index.html#/setup */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog, saveBar, setDirty, isDirty } = Shell;

  /* Managed in 08_configuration later. "words" is sample data for the suggestion. */
  const DOMAINS = {
    healthcare: ['Healthcare', ['Clinical records', 'Claims and billing', 'Pharmacy', 'Telehealth', 'Medical devices', 'Public health'], 'clinic patient doctor hospital medical health pharmacy appointment'],
    education: ['Education', ['Admissions', 'Learning management', 'Student records', 'Examinations', 'Fees and finance'], 'student school course teacher exam college university learning'],
    retail: ['Retail and e-commerce', ['Online store', 'Point of sale', 'Inventory and supply', 'Loyalty', 'Delivery'], 'shop store cart order catalogue delivery'],
    banking: ['Banking and financial services', ['Retail banking', 'Payments', 'Cards', 'Lending', 'Treasury and markets', 'Know your customer', 'Wealth management'], 'bank payment card lending credit wallet'],
    insurance: ['Insurance', ['Policy administration', 'Claims', 'Underwriting', 'Distribution and agents'], 'insurance policy claim underwriting'],
    public: ['Public sector and government', ['Citizen services', 'Licences and permits', 'Tax and revenue', 'Social benefits', 'Records'], 'library citizen council government permit licence tax public'],
    telecom: ['Telecom', ['Billing', 'Network operations', 'Customer care', 'Service provisioning'], 'telecom network subscriber broadband'],
    manufacturing: ['Manufacturing', ['Production planning', 'Quality', 'Maintenance', 'Supply chain'], 'factory production plant machine'],
    travel: ['Travel and hospitality', ['Booking', 'Loyalty', 'Operations'], 'hotel travel flight trip guest'],
    hr: ['HR and payroll', ['Payroll', 'Attendance', 'Leave', 'Employee records', 'Recruitment', 'Performance'], 'employee payroll leave attendance recruitment salary'],
    it: ['Information Technology', ['Software development', 'Platforms and tools', 'Infrastructure and cloud', 'Cyber security', 'Data and AI', 'IT service management'], 'software development developer platform sdlc'],
    other: ['Other', [], '']
  };
  const REGIONS = { IN: 'India', EU: 'European Union and EEA', UK: 'United Kingdom', US: 'United States', ME: 'Middle East', APAC: 'Other Asia-Pacific', OTHER: 'Other regions' };
  const DATA = { personal: 'Personal data of people', health: 'Health data', cards: 'Payment card data', children: 'Data of children', financial: 'Financial records or transactions', none: 'None of these' };
  /* name, reason, domains, regions, data types */
  const PACKS = {
    HIPAA: ['HIPAA (healthcare, US)', 'Health data in the United States', ['healthcare'], ['US'], ['health']],
    PCIDSS: ['PCI DSS (payment cards)', 'Payment card data is stored, processed or sent', [], [], ['cards']],
    TMF: ['TM Forum (telecom)', 'Telecom processes, information model and APIs', ['telecom'], [], []],
    GDPR: ['GDPR and UK GDPR', 'Personal data of people in the EU or the UK', [], ['EU', 'UK'], ['personal']],
    DPDP: ['DPDP Act (India)', 'Personal data of people in India', [], ['IN'], ['personal']],
    FERPA: ['FERPA (student records, US)', 'Student education records in the United States', ['education'], ['US'], []],
    SOX: ['SOX IT controls (US)', 'Financial reporting controls for US-listed organisations', ['banking', 'insurance'], ['US'], ['financial']],
    AMLKYC: ['AML and KYC controls', 'Customer identification and financial-crime controls', ['banking'], [], []],
    WCAG: ['WCAG 2.2 (accessibility)', 'Public-facing screens that everyone must be able to use', ['public', 'education', 'retail', 'travel', 'banking', 'insurance', 'healthcare'], [], []],
    ISO27001: ['ISO/IEC 27001 (information security)'], TOGAF: ['TOGAF (architecture)'], SAFE: ['SAFe (agile delivery)'],
    HOUSE: ['Hosting rules of SOFTSMITH', 'Agreed with the customer']
  };
  /* Packs that belong to one project. Nobody else sees them, and SIA never ticks them */
  const OWN = { HOUSE: 'SIARAM' };
  const GENERAL = ['ISO27001', 'TOGAF', 'SAFE'];
  /* Every pack is a starter until an expert confirms it. Who did it is a position, not a name */
  const CONFIRMED = { DPDP: 'Data protection officer, 1 Dec 2026' };
  /* Not offered to anybody any more. A project that has it keeps it */
  const GONE = ['SAFE', 'Infrastructure and cloud'];
  const GAPS = {
    healthcare: 'HIPAA covers the United States only. There is no pack yet for health rules of other regions.',
    banking: 'There is no pack yet for payments regulation, prudential rules or local banking rules.',
    insurance: 'There is no pack yet for insurance regulation.',
    retail: 'There is no pack yet for consumer protection and e-commerce rules.',
    public: 'There is no pack yet for government security baselines or records law.',
    manufacturing: 'There is no pack yet for quality management or functional safety standards.',
    travel: 'There is no pack yet for travel and hospitality rules.',
    it: 'There is no pack yet for rules on artificial intelligence.',
    other: 'SIA can only suggest from the packs it holds.'
  };

  /* The workspace on the server: <customer>\<project>. Sample folders for the picker; the product asks the server. */
  const APP = { '01_mockup': {}, '02_design': {}, '03_coding': {}, docs: {}, sia: {} };
  const AREA = 'D:\\sdlcpipe\\workspace', TOP = AREA.split('\\');
  const DISK = { 'D:': { sdlcpipe: { workspace: { aismith: { 'shop-orders': { docs: {}, src: {} }, 'software-development-center': APP }, 'rv-tech': { 'open-capability-platform': APP }, softsmith: { 'ai-sdlc-pipe-platform': APP } } } } };
  const inside = path => (path.toLowerCase() + '\\').startsWith(AREA.toLowerCase() + '\\');
  const parts = path => path.trim().split('\\').filter(Boolean);
  const at = seg => seg.reduce((n, x) => n && n[Object.keys(n).find(k => k.toLowerCase() === x.toLowerCase())], DISK);
  /* The default repository folder: customer and title, each as a folder name */
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const folderFor = p => { const c = slug(p.customer), n = slug(p.name) || p.code.toLowerCase(); return c && n ? [AREA, c, n].join('\\') : ''; };
  /* Same folder, or one inside the other */
  const overlap = (a, b) => { const x = a.toLowerCase() + '\\', y = b.toLowerCase() + '\\'; return x.startsWith(y) || y.startsWith(x); };

  const list = [
    { code: 'SIARAM', name: 'AI SDLC Pipe Platform', about: 'A platform that takes software from idea to go-live in small steps with AI, and shows progress and quality.', customer: 'SOFTSMITH',
      primary: 'it', other: '', secondary: '', subs: ['Software development', 'Platforms and tools', 'Infrastructure and cloud'], moreSubs: '', regions: ['IN'], data: ['personal'], packs: ['DPDP', 'ISO27001', 'SAFE'], off: [], owner: 'Priya Das, data protection officer',
      repo: 'D:\\sdlcpipe\\workspace\\softsmith\\ai-sdlc-pipe-platform', out: 'D:\\sdlcpipe\\workspace\\softsmith\\ai-sdlc-pipe-platform\\sia', checked: true, status: 'Approved', rev: 'r0.2', approved: 'r0.1', docs: 3, saved: '22 Dec 2026, Rajesh V' },
    { code: 'SDC', name: 'Software Development Center', about: 'Example project: teams order development work and follow it to delivery.', customer: 'AISMITH',
      primary: 'it', other: '', secondary: '', subs: ['Software development'], moreSubs: '', regions: ['IN'], data: ['personal'], packs: ['DPDP'], off: [], owner: '',
      repo: 'D:\\sdlcpipe\\workspace\\aismith\\software-development-center', out: 'D:\\sdlcpipe\\workspace\\aismith\\software-development-center\\sia', checked: true, status: 'In review', rev: 'r0.1', approved: '', docs: 0, saved: '24 Dec 2026, Rajesh V', sent: '24 Dec 2026' },
    { code: 'OCP', name: 'Open Capability Platform', about: 'Example project: teams find shared software parts and reuse them.', customer: 'RV Tech',
      primary: 'it', other: '', secondary: '', subs: ['Platforms and tools'], moreSubs: '', regions: ['IN'], data: ['none'], packs: [], off: [], owner: '',
      repo: 'D:\\sdlcpipe\\workspace\\rv-tech\\open-capability-platform', out: 'D:\\sdlcpipe\\workspace\\rv-tech\\open-capability-platform\\sia', checked: true, status: 'In review', rev: 'r0.1', approved: '', docs: 0, saved: '25 Dec 2026, Rajesh V', sent: '25 Dec 2026' }
  ];
  const blank = () => ({ code: '', name: '', about: '', customer: '', primary: '', other: '', secondary: '', subs: [], moreSubs: '', regions: [], data: [], packs: [], off: [], owner: '', repo: '', out: '', checked: false, status: 'Draft', rev: 'r0.1', approved: '', docs: 0, saved: '' });
  const today = '25 Dec 2026';

  /* ---- Rules ---- */
  const suggestDomains = p => {
    const text = `${p.name} ${p.about}`.toLowerCase();
    return Object.entries(DOMAINS).map(([id, d]) => ({ id, hits: d[2].split(' ').filter(w => w && new RegExp(`\\b${w}s?\\b`).test(text)) }))
      .filter(x => x.hits.length).sort((a, b) => b.hits.length - a.hits.length).slice(0, 2);
  };
  /* First letters of the words, then the next consonants of the last word */
  const suggestCode = name => {
    const w = name.toUpperCase().replace(/[^A-Z ]/g, '').split(' ').filter(Boolean);
    return w.length ? (w.map(x => x[0]).join('') + w[w.length - 1].slice(1).replace(/[AEIOU]/g, '') + 'XX').slice(0, 3) : '';
  };
  /* Domain or data type matches, and the region matches. Without a region the pack is marked "check the region". */
  function suggestPacks(p) {
    const out = [];
    for (const [id, [, reason, domains, regions, data]] of Object.entries(PACKS)) {
      if (!reason) continue;
      const match = domains.some(d => d === p.primary || d === p.secondary) || data.some(d => p.data.includes(d));
      if (match && (!regions.length || !p.regions.length || regions.some(r => p.regions.includes(r)))) out.push({ id, reason, check: regions.length > 0 && !p.regions.length });
    }
    return out;
  }
  function checkFolders(p, problem) {
    const full = s => /^([A-Za-z]:\\|\\\\|\/)\S/.test(s), r = [];
    const platform = s => /^D:\\sdlcpipe(\\runtime(\\.*)?)?$/i.test(s), outside = s => !inside(s), others = list.filter(x => x.code !== p.code && x.repo);
    if (!full(p.repo)) r.push(['Blocking', 'Application repository: enter the full path of a folder inside the workspace.']);
    else if (platform(p.repo)) r.push(['Blocking', 'Application repository: the platform itself runs in this folder. Choose the folder of the application.']);
    else if (outside(p.repo)) r.push(['Blocking', `Application repository: choose a folder inside the workspace, ${AREA}.`]);
    else if (others.some(x => overlap(x.repo, p.repo))) r.push(['Blocking', 'Application repository: another project already uses this folder, or one inside or above it.']);
    else if (problem) r.push(['Blocking', 'Application repository: the SIA server cannot reach this folder. Check that it is a folder and that the server may read it.']);
    else r.push(['Passed', at(parts(p.repo)) ? 'Application repository: found. SIA may only read it.' : 'Application repository: not there yet. SIA creates it with the standard folders when you save.']);
    if (!full(p.out)) r.push(['Blocking', 'SIA output folder: enter the full path of a folder inside the workspace.']);
    else if (platform(p.out)) r.push(['Blocking', 'SIA output folder: the platform itself runs in this folder. Choose the folder of the application.']);
    else if (outside(p.out)) r.push(['Blocking', `SIA output folder: choose a folder inside the workspace, ${AREA}.`]);
    else if (others.some(x => overlap(x.repo, p.out) || overlap(x.out, p.out))) r.push(['Blocking', 'SIA output folder: another project already uses this folder, or one inside or above it.']);
    else if ((p.repo.toLowerCase() + '\\').startsWith(p.out.toLowerCase() + '\\')) r.push(['Blocking', 'SIA output folder: choose a folder of its own, for example a sia folder inside the repository.']);
    else r.push(['Passed', at(parts(p.out)) ? 'SIA output folder: SIA can write here, and nowhere else.' : 'SIA output folder: not there yet. SIA creates it when you save.']);
    return r;
  }
  const missing = p => [[p.about, 'a short description'], [p.customer, 'the customer'], [p.primary, 'the primary domain'], [![p.primary, p.secondary].includes('other') || p.other, 'a description of the domain "Other"'], [p.regions.length, 'at least one region'], [p.data.length, 'the sensitive data types, or "None of these"'], [p.checked, 'a passed folder check']].filter(x => !x[0]).map(x => x[1]);

  window.ProjectScreens = function ({ common: shared, retry, noProject, asAdmin, render }) {
    const common = (st, what) => ['No permission', 'As team member'].includes(st) ? state({ title: 'This area is for project admins', text: 'Your role is team member. Ask a project admin to make the change or to give you access.', action: '<a class="btn" href="#/runs">Back to runs</a>' }) : shared(st, what);
    const seen = st => (noProject(st) ? list.filter(p => p.status !== 'Approved') : [...list]).sort((a, b) => (a.status === 'Archived') - (b.status === 'Archived'));

    /* ---- List ---- */
    function listPage({ params: [wanted], state: st }) {
      const page = { crumbs: ['Configuration', 'Project setup'], title: 'Project setup', intro: 'One project is one application. Work in it can start once a platform admin approves it.', after: retry };
      page.html = common(st, 'Projects');
      if (page.html) return page;
      const add = '<a class="btn primary" href="#/setup/new">New project</a>';
      if (st === 'Empty') { page.html = state({ title: 'No projects yet', text: 'Start with the title of your idea. Everything else can be filled in later.', action: add }); return page; }
      page.actions = add;
      const rows = seen(st), n = waiting();
      /* The filter is in the address, so a filtered list can be linked. A status that does not exist is ignored */
      const STATUS = { draft: 'Draft', in_review: 'In review', approved: 'Approved', archived: 'Archived' };
      const chosen = STATUS[wanted] ? wanted : '';
      page.html = `${asAdmin(st) && n ? `<div class="note info"><div><b>${n} project${n > 1 ? 's are' : ' is'} waiting for your approval.</b></div></div>` : ''}
        <div class="card filters" role="search" aria-label="Filter the projects"><div class="field"><label for="status">Status</label><select id="status"><option value="">All</option>${Object.entries(STATUS).map(([id, name]) => `<option value="${id}" ${id === chosen ? 'selected' : ''}>${name}</option>`).join('')}</select></div></div>
        <p id="count" role="status" style="margin-bottom:12px"></p><div id="rows"></div>`;
      const table = list => `<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Projects"><table><thead><tr><th>Project</th><th>Code</th><th>Customer</th><th>Domain</th><th>Status</th><th>Revision</th><th>Last saved</th></tr></thead>
        <tbody>${list.map(p => `<tr><td><a href="#/setup/${p.code}"><b>${esc(p.name)}</b></a></td><td><span class="mono">${p.code}</span></td><td>${esc(p.customer) || '<span class="muted">Not entered yet</span>'}</td><td>${p.primary ? esc(DOMAINS[p.primary][0]) : '<span class="muted">Not chosen yet</span>'}</td><td>${badge(p.status)}</td><td>${p.rev}</td><td>${esc(p.saved)}</td></tr>`).join('')}</tbody></table></div></div>`;
      page.after = v => {
        retry(v);
        const select = v.querySelector('#status');
        const fill = () => {
          const found = rows.filter(p => !select.value || p.status === STATUS[select.value]);
          v.querySelector('#count').textContent = found.length === 1 ? '1 project' : `${found.length} projects`;
          v.querySelector('#rows').innerHTML = found.length ? table(found) : state({ title: `No project has the status "${STATUS[select.value]}"`, text: 'The other projects are hidden by the filter.', action: '<button data-all>Show all projects</button>' });
          const all = v.querySelector('[data-all]');
          if (all) all.onclick = () => { select.value = ''; select.focus(); select.onchange(); };
        };
        select.onchange = () => { history.replaceState(null, '', select.value ? `#/setup/status=${select.value}` : '#/setup'); fill(); };
        fill();
      };
      return page;
    }
    const waiting = () => list.filter(p => p.status === 'In review').length;

    /* ---- One project ---- */
    let edit = null, key = '', folders = null;
    const opt = (map, chosen, none) => `<option value="">${none}</option>` + Object.entries(map).map(([id, n]) => `<option value="${id}" ${id === chosen ? 'selected' : ''}>${esc(Array.isArray(n) ? n[0] : n)}</option>`).join('');
    /* What is no longer offered is there only for a project that has it */
    const saved = id => { const p = list.find(x => x.code === edit.code); return !!p && [...p.subs, ...p.packs].includes(id); };
    const here = id => !GONE.includes(id) || saved(id);
    const tag = text => `<span class="tag">${text}</span>`;
    const ticks = (name, map, on) => `<div class="ticks">${Object.entries(map).filter(([id]) => here(id)).map(([id, n]) => `<label><input type="checkbox" name="${name}" value="${esc(id)}" ${on.includes(id) ? 'checked' : ''}><span>${esc(n)} ${GONE.includes(id) ? tag('No longer offered') : ''}</span></label>`).join('')}</div>`;

    function hintHtml() {
      const s = suggestDomains(edit);
      if (!edit.name && !edit.about) return '<p class="muted small">Enter a title and a description to get a suggestion.</p>';
      if (!s.length) return '<p class="muted small">No suggestion: the text does not point to a known domain. Choose one below.</p>';
      const same = s[0].id === edit.primary && (!s[1] || s[1].id === edit.secondary);
      return `<div class="note info" style="margin-bottom:12px"><div><b>Suggested: ${s.map((x, i) => `${esc(DOMAINS[x.id][0])} (${i ? 'secondary' : 'primary'})`).join(', ')}.</b> The text mentions ${s.flatMap(x => x.hits).map(h => `"${h}"`).join(', ')}.</div>${same ? '<span>In use</span>' : '<button type="button" id="use">Use suggestion</button>'}</div>`;
    }
    function subsHtml() {
      return [edit.primary, edit.secondary].filter(d => d && DOMAINS[d][1].length).map(d => `<fieldset class="plain"><legend>Sub-domains of ${esc(DOMAINS[d][0])}</legend>${ticks('subs', Object.fromEntries(DOMAINS[d][1].map(n => [n, n])), edit.subs)}</fieldset>`).join('');
    }
    function packsHtml() {
      const s = suggestPacks(edit).filter(x => !GONE.includes(x.id)), ids = s.map(x => x.id), before = list.find(x => x.code === edit.code)?.packs || [];
      const own = Object.keys(OWN).filter(id => OWN[id] === edit.code);
      const kept = Object.keys(PACKS).filter(id => before.includes(id) && !ids.includes(id) && !own.includes(id) && (GONE.includes(id) || !GENERAL.includes(id)));
      const line = (id, text, check) => `<label class="pick"><input type="checkbox" name="packs" value="${id}" ${edit.packs.includes(id) ? 'checked' : ''}><span><b>${esc(PACKS[id][0])}</b> ${[GONE.includes(id) && 'No longer offered', !CONFIRMED[id] && 'Starter', check && 'check the region', edit.saved && edit.packs.includes(id) && !before.includes(id) && 'not saved yet'].filter(Boolean).map(tag).join(' ')}<br><span class="muted small">${esc(text)}${CONFIRMED[id] ? ` Confirmed by: ${CONFIRMED[id]}.` : ''}</span></span></label>`;
      const gaps = [edit.primary, edit.secondary].filter(d => GAPS[d]).map(d => GAPS[d]);
      return `<h3>Suggested for this project</h3>${s.length ? s.map(x => line(x.id, `${x.reason}.`, x.check)).join('') : '<p class="muted small">Nothing yet. Choose a domain, a region and the data types first.</p>'}
        ${kept.length ? `<h3 style="margin-top:12px">Chosen earlier, no longer suggested</h3>${kept.map(id => line(id, GONE.includes(id) ? 'It still counts for this project. Once you remove the tick and save, it cannot be chosen again.' : 'Remove the tick if it does not apply any more.')).join('')}` : ''}
        ${edit.saved ? `<h3 style="margin-top:12px">Only this project</h3>${own.length ? own.map(id => line(id, `${PACKS[id][1]}.`)).join('') : '<p class="muted small">None yet.</p>'}<p class="small"><a href="#/packs">Packs of this project</a></p>` : ''}
        <h3 style="margin-top:12px">For any project</h3>${GENERAL.filter(id => !GONE.includes(id)).map(id => line(id, 'Not tied to a domain or a region.')).join('')}
        ${gaps.length ? `<div class="note warn" style="margin:12px 0 0"><div><b>Not covered by a pack.</b> ${gaps.map(esc).join(' ')} Ask the compliance owner.</div></div>` : ''}`;
    }
    /* Suggested packs are ticked, unless the person removed the tick before */
    function refreshPacks(p) {
      const saved = list.find(x => x.code === p.code)?.packs || [], ids = suggestPacks(p).map(x => x.id);
      p.packs = p.packs.filter(id => ids.includes(id) || saved.includes(id) || GENERAL.includes(id) || OWN[id] === p.code);
      ids.forEach(id => { if (!p.packs.includes(id) && !p.off.includes(id)) p.packs.push(id); });
    }

    /* Earlier revisions: a list, and each of them to read */
    function revisionsPage({ params: [code], state: st }) {
      const p = seen(st).find(p => p.code === code);
      if (!p) return null;
      const page = { crumbs: ['Configuration', ['Project setup', '#/setup'], [p.name, `#/setup/${code}`], 'Revisions'], title: `Revisions of ${p.name}`, intro: 'Newest first. An approved revision never changes.', after: retry };
      page.html = common(st, 'Revisions');
      if (page.html) return page;
      const rows = Array.from({ length: +p.rev.slice(3) }, (_, i) => `r0.${i + 1}`).reverse();
      page.html = `<div class="card"><div class="scroll" tabindex="0" role="region" aria-label="Revisions"><table><thead><tr><th>Revision</th><th>Last saved</th><th>Approved</th></tr></thead>
        <tbody>${rows.map(r => `<tr><td><a href="#/setup/${code}${r === p.rev ? '' : `/${r}`}"><b>${r}</b></a> ${r === p.rev ? tag('Current') : ''}</td><td>${esc(r === p.rev ? p.saved : '30 Nov 2026, Rajesh V')}</td><td>${r === p.approved ? '30 Nov 2026' : '<span class="muted">Not approved</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
      return page;
    }
    function revisionPage({ params: [code, rev], state: st }) {
      const p = seen(st).find(p => p.code === code);
      if (!p || +rev.slice(3) >= +p.rev.slice(3)) return null;
      const page = { crumbs: ['Configuration', ['Project setup', '#/setup'], [p.name, `#/setup/${code}`], ['Revisions', `#/setup/${code}/revisions`], rev], title: `${p.name}, ${rev}`, intro: `${code} ${rev}${rev === p.approved ? ' · approved 30 Nov 2026' : ''} · saved 30 Nov 2026, Rajesh V`, after: retry };
      page.html = common(st, 'The revision');
      if (page.html) return page;
      const line = (name, text) => `<dt>${name}</dt><dd>${esc(text) || 'Empty'}</dd>`;
      /* The built page shows the whole form here, which can only be read */
      page.html = `<div class="note info"><div><b>This is an earlier revision.</b> It can only be read. Names of domains and packs are those of today.</div><a class="btn" href="#/setup/${code}">Go to ${p.rev}</a></div>
        <section class="card"><h2>1. Your idea</h2><dl class="kv">${line('Title', p.name)}${line('Short description', p.about)}${line('Customer', p.customer)}</dl></section>`;
      return page;
    }

    function projectPage({ params: [code], state: st }) {
      const fresh = code === 'new', saved = fresh ? blank() : seen(st).find(p => p.code === code);
      if (!saved) return null;
      const title = fresh ? 'New project' : saved.name;
      const page = { crumbs: ['Configuration', ['Project setup', '#/setup'], title], title, after: v => events(v, st, fresh) };
      page.html = common(st, title);
      if (page.html) return page;
      if (key !== code || !isDirty()) { edit = structuredClone(saved); key = code; folders = null; setDirty(false); }
      const p = edit, archived = p.status === 'Archived', locked = archived || p.status === 'In review', admin = asAdmin(st);
      if (!fresh) page.intro = `<span class="row">${badge(p.status)}<span>${p.code} ${p.rev}${p.approved ? ` · approved in ${p.approved}` : ''} · saved ${esc(p.saved)}</span></span>`;
      const need = missing(p);
      if (!fresh) page.actions = `${p.rev === 'r0.1' ? '' : `<a class="btn" href="#/setup/${p.code}/revisions">Revisions</a>`}${locked ? '' : '<button id="archive">Archive project</button>'}`;
      const top = archived ? `<div class="note info"><div><b>Archived on ${p.archived}.</b> Its records and files are kept. Nobody can select or change it until it is restored.</div><button id="restore">Restore project</button></div>` : locked
        ? (admin ? `<div class="note info"><div><b>Rajesh V sent this project for approval on ${p.sent}.</b> Work in it can start once you approve it.</div><button id="withdraw">Withdraw</button><button id="back">Send back</button><button id="approve" class="primary">Approve project</button></div>`
          : `<div class="note info"><div><b>Waiting for a platform admin since ${p.sent}.</b> The project cannot be changed until it is approved or you withdraw it.</div><button id="withdraw">Withdraw</button></div>`)
        : p.comment ? `<div class="note bad"><div><b>Sent back by Meera Shah.</b> ${esc(p.comment)}</div></div>` : '';
      /* What a person typed before and did not save */
      const back = !locked && st === 'Unsaved text is back' ? '<div class="note info"><div><b>Your text from today, 10:12 is back.</b> It is not saved yet.</div><button type="button" data-retry>Discard</button></div>' : '';
      /* Somebody else saved in the meantime. The form can be changed again after the choice */
      const conflict = !fresh && !locked && st === 'Changed by someone else' ? `<section class="card" aria-labelledby="differs"><div class="note warn" role="alert"><div><b>Meera Shah changed this project while you were working on it.</b> Your text is still on this page.</div></div>
        <h2 id="differs">What differs</h2><div class="scroll" tabindex="0" role="region" aria-labelledby="differs"><table><thead><tr><th>Field</th><th>Saved</th><th>Your text</th></tr></thead><tbody><tr><th scope="row">Title</th><td>${esc(p.name)}</td><td>${esc(p.name)} for teams</td></tr></tbody></table></div>
        <div class="row" style="margin-top:12px"><button type="button" data-retry>Use the saved version</button><button type="button" class="primary" data-retry>Keep my text</button></div></section>` : '';
      page.html = `${top}${back}${conflict}${st === 'Save failed' ? '<div class="note bad" role="alert"><div><b>The project was not saved.</b> The SIA server did not answer. What you typed is still on this page.</div><button data-retry>Try again</button></div>' : ''}
        <form id="pf" novalidate><fieldset class="plain" ${locked || conflict ? 'disabled' : ''}><span class="sr">Project details</span>
        <section class="card"><h2>1. Your idea</h2>
          <div class="field"><label for="name">Title</label><input id="name" name="name" maxlength="80" value="${esc(p.name)}" aria-describedby="nameh"><span class="hint" id="nameh">Up to 80 characters. It appears in the project list and in every prompt.</span></div>
          <div class="field"><label for="about">Short description</label><textarea id="about" name="about" maxlength="500" aria-describedby="abouth">${esc(p.about)}</textarea><span class="hint" id="abouth">What the application does, in one or two sentences. Without names of people.</span></div>
          <div class="two"><div class="field"><label for="customer">Customer</label><input id="customer" name="customer" maxlength="80" value="${esc(p.customer)}" aria-describedby="custh"><span class="hint" id="custh">Used in the usage log.</span></div>
          <div class="field"><label for="code">Project code</label><input id="code" name="code" class="mono" maxlength="6" value="${esc(p.code)}" ${p.docs || !fresh ? 'disabled' : ''} aria-describedby="codeh"><span class="hint" id="codeh">${fresh ? 'Three to six letters. Suggested from the title. It cannot be changed after the first save.' : 'Every document id starts with it. It cannot be changed.'}</span></div></div></section>
        <section class="card"><h2>2. Business domain</h2><div id="hint" aria-live="polite">${hintHtml()}</div>
          <div class="two"><div class="field"><label for="primary">Primary domain</label><select id="primary" name="primary">${opt(DOMAINS, p.primary, 'Choose a domain')}</select></div>
          <div class="field"><label for="secondary">Secondary domain (optional)</label><select id="secondary" name="secondary">${opt(DOMAINS, p.secondary, 'None')}</select></div></div>
          <div class="field" id="otherf" ${[p.primary, p.secondary].includes('other') ? '' : 'hidden'}><label for="other">Describe the domain</label><input id="other" name="other" maxlength="80" value="${esc(p.other)}"></div>
          <div id="subs">${subsHtml()}</div>
          <div class="field"><label for="moreSubs">Other sub-domains (optional)</label><input id="moreSubs" name="moreSubs" maxlength="200" value="${esc(p.moreSubs)}"></div></section>
        <section class="card"><h2>3. Regions, data and compliance</h2>
          <fieldset class="plain"><legend>Where will it be used?</legend>${ticks('regions', REGIONS, p.regions)}</fieldset>
          <fieldset class="plain"><legend>Which sensitive data will it hold?</legend>${ticks('data', DATA, p.data)}</fieldset>
          <fieldset class="plain"><legend>Compliance packs</legend><p class="muted small" style="margin-bottom:8px">The rules of the chosen packs are added to the prompts. The packs are checklists, not legal advice. "Starter" means that no expert has confirmed the pack yet.</p><div id="packs">${packsHtml()}</div></fieldset>
          <div class="field" style="margin-top:12px"><label for="owner">Compliance owner (optional)</label><input id="owner" name="owner" maxlength="80" value="${esc(p.owner)}" aria-describedby="ownerh"><span class="hint" id="ownerh">Name and position of the person who answers for the laws and standards. They do not need to sign in.</span></div></section>
        <section class="card"><h2>4. Folders</h2>
          <div id="folders">${foldersForm()}</div></section></fieldset></form>
        ${fresh ? '' : `<section class="card"><h2>Configuration in force</h2><dl class="kv"><dt>Project profile</dt><dd>${p.rev}, saved ${esc(p.saved)}</dd><dt>Compliance packs</dt><dd>${p.packs.map(esc).join(', ') || 'None chosen'}</dd><dt>Compliance owner</dt><dd>${esc(p.owner) || 'Not named'}</dd><dt>Models and routing</dt><dd>r0.2, platform</dd></dl><p class="muted small" style="margin-top:8px">A run records this when it starts, and warns when it has changed since.</p></section>`}
        ${locked || conflict ? '' : saveBar({ rev: p.rev, locked: p.rev === p.approved, because: 'it was approved' })}
        ${locked || p.status === 'Approved' ? '' : `<section class="card" id="sendbox">${sendHtml(need, fresh)}</section>`}`;
      return page;
    }
    function foldersForm() {
      const p = edit;
      const field = (id, label, hint) => `<div class="field"><label for="${id}">${label}</label><div class="path"><input id="${id}" name="${id}" class="mono" value="${esc(p[id])}" aria-describedby="${id}h"><button type="button" data-pick="${id}" aria-label="Choose folder: ${label}">Choose folder</button></div><span class="hint" id="${id}h">${hint}</span></div>`;
      return `<p class="muted small" style="margin-bottom:12px">Chosen once for the whole team. These are folders on the server, inside the workspace <span class="mono">${esc(AREA)}</span>. SIA fills in a default from the customer and the title.</p>
        ${field('repo', 'Application repository', 'Each application has its own repository. If the folder does not exist, SIA creates it with the standard folders.')}
        ${field('out', 'SIA output folder', 'SIA writes its documents here and nowhere else. It creates the folder if it does not exist.')}
        <button type="button" id="check">Check folders</button><div id="fold" aria-live="polite" style="margin-top:12px">${foldersHtml()}</div>`;
    }
    const linesHtml = (lines, note) => `<ul class="checks">${lines.map(([s, t]) => `<li>${badge(s)}<span>${esc(t)}</span></li>`).join('')}</ul>${note ? `<p class="muted small" style="margin-top:12px">${note}</p>` : ''}`;
    const foldersHtml = () => folders ? linesHtml(folders, folders.every(r => r[0] === 'Passed') && 'The result counts for the approval once the project is saved.')
      : edit.checked ? linesHtml([['Passed', 'Application repository: found. SIA may only read it.'], ['Passed', 'SIA output folder: SIA can write here, and nowhere else.']], 'Checked when the project was saved.')
      : '<p class="muted small">Not checked yet.</p>';
    const sendHtml = (need, fresh) => `<h2>Send for approval</h2><p class="small" style="margin-bottom:12px">${need.length ? `Still needed: ${need.join(', ')}. ${isDirty() || fresh ? 'Save first. Then SIA looks again at what is missing.' : 'Fill it in and save. Then the project can be sent.'}` : isDirty() || fresh ? 'Save first, then send.' : 'Everything is filled in and saved. A platform admin approves the project.'}</p><button id="send" ${need.length || isDirty() || fresh ? 'disabled' : ''}>Send for approval</button>`;

    function events(v, st, fresh) {
      retry(v);
      v.querySelectorAll('[data-retry]').forEach((b, i, all) => { b.onclick = all[0].onclick; });
      const q = s => v.querySelector(s), on = (s, fn) => { const b = q(s); if (b) b.onclick = fn; }, form = q('#pf');
      if (!form) return;
      const stored = () => list.find(p => p.code === key);
      const send = () => { const b = q('#sendbox'); if (b) { b.innerHTML = sendHtml(missing(edit), fresh); on('#send', askSend); } };
      const domain = () => { q('#hint').innerHTML = hintHtml(); q('#otherf').hidden = ![edit.primary, edit.secondary].includes('other'); q('#subs').innerHTML = subsHtml(); refreshPacks(edit); q('#packs').innerHTML = packsHtml(); on('#use', use); };
      const use = () => {
        const s = suggestDomains(edit);
        edit.primary = s[0].id; edit.secondary = s[1]?.id || (edit.secondary === s[0].id ? '' : edit.secondary);
        q('#primary').value = edit.primary; q('#secondary').value = edit.secondary;
        setDirty(true); domain(); send(); q('#primary').focus();
      };
      on('#use', use);

      const paths = () => { edit.checked = false; folders = null; };
      /* A project gets default folders until it is saved with folders, or the person chooses their own */
      const own = id => { edit.own = { ...edit.own, [id]: true }; };
      const defaults = () => {
        if (!fresh && (stored().repo || stored().out)) return;
        const repo = edit.own?.repo ? edit.repo : folderFor(edit), out = edit.own?.out ? edit.out : repo && repo + '\\sia';
        if (repo === edit.repo && out === edit.out) return;
        paths(); edit.repo = repo; edit.out = out;
        if (q('#repo').value !== repo) q('#repo').value = repo;
        if (q('#out').value !== out) q('#out').value = out;
        q('#fold').innerHTML = foldersHtml();
      };
      const check = () => { edit.repo = edit.repo.trim(); edit.out = edit.out.trim(); folders = checkFolders(edit, st === 'Folder problem'); edit.checked = folders.every(r => r[0] === 'Passed'); setDirty(true); q('#fold').innerHTML = foldersHtml(); send(); };
      form.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.pick) pick(b.dataset.pick); else if (b.id === 'check') check();
      };
      /* The folders come from the computer that holds them, so the full path is known */
      function pick(id) {
        const label = id === 'repo' ? 'application repository' : 'SIA output folder';
        /* Opens at the current folder, or at the nearest one above it that exists */
        let seg = inside(edit[id].trim()) ? parts(edit[id]) : TOP;
        while (!at(seg)) seg = seg.slice(0, -1);
        dialog({ title: `Choose the ${label}`, confirm: 'Use this folder', body: '<div id="picker"></div>', onConfirm: () => {
          edit[id] = seg.join('\\');
          own(id); defaults();
          paths(); setDirty(true); q('#folders').innerHTML = foldersForm(); send(); setTimeout(() => q(`[data-pick=${id}]`).focus());
        } });
        const d = document.getElementById('dlg'), box = d.querySelector('#picker'), ok = d.querySelector('[type=submit]');
        if (st === 'Folder problem') { ok.disabled = true; box.innerHTML = '<div class="note bad" style="margin:0"><div><b>The folders could not be listed.</b> Try again later. You can also close this and enter the full path.</div></div><button type="button">Try again</button>'; return; }
        const show = move => {
          const names = Object.keys(at(seg)).sort(), up = seg.length > TOP.length;
          ok.disabled = !up;
          box.innerHTML = `<p class="muted small">Folders on the server</p><p class="mono" id="here" tabindex="-1">${esc(seg.join('\\'))}</p>
            <ul class="folders" aria-label="Folders">${up ? '<li><button type="button" class="quiet" data-up>Up one level</button></li>' : ''}${names.map(n => `<li><button type="button" class="quiet" data-open="${esc(n)}">${esc(n)}</button></li>`).join('')}</ul>${names.length ? '' : '<p class="muted small" style="margin-top:12px">No folders inside this one.</p>'}${up ? '' : '<p class="muted small" style="margin-top:12px">This is the workspace. Open a folder in it, or close this and enter the path of a new one.</p>'}`;
          if (move) box.querySelector('#here').focus();
        };
        box.onclick = e => { const b = e.target.closest('button'); if (!b) return; seg = 'up' in b.dataset ? seg.slice(0, -1) : [...seg, b.dataset.open]; show(true); };
        show(true); // Tab leads from the path to the first folder
      }

      form.onsubmit = e => e.preventDefault();
      form.oninput = e => {
        const f = e.target, n = f.name; if (!n) return;
        if (f.type === 'checkbox') {
          edit[n] = f.checked ? [...edit[n], f.value] : edit[n].filter(x => x !== f.value);
          if (n === 'packs') edit.off = f.checked ? edit.off.filter(x => x !== f.value) : [...edit.off, f.value];
          if (n === 'data') { /* "None of these" excludes the others */
            edit.data = f.checked ? edit.data.filter(x => f.value === 'none' ? x === 'none' : x !== 'none') : edit.data;
            form.querySelectorAll('[name=data]').forEach(i => { i.checked = edit.data.includes(i.value); });
          }
          if (n === 'regions' || n === 'data') { refreshPacks(edit); q('#packs').innerHTML = packsHtml(); }
        } else {
          edit[n] = n === 'code' ? (f.value = f.value.toUpperCase().replace(/[^A-Z]/g, '')) : f.value;
          if (n === 'code') f.dataset.own = f.value ? '1' : '';
          if (n === 'name' && fresh && !q('#code').dataset.own) q('#code').value = edit.code = suggestCode(f.value);
          if (n === 'name' || n === 'about') { q('#hint').innerHTML = hintHtml(); on('#use', use); }
          if (n === 'primary' || n === 'secondary') {
            if (edit.secondary === edit.primary) { edit.secondary = ''; q('#secondary').value = ''; }
            const names = [edit.primary, edit.secondary].filter(Boolean).flatMap(d => DOMAINS[d][1]);
            edit.subs = edit.subs.filter(s => names.includes(s)); domain();
          }
          if (n === 'repo' || n === 'out') { paths(); own(n); }
          if (['name', 'code', 'customer', 'repo'].includes(n)) defaults();
          if (n === 'repo' || n === 'out') q('#fold').innerHTML = foldersHtml();
        }
        f.removeAttribute('aria-invalid'); setDirty(true); send();
      };

      const wrong = (id, text) => { const i = q('#' + id), h = q(`#${id}h`); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = text; i.focus(); };
      v.querySelectorAll('[data-save]').forEach(b => { b.onclick = () => {
        edit.name = edit.name.trim();
        if (!edit.name) return wrong('name', 'Give your idea a title.');
        if (list.some(p => p.code !== key && p.name.toLowerCase() === edit.name.toLowerCase())) return wrong('name', 'Another project already has this title.');
        if (fresh && edit.code.length < 3) return wrong('code', 'Enter three to six letters.');
        if (fresh && list.some(p => p.code === edit.code)) return wrong('code', 'Another project already uses this code.');
        /* Only a folder that this project can really use is saved. The others are said at their field */
        const line = checkFolders(edit, false).find(([s, t]) => s === 'Blocking' && edit[t.startsWith('Application') ? 'repo' : 'out']);
        if (line) { const text = line[1].split(': ').slice(1).join(': '); return wrong(line[1].startsWith('Application') ? 'repo' : 'out', text[0].toUpperCase() + text.slice(1)); }
        if (st === 'Save failed') return document.querySelector('[role=alert]').scrollIntoView({ block: 'center' });
        const old = stored(), rev = b.dataset.save;
        edit.rev = fresh ? 'r0.1' : rev; edit.saved = `${today}, ${asAdmin(st) ? 'Meera Shah' : 'Rajesh V'}`;
        if (fresh) list.push(structuredClone(edit)); else Object.assign(old, structuredClone(edit));
        setDirty(false);
        toast(fresh ? `${edit.name} saved in r0.1.` : old && rev !== q('.save').dataset.was ? `Saved as ${rev}.` : `Saved in ${rev}.`);
        if (fresh) location.hash = `#/setup/${edit.code}`; else render();
      }; });
      if (q('.save')) q('.save').dataset.was = edit.rev;
      if (fresh && q('.save')) { q('#why').textContent = 'Only the title and the code are needed to save. Saving starts r0.1.'; const extra = v.querySelectorAll('[data-save]')[1]; extra.hidden = true; }

      const askSend = () => dialog({ title: `Send ${edit.name} for approval?`, confirm: 'Send for approval', body: '<p>A platform admin checks it. You cannot change it while it is in review, but you can withdraw it.</p>', onConfirm: () => { Object.assign(stored(), { status: 'In review', sent: today, comment: '' }); render(); toast(`${edit.name} sent for approval.`); } });
      on('#send', askSend);
      on('#withdraw', () => { stored().status = 'Draft'; render(); toast(`${edit.name} withdrawn. You can change it again.`); });
      /* The built page keeps the typed text and shows it again after restoring. Here it is lost */
      on('#archive', () => dialog({ title: `Archive ${stored().name}?`, confirm: 'Archive project', body: `<p>Nobody can select or change it any more, in SIA and RAM, and its active run is deactivated. All records and files are kept, and you can restore it later.</p>${isDirty() ? '<p>What you typed and did not save stays in this browser for 7 days. It is in the form again after you restore the project.</p>' : ''}`, onConfirm: () => { const p = stored(); setDirty(false); Object.assign(p, { before: p.status, status: 'Archived', archived: `${today} by ${asAdmin(st) ? 'Meera Shah' : 'Rajesh V'}` }); render(); toast(`${p.name} archived.`); } }));
      on('#restore', () => { const p = stored(); p.status = p.before; render(); toast(p.status === 'Approved' ? `${p.name} restored. It can be selected again.` : `${p.name} restored as a draft.`); });
      on('#approve', () => dialog({ title: `Approve ${edit.name}?`, confirm: 'Approve project', body: `<p>Work in it can start then. ${edit.rev} is locked, and the next change starts a new revision.</p>`, onConfirm: () => { Object.assign(stored(), { status: 'Approved', approved: edit.rev }); render(); toast(`${edit.name} approved.`); } }));
      on('#back', () => dialog({ title: `Send ${edit.name} back?`, confirm: 'Send back',
        body: '<div class="field"><label for="cm">What has to change?</label><textarea id="cm" name="cm" aria-describedby="cmh"></textarea><span class="hint" id="cmh">The project admin sees this on the project page.</span></div>',
        onConfirm: (f, d) => {
          const text = f.get('cm').trim();
          if (!text) { const i = d.querySelector('#cm'), h = d.querySelector('#cmh'); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Say what has to change.'; i.focus(); return false; }
          Object.assign(stored(), { status: 'Draft', comment: text }); render(); toast(`${edit.name} sent back.`);
        } }));
    }

    return { list, waiting, routes: [[/^\/setup(?:\/status=(\w*))?$/, listPage], [/^\/setup\/([A-Z]{3,6}|new)$/, projectPage], [/^\/setup\/([A-Z]{3,6})\/revisions$/, revisionsPage], [/^\/setup\/([A-Z]{3,6})\/(r0\.[1-9]\d*)$/, revisionPage]] };
  };
})();
