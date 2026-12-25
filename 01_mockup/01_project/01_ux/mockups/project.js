/* SIA mockup, capability 01_project: the project list and the setup of one project. All data is invented.
   Shown inside the SIA frame: 00_foundation/mockups/sia/index.html#/setup */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog, saveBar, setDirty, isDirty } = Shell;

  /* From the old sia/admin/domains.yaml. Managed in 08_configuration later. "words" is sample data for the suggestion. */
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
    ISO27001: ['ISO/IEC 27001 (information security)'], TOGAF: ['TOGAF (architecture)'], SAFE: ['SAFe (agile delivery)']
  };
  const GENERAL = ['ISO27001', 'TOGAF', 'SAFE'];
  const GAPS = {
    healthcare: 'HIPAA covers the United States only. There is no pack yet for health rules of other regions.',
    banking: 'There is no pack yet for payments regulation, prudential rules or local banking rules.',
    insurance: 'There is no pack yet for insurance regulation.',
    retail: 'There is no pack yet for consumer protection and e-commerce rules.',
    public: 'There is no pack yet for government security baselines or records law.',
    manufacturing: 'There is no pack yet for quality management or functional safety standards.',
    travel: 'There is no pack yet for travel and hospitality rules.',
    other: 'SIA can only suggest from the packs it holds.'
  };

  const list = [
    { code: 'LLN', name: 'Library Loans', about: 'Members of a public library borrow, renew and return books, and staff see what is overdue.', customer: 'Northfield Library Service',
      primary: 'public', other: '', secondary: 'education', subs: ['Citizen services', 'Records'], moreSubs: '', regions: ['UK'], data: ['personal'], packs: ['GDPR', 'WCAG'], off: [],
      repo: 'D:\\Apps\\library-loans', out: 'D:\\Apps\\library-loans\\sia', checked: true, status: 'Approved', rev: 'r0.3', approved: 'r0.1', docs: 3, saved: '22 Dec 2026, Asha Nair' },
    { code: 'CBK', name: 'Clinic Booking', about: 'Patients book, move and cancel appointments at a clinic, and doctors see their day.', customer: 'Riverside Clinic',
      primary: 'healthcare', other: '', secondary: '', subs: ['Clinical records'], moreSubs: '', regions: ['US'], data: ['personal', 'health'], packs: ['HIPAA', 'WCAG'], off: [],
      repo: 'D:\\Apps\\clinic-booking', out: 'D:\\Apps\\clinic-booking\\sia', checked: true, status: 'In review', rev: 'r0.1', approved: '', docs: 0, saved: '24 Dec 2026, Asha Nair', sent: '24 Dec 2026' }
  ];
  const blank = () => ({ code: '', name: '', about: '', customer: '', primary: '', other: '', secondary: '', subs: [], moreSubs: '', regions: [], data: [], packs: [], off: [], repo: '', out: '', checked: false, status: 'Draft', rev: 'r0.1', approved: '', docs: 0, saved: '' });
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
    if (!full(p.repo)) r.push(['Blocking', 'Application repository: enter the full path, for example D:\\Apps\\library-loans.']);
    else if (/\\PMSv2\b/i.test(p.repo)) r.push(['Blocking', 'Application repository: this is the folder of the platform. Choose the folder of the application.']);
    else if (list.some(x => x.code !== p.code && x.repo.toLowerCase() === p.repo.toLowerCase())) r.push(['Blocking', 'Application repository: another project already uses this folder.']);
    else if (problem) r.push(['Blocking', 'Application repository: the SIA server cannot reach this folder. Check that it exists and that the server may read it.']);
    else r.push(['Passed', 'Application repository: found. SIA may only read it.']);
    if (!full(p.out)) r.push(['Blocking', 'SIA output folder: enter the full path.']);
    else if (p.out.toLowerCase() === p.repo.toLowerCase()) r.push(['Blocking', 'SIA output folder: choose a folder of its own, for example a sia folder inside the repository.']);
    else r.push(['Passed', 'SIA output folder: SIA can write here, and nowhere else.']);
    return r;
  }
  const missing = p => [[p.about, 'a short description'], [p.customer, 'the customer'], [p.primary && (p.primary !== 'other' || p.other), 'the primary domain'], [p.regions.length, 'at least one region'], [p.data.length, 'the sensitive data types, or "None of these"'], [p.checked, 'a passed folder check']].filter(x => !x[0]).map(x => x[1]);

  window.ProjectScreens = function ({ common: shared, retry, noProject, asAdmin, render }) {
    const common = (st, what) => st === 'No permission' ? state({ title: 'This area is for project admins', text: 'Your role is team member. Ask a project admin to make the change or to give you access.', action: '<a class="btn" href="#/runs">Back to runs</a>' }) : shared(st, what);
    const seen = st => noProject(st) ? list.filter(p => p.status !== 'Approved') : list;

    /* ---- List ---- */
    function listPage({ state: st }) {
      const page = { crumbs: ['Configuration', 'Project setup'], title: 'Project setup', intro: 'One project is one application. It appears in the project list once a platform admin approves it.', after: retry };
      page.html = common(st, 'Projects');
      if (page.html) return page;
      const add = '<a class="btn primary" href="#/setup/new">New project</a>';
      if (st === 'Empty') { page.html = state({ title: 'No projects yet', text: 'Start with the title of your idea. Everything else can be filled in later.', action: add }); return page; }
      page.actions = add;
      const rows = seen(st), n = waiting();
      page.html = `${asAdmin(st) && n ? `<div class="note info"><div><b>${n} project${n > 1 ? 's are' : ' is'} waiting for your approval.</b></div></div>` : ''}
        <div class="card"><div class="scroll"><table><thead><tr><th>Project</th><th>Code</th><th>Customer</th><th>Domain</th><th>Status</th><th>Revision</th><th>Last saved</th></tr></thead>
        <tbody>${rows.map(p => `<tr><td><a href="#/setup/${p.code}"><b>${esc(p.name)}</b></a></td><td><span class="mono">${p.code}</span></td><td>${esc(p.customer) || '<span class="muted">Not entered yet</span>'}</td><td>${p.primary ? esc(DOMAINS[p.primary][0]) : '<span class="muted">Not chosen yet</span>'}</td><td>${badge(p.status)}</td><td>${p.rev}</td><td>${esc(p.saved)}</td></tr>`).join('')}</tbody></table></div></div>`;
      return page;
    }
    const waiting = () => list.filter(p => p.status === 'In review').length;

    /* ---- One project ---- */
    let edit = null, key = '', folders = null;
    const opt = (map, chosen, none) => `<option value="">${none}</option>` + Object.entries(map).map(([id, n]) => `<option value="${id}" ${id === chosen ? 'selected' : ''}>${esc(Array.isArray(n) ? n[0] : n)}</option>`).join('');
    const ticks = (name, map, on) => `<div class="ticks">${Object.entries(map).map(([id, n]) => `<label><input type="checkbox" name="${name}" value="${esc(id)}" ${on.includes(id) ? 'checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div>`;

    function hintHtml() {
      const s = suggestDomains(edit);
      if (!edit.name && !edit.about) return '<p class="muted small">Enter a title and a description to get a suggestion.</p>';
      if (!s.length) return '<p class="muted small">No suggestion: the text does not point to a known domain. Choose one below.</p>';
      const same = s[0].id === edit.primary && (s[1]?.id || '') === edit.secondary;
      return `<div class="note info" style="margin-bottom:12px"><div><b>Suggested: ${s.map((x, i) => `${esc(DOMAINS[x.id][0])} (${i ? 'secondary' : 'primary'})`).join(', ')}.</b> The text mentions ${s.flatMap(x => x.hits).map(h => `"${h}"`).join(', ')}.</div>${same ? '<span>In use</span>' : '<button type="button" id="use">Use suggestion</button>'}</div>`;
    }
    function subsHtml() {
      const names = [...new Set([edit.primary, edit.secondary].filter(Boolean).flatMap(d => DOMAINS[d][1]))];
      return names.length ? `<fieldset class="plain"><legend>Sub-domains</legend>${ticks('subs', Object.fromEntries(names.map(n => [n, n])), edit.subs)}</fieldset>` : '';
    }
    function packsHtml() {
      const s = suggestPacks(edit), ids = s.map(x => x.id), kept = edit.packs.filter(id => !ids.includes(id) && !GENERAL.includes(id));
      const line = (id, text, tag = '') => `<label class="pick"><input type="checkbox" name="packs" value="${id}" ${edit.packs.includes(id) ? 'checked' : ''}><span><b>${esc(PACKS[id][0])}</b> ${tag}<br><span class="muted small">${esc(text)}</span></span></label>`;
      const gaps = [edit.primary, edit.secondary].filter(d => GAPS[d]).map(d => GAPS[d]);
      return `<h3>Suggested for this project</h3>${s.length ? s.map(x => line(x.id, x.reason, x.check ? '<span class="tag">check the region</span>' : '')).join('') : '<p class="muted small">Nothing yet. Choose a domain, a region and the data types first.</p>'}
        ${kept.length ? `<h3 style="margin-top:12px">Chosen earlier, no longer suggested</h3>${kept.map(id => line(id, 'Remove the tick if it does not apply any more.')).join('')}` : ''}
        <h3 style="margin-top:12px">For any project</h3>${GENERAL.map(id => line(id, 'Not tied to a domain or a region.')).join('')}
        ${gaps.length ? `<div class="note warn" style="margin:12px 0 0"><div><b>Not covered by a pack.</b> ${gaps.map(esc).join(' ')} Ask the compliance owner.</div></div>` : ''}`;
    }
    /* Suggested packs are ticked, unless the person removed the tick before */
    function refreshPacks(p) {
      const saved = list.find(x => x.code === p.code)?.packs || [], ids = suggestPacks(p).map(x => x.id);
      p.packs = p.packs.filter(id => ids.includes(id) || saved.includes(id) || GENERAL.includes(id));
      ids.forEach(id => { if (!p.packs.includes(id) && !p.off.includes(id)) p.packs.push(id); });
    }

    function projectPage({ params: [code], state: st }) {
      const fresh = code === 'new', saved = fresh ? blank() : seen(st).find(p => p.code === code);
      if (!saved) return null;
      const title = fresh ? 'New project' : saved.name;
      const page = { crumbs: ['Configuration', ['Project setup', '#/setup'], title], title, after: v => events(v, st, fresh) };
      page.html = common(st, title);
      if (page.html) return page;
      if (key !== code || !isDirty()) { edit = structuredClone(saved); key = code; folders = null; setDirty(false); }
      const p = edit, locked = p.status === 'In review', admin = asAdmin(st);
      if (!fresh) page.intro = `<span class="row">${badge(p.status)}<span>${p.code} ${p.rev}${p.approved ? ` · approved in ${p.approved}` : ''} · saved ${esc(p.saved)}</span></span>`;
      const need = missing(p);
      const top = locked
        ? (admin ? `<div class="note info"><div><b>Asha Nair, project admin, sent this project for approval on ${p.sent}.</b> Approving adds it to the project list.</div><button id="back">Send back</button><button id="approve" class="primary">Approve project</button></div>`
          : `<div class="note info"><div><b>Waiting for a platform admin since ${p.sent}.</b> The project cannot be changed until it is approved or you withdraw it.</div><button id="withdraw">Withdraw</button></div>`)
        : p.comment ? `<div class="note bad"><div><b>Sent back by Meera Shah, platform admin.</b> ${esc(p.comment)}</div></div>` : '';
      page.html = `${top}${st === 'Save failed' ? '<div class="note bad" role="alert"><div><b>The project was not saved.</b> The SIA server did not answer. What you typed is still on this page.</div><button data-retry>Try again</button></div>' : ''}
        <form id="pf" novalidate><fieldset class="plain" ${locked ? 'disabled' : ''}><span class="sr">Project details</span>
        <section class="card"><h2>1. Your idea</h2>
          <div class="field"><label for="name">Title</label><input id="name" name="name" maxlength="80" value="${esc(p.name)}" aria-describedby="nameh"><span class="hint" id="nameh">Up to 80 characters. It appears in the project list and in every prompt.</span></div>
          <div class="field"><label for="about">Short description</label><textarea id="about" name="about" maxlength="500" style="min-height:76px" aria-describedby="abouth">${esc(p.about)}</textarea><span class="hint" id="abouth">Who does what with it, in one or two sentences.</span></div>
          <div class="two"><div class="field"><label for="customer">Customer</label><input id="customer" name="customer" maxlength="80" value="${esc(p.customer)}" aria-describedby="custh"><span class="hint" id="custh">Used in the usage log.</span></div>
          <div class="field"><label for="code">Project code</label><input id="code" name="code" class="mono" maxlength="3" value="${esc(p.code)}" ${p.docs || !fresh ? 'disabled' : ''} aria-describedby="codeh"><span class="hint" id="codeh">${fresh ? 'Three letters. Suggested from the title. It cannot be changed after the first save.' : 'Every document id starts with it. It cannot be changed.'}</span></div></div></section>
        <section class="card"><h2>2. Business domain</h2><div id="hint" aria-live="polite">${hintHtml()}</div>
          <div class="two"><div class="field"><label for="primary">Primary domain</label><select id="primary" name="primary">${opt(DOMAINS, p.primary, 'Choose a domain')}</select></div>
          <div class="field"><label for="secondary">Secondary domain (optional)</label><select id="secondary" name="secondary">${opt(DOMAINS, p.secondary, 'None')}</select></div></div>
          <div class="field" id="otherf" ${p.primary === 'other' ? '' : 'hidden'}><label for="other">Describe the domain</label><input id="other" name="other" maxlength="80" value="${esc(p.other)}"></div>
          <div id="subs">${subsHtml()}</div>
          <div class="field"><label for="moreSubs">Other sub-domains (optional)</label><input id="moreSubs" name="moreSubs" maxlength="200" value="${esc(p.moreSubs)}"></div></section>
        <section class="card"><h2>3. Regions, data and compliance</h2>
          <fieldset class="plain"><legend>Where will it be used?</legend>${ticks('regions', REGIONS, p.regions)}</fieldset>
          <fieldset class="plain"><legend>Which sensitive data will it hold?</legend>${ticks('data', DATA, p.data)}</fieldset>
          <fieldset class="plain"><legend>Compliance packs</legend><p class="muted small" style="margin-bottom:8px">The rules of the chosen packs are added to the prompts. The packs are checklists, not legal advice.</p><div id="packs">${packsHtml()}</div></fieldset></section>
        <section class="card"><h2>4. Folders</h2><p class="muted small" style="margin-bottom:12px">Entered once. These are folders on the computer where the SIA server runs.</p>
          <div class="field"><label for="repo">Application repository</label><input id="repo" name="repo" class="mono" value="${esc(p.repo)}" aria-describedby="repoh"><span class="hint" id="repoh">Each application has its own repository, for example D:\\Apps\\library-loans.</span></div>
          <div class="field"><label for="out">SIA output folder</label><input id="out" name="out" class="mono" value="${esc(p.out)}" aria-describedby="outh"><span class="hint" id="outh">SIA writes its documents here and nowhere else.</span></div>
          <button type="button" id="check">Check folders</button><div id="fold" aria-live="polite" style="margin-top:12px">${foldersHtml()}</div></section></fieldset></form>
        ${fresh ? '' : `<section class="card"><h2>Configuration in force</h2><dl class="kv"><dt>Project profile</dt><dd>${p.rev}, saved ${esc(p.saved)}</dd><dt>Compliance packs</dt><dd>${p.packs.map(esc).join(', ') || 'None chosen'}</dd><dt>Models and routing</dt><dd>r0.2, platform</dd></dl><p class="muted small" style="margin-top:8px">A run records this when it starts, and warns when it has changed since.</p></section>`}
        ${locked ? '' : saveBar({ rev: p.rev, locked: p.rev === p.approved, because: 'it was approved' })}
        ${locked || p.status === 'Approved' ? '' : `<section class="card" id="sendbox">${sendHtml(need, fresh)}</section>`}`;
      return page;
    }
    const foldersHtml = () => folders ? `<ul class="checks">${folders.map(([s, t]) => `<li>${badge(s)}<span>${esc(t)}</span></li>`).join('')}</ul>` : edit.checked ? `<ul class="checks"><li>${badge('Passed')}<span>Both folders were checked when the project was last saved.</span></li></ul>` : '<p class="muted small">Not checked yet.</p>';
    const sendHtml = (need, fresh) => `<h2>Send for approval</h2><p class="small" style="margin-bottom:12px">${need.length ? `Still needed: ${need.join(', ')}.` : isDirty() || fresh ? 'Everything is filled in. Save first, then send.' : 'Everything is filled in and saved. A platform admin approves the project.'}</p><button id="send" ${need.length || isDirty() || fresh ? 'disabled' : ''}>Send for approval</button>`;

    function events(v, st, fresh) {
      retry(v);
      const q = s => v.querySelector(s), on = (s, fn) => { const b = q(s); if (b) b.onclick = fn; }, form = q('#pf');
      if (!form) return;
      const stored = () => list.find(p => p.code === key);
      const send = () => { const b = q('#sendbox'); if (b) { b.innerHTML = sendHtml(missing(edit), fresh); on('#send', askSend); } };
      const domain = () => { q('#hint').innerHTML = hintHtml(); q('#otherf').hidden = edit.primary !== 'other'; q('#subs').innerHTML = subsHtml(); refreshPacks(edit); q('#packs').innerHTML = packsHtml(); on('#use', use); };
      const use = () => {
        const s = suggestDomains(edit);
        edit.primary = s[0].id; edit.secondary = s[1]?.id || '';
        q('#primary').value = edit.primary; q('#secondary').value = edit.secondary;
        setDirty(true); domain(); send(); q('#primary').focus();
      };
      on('#use', use);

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
          if (n === 'repo' || n === 'out') { edit.checked = false; folders = null; q('#fold').innerHTML = foldersHtml(); }
        }
        f.removeAttribute('aria-invalid'); setDirty(true); send();
      };
      on('#check', () => { edit.repo = edit.repo.trim(); edit.out = edit.out.trim(); folders = checkFolders(edit, st === 'Folder problem'); edit.checked = folders.every(r => r[0] === 'Passed'); setDirty(true); q('#fold').innerHTML = foldersHtml(); send(); });

      const wrong = (id, text) => { const i = q('#' + id), h = q(`#${id}h`); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = text; i.focus(); };
      v.querySelectorAll('[data-save]').forEach(b => { b.onclick = () => {
        edit.name = edit.name.trim();
        if (!edit.name) return wrong('name', 'Give your idea a title.');
        if (list.some(p => p.code !== key && p.name.toLowerCase() === edit.name.toLowerCase())) return wrong('name', 'Another project already has this title.');
        if (fresh && edit.code.length !== 3) return wrong('code', 'Enter three letters.');
        if (fresh && list.some(p => p.code === edit.code)) return wrong('code', 'Another project already uses this code.');
        if (st === 'Save failed') return document.querySelector('[role=alert]').scrollIntoView({ block: 'center' });
        const old = stored(), rev = b.dataset.save;
        edit.rev = fresh ? 'r0.1' : rev; edit.saved = `${today}, ${asAdmin(st) ? 'Meera Shah' : 'Asha Nair'}`;
        if (fresh) list.push(structuredClone(edit)); else Object.assign(old, structuredClone(edit));
        setDirty(false);
        toast(fresh ? `${edit.name} saved in r0.1.` : old && rev !== q('.save').dataset.was ? `Saved as ${rev}.` : `Saved in ${rev}.`);
        if (fresh) location.hash = `#/setup/${edit.code}`; else render();
      }; });
      if (q('.save')) q('.save').dataset.was = edit.rev;
      if (fresh && q('.save')) { q('#why').textContent = 'Only the title is needed to save. Saving starts r0.1.'; const extra = v.querySelectorAll('[data-save]')[1]; extra.hidden = true; }

      const askSend = () => dialog({ title: `Send ${edit.name} for approval?`, confirm: 'Send for approval', body: '<p>A platform admin checks it. You cannot change it while it is in review, but you can withdraw it.</p>', onConfirm: () => { Object.assign(stored(), { status: 'In review', sent: today, comment: '' }); render(); toast(`${edit.name} sent for approval.`); } });
      on('#send', askSend);
      on('#withdraw', () => { stored().status = 'Draft'; render(); toast(`${edit.name} withdrawn. You can change it again.`); });
      on('#approve', () => dialog({ title: `Approve ${edit.name}?`, confirm: 'Approve project', body: `<p>It appears in the project list of SIA. RAM shows it after the first publish. ${edit.rev} is locked.</p>`, onConfirm: () => { Object.assign(stored(), { status: 'Approved', approved: edit.rev }); render(); toast(`${edit.name} approved. It is now in the project list.`); } }));
      on('#back', () => dialog({ title: `Send ${edit.name} back?`, confirm: 'Send back',
        body: '<div class="field"><label for="cm">What has to change?</label><textarea id="cm" name="cm" aria-describedby="cmh"></textarea><span class="hint" id="cmh">The project admin sees this on the project page.</span></div>',
        onConfirm: (f, d) => {
          const text = f.get('cm').trim();
          if (!text) { const i = d.querySelector('#cm'), h = d.querySelector('#cmh'); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Say what has to change.'; i.focus(); return false; }
          Object.assign(stored(), { status: 'Draft', comment: text }); render(); toast(`${edit.name} sent back.`);
        } }));
    }

    return { list, waiting, routes: [[/^\/setup$/, listPage], [/^\/setup\/([A-Z]{3}|new)$/, projectPage]] };
  };
})();
