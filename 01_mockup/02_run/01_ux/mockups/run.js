/* SIA mockup, capability 02_run: the list of runs, one run, and two runs compared. All data is invented.
   Shown inside the SIA frame: 00_foundation/mockups/sia/index.html#/runs */
(function () {
  'use strict';
  const { esc, badge, state, toast, dialog } = Shell;
  const today = '25 Dec 2026', V = 'Validated';

  /* A document: type, id, revision, chunks [id, title, status, text], address of its screen */
  const vision = (rev, statuses) => ['Vision', 'SIARAM-VISION-001', rev, [['A', '§1–§4'], ['B', '§5–§7'], ['C', '§8–§9'], ['D', '§10'], ['E', '§11–§16']].map((c, i) => [...c, statuses[i]]), '#/vision'];
  const VISION_A = 'Teams turn an idea into approved documents, one small chunk at a time.';
  const data = { 'AI SDLC Pipe Platform': {
    last: 3,
    runs: [
      { id: 'RUN-003', purpose: 'BRD with one use case per chunk', status: 'Active', started: '18 Dec 2026', by: 'Rajesh V', tokens: 412000, cost: 3.1,
        conf: { profile: 'r0.1, saved 30 Nov 2026', packs: 'DPDP', models: 'r0.2' },
        docs: [vision('r0.4', [V, V, V, V, V]),
          ['Journeys and screens', 'SIARAM-UXJ-PROJECT', 'r0.2', [['UJ-01', 'Set up a project', V], ['UJ-02', 'Archive a project', V]], '#/journeys'],
          ['BRD', 'SIARAM-BRD-PROJECT', 'r0.3', [['A', '§1–§6', 'In review'], ['B', '§7 Set up a project', 'Draft'], ['C', '§7 Archive a project', 'Needs regeneration'], ['D', '§8–§17', 'Not started']], '#/brd']],
        text: { 'Vision A': VISION_A, 'Vision B': 'Success: a chunk is drafted, checked and approved within a day.', 'Vision C': 'Business analysts, architects, reviewers, platform admins.', 'Vision D': '50 people, 50 projects, 20 runs for each project.', 'Vision E': 'Risks: model cost, and answers that look right but are not.',
          'Journeys and screens UJ-01': '1. Enter the title. 2. Choose the domain and the packs. 3. Send it for approval.', 'Journeys and screens UJ-02': '1. Select Archive project. 2. Its run is deactivated. 3. Its records stay.',
          'BRD A': 'Scope: setting up, approving and archiving projects.', 'BRD B': 'A project admin can save an idea with only a title and a code.', 'BRD C': 'A project admin can archive a finished project.' } },
      { id: 'RUN-002', purpose: 'Second try with shorter journeys', status: 'Inactive', started: '9 Dec 2026', by: 'Rajesh V', tokens: 268000, cost: 1.95,
        conf: { profile: 'r0.1, saved 30 Nov 2026', packs: 'DPDP', models: 'r0.1' },
        docs: [vision('r0.3', [V, V, V, V, V]), ['Journeys and screens', 'SIARAM-UXJ-PROJECT', 'r0.1', [['UJ-01', 'Set up a project', 'In review'], ['UJ-02', 'Archive a project', 'Draft']], '#/journeys']],
        text: { 'Vision A': VISION_A, 'Vision B': 'Success: every requirement has a test.', 'Vision C': 'Business analysts, architects, reviewers, platform admins.', 'Vision D': '50 people, 10 projects.', 'Vision E': 'Risks: model cost.',
          'Journeys and screens UJ-01': '1. Enter the title and the customer. 2. Send it for approval.', 'Journeys and screens UJ-02': '1. Select Archive project. 2. Its run is deactivated.' } },
      { id: 'RUN-001', purpose: 'First attempt from the original idea', status: 'Inactive', started: '1 Dec 2026', by: 'Rajesh V', tokens: 74000, cost: 0.52,
        conf: { profile: 'r0.1, saved 30 Nov 2026', packs: 'DPDP', models: 'r0.1' },
        docs: [vision('r0.1', [V, V, 'Draft', 'Not started', 'Not started'])],
        text: { 'Vision A': 'A dashboard that shows the state of a project.', 'Vision B': 'Success: every requirement has a test.', 'Vision C': 'Project admins and reviewers.' } }
    ],
    /* RAM shows what was published last, not what was saved last */
    published: { run: 'RUN-003', at: '24 Dec 2026, 18:30', by: 'Rajesh V', since: 2 },
    events: { 'RUN-003': ['25 Dec 2026, 10:12 · Rajesh V, business analyst · saved BRD chunk B in r0.3', '24 Dec 2026, 18:30 · Rajesh V, project admin · published the run', '24 Dec 2026, 17:40 · Ravi Menon, product owner · validated journey UJ-02'], 'RUN-002': ['18 Dec 2026, 09:05 · Rajesh V, project admin · deactivated the run'], 'RUN-001': ['9 Dec 2026, 14:20 · Rajesh V, project admin · deactivated the run'] }
  } };
  const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const chunksOf = r => r.docs.flatMap(d => d[3]);
  const done = r => chunksOf(r).filter(c => c[2] === V).length;
  const progress = r => chunksOf(r).length ? `${done(r)} of ${chunksOf(r).length}` : 'None yet';

  window.RunScreens = function ({ common, retry, ram, gateNote, now, render, asMember, sample }) {
    let P;
    const use = name => { P = data[name] = data[name] || { last: 0, runs: [], published: null, events: {} }; };
    use(sample);
    const active = () => P.runs.find(r => r.status === 'Active');
    const find = id => P.runs.find(r => r.id === id);
    const log = (r, text) => { (P.events[r.id] = P.events[r.id] || []).unshift(`${today}, 10:30 · Rajesh V, project admin · ${text}`); };
    const populated = () => { document.getElementById('mock').value = 'Populated'; };
    const again = text => { render(); toast(text); };
    const inRam = r => P.published?.run === r.id;
    const touch = () => { if (P.published && active() && inRam(active())) P.published.since++; };
    const activate = r => {
      const old = active();
      if (old) { old.status = 'Inactive'; log(old, 'deactivated the run'); }
      r.status = 'Active'; log(r, 'activated the run');
      again(`${r.id} is active. Publish it to show it in RAM.`);
    };
    const deactivate = r => { r.status = 'Inactive'; log(r, 'deactivated the run'); again(`${r.id} is no longer active.`); };
    const remove = (r, then) => dialog({
      title: `Delete ${r.id}?`, confirm: 'Delete run', danger: true,
      body: `<p>${r.docs.length ? `${plural(r.docs.length, 'document')} and all reviews of this run are deleted, also from the output folder. They cannot be brought back.` : 'This run has no documents yet.'} Its activity and usage records stay, and its number is not used again.</p>`,
      onConfirm: () => { P.runs = P.runs.filter(x => x !== r); then(); toast(`${r.id} deleted.`); }
    });

    /* ---- List ---- */
    function listPage({ state: st }) {
      const page = { crumbs: ['Work', 'Runs'], title: 'Runs', intro: 'A run is one attempt at turning the idea into documents. A project has one active run at a time. RAM shows it once you publish it.', after: v => listEvents(v) };
      page.html = common(st, 'Runs');
      if (page.html) return page;
      const member = asMember(st), add = member ? '' : '<button class="primary" id="new">New run</button>';
      if (st === 'Empty' || !P.runs.length) {
        page.html = state({ title: 'No runs yet', text: member ? 'A project admin starts the first run. Its documents, reviews and activity are then kept together here.' : 'Start a run and say what it is for. Its documents, reviews and activity are kept together.', action: add });
        return page;
      }
      page.actions = `${P.runs.length > 1 ? '<button id="cmp" disabled aria-describedby="cmph">Compare</button>' : ''}${add}`;
      const act = r => member ? '' : r.status === 'Active' ? `<button class="quiet" data-off="${r.id}">Deactivate</button>` : `<button class="quiet" data-on="${r.id}">Activate</button>${inRam(r) ? '' : `<button class="quiet danger" data-del="${r.id}">Delete</button>`}`;
      page.html = `${active() ? '' : `<div class="note warn"><div><b>No run is active.</b> You can read documents, but drafts can only be saved into an active run.${member ? ' Ask a project admin to activate one.' : ''}</div></div>`}<div class="card"><div class="scroll"><table>
        <thead><tr>${P.runs.length > 1 ? '<th><span class="sr">Select to compare</span></th>' : ''}<th>Run</th><th>Purpose</th><th>Status</th><th>Started</th><th>Documents</th><th>Chunks validated</th>${member ? '' : '<th><span class="sr">Actions</span></th>'}</tr></thead>
        <tbody>${P.runs.map(r => `<tr>${P.runs.length > 1 ? `<td><input type="checkbox" data-pick="${r.id}" aria-label="Select ${r.id} to compare"></td>` : ''}
          <td><a href="#/runs/${r.id}"><b>${r.id}</b></a></td><td>${esc(r.purpose)}</td><td>${badge(r.status)}${inRam(r) ? ' <span class="tag">In RAM</span>' : ''}</td><td>${r.started}</td><td class="num">${r.docs.length}</td><td class="num">${progress(r)}</td>${member ? '' : `<td class="act">${act(r)}</td>`}</tr>`).join('')}</tbody></table></div></div>
        <p class="small muted" id="cmph">${P.runs.length > 1 ? 'Select two runs to compare them. ' : ''}${member ? 'A project admin starts, activates, publishes and deletes runs.' : 'A run that is active or shown in RAM cannot be deleted.'}</p>`;
      return page;
    }
    function listEvents(v) {
      retry(v);
      const add = v.querySelector('#new'), old = active();
      if (add) add.onclick = () => dialog({
        title: 'New run', confirm: 'Start run',
        body: `<div class="field"><label for="purpose">What is this run for?</label><input id="purpose" name="purpose" maxlength="200" aria-describedby="ph"><span class="hint" id="ph">One line, up to 200 characters.</span></div><p class="small muted">The run starts empty, with the configuration in force now.${old ? ` ${old.id} is active and will be deactivated. Nothing in it is lost.` : ''}</p>`,
        onConfirm: (f, d) => {
          const purpose = f.get('purpose').trim();
          if (!purpose) { const i = d.querySelector('#purpose'), h = d.querySelector('#ph'); i.setAttribute('aria-invalid', 'true'); h.className = 'fail'; h.textContent = 'Say what the run is for.'; i.focus(); return false; }
          const r = { id: 'RUN-' + String(++P.last).padStart(3, '0'), purpose, status: 'Active', started: today, by: 'Rajesh V', tokens: 0, cost: 0, conf: now(), docs: [], text: {} };
          if (old) { old.status = 'Inactive'; log(old, 'deactivated the run'); }
          P.runs.unshift(r); log(r, 'started the run'); populated();
          again(`${r.id} started. Publish it to show it in RAM.`);
        }
      });
      const picks = [...v.querySelectorAll('[data-pick]')], cmp = v.querySelector('#cmp'), chosen = () => picks.filter(x => x.checked).map(x => x.dataset.pick).sort();
      picks.forEach(p => { p.onchange = () => { const n = chosen().length; cmp.disabled = n !== 2; picks.forEach(x => { x.disabled = n === 2 && !x.checked; }); }; });
      if (cmp) cmp.onclick = () => { location.hash = `#/runs/compare/${chosen().join('/')}`; };
      v.querySelectorAll('[data-on]').forEach(b => { b.onclick = () => activate(find(b.dataset.on)); });
      v.querySelectorAll('[data-off]').forEach(b => { b.onclick = () => deactivate(find(b.dataset.off)); });
      v.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => remove(find(b.dataset.del), render); });
    }

    /* ---- One run ---- */
    const PARTS = [['profile', 'Project profile'], ['packs', 'Compliance packs'], ['models', 'Models and routing']];
    function runPage({ params: [id], state: st }) {
      const r = find(id);
      if (!r) return null;
      const page = { crumbs: ['Work', ['Runs', '#/runs'], id], title: id, intro: esc(r.purpose), after: v => runEvents(v, r, st) };
      page.html = common(st, id);
      if (page.html) return page;
      const on = r.status === 'Active', member = asMember(st), out = inRam(r), docs = st === 'Empty' ? [] : r.docs, conf = now();
      const changed = PARTS.filter(([k]) => conf[k] !== r.conf[k]);
      const link = ram.url && out ? `<a class="btn" href="${ram.url}#/runs/${id}">Open in RAM</a>` : '';
      const off = !docs.length || (out && !P.published.since);
      page.actions = link + (member ? '' : on ? `<button id="off">Deactivate</button><button class="primary" id="publish" ${off ? 'disabled' : ''} aria-describedby="pub">Publish</button>` : `${out ? '' : '<button class="danger" id="del">Delete run</button>'}<button class="primary" id="on">Activate</button>`);
      const pub = P.published && out ? `${P.published.at}, by ${esc(P.published.by)} · ${P.published.since ? `${plural(P.published.since, 'change')} since` : 'no changes since'}` : `Not published yet${P.published ? `. RAM shows ${P.published.run}` : ''}${on && !docs.length ? '. There is nothing to publish before the first document is saved' : ''}`;
      const chunk = (c, href) => { const body = `<b>${c[0]}</b><span class="small muted">${c[1]}</span>${badge(c[2])}`; return on ? `<a class="chunk" href="${href}${href === '#/brd' ? '/B' : ''}">${body}</a>` : `<div class="chunk">${body}</div>`; };
      page.html = `${on ? gateNote(st) : `<div class="note info"><div><b>This run is not active.</b> Its documents can be read, not changed.${out ? ' RAM still shows it until another run is published.' : ''}</div></div>`}
        ${st === 'Publish failed' && on ? `<div class="note bad" role="alert"><div><b>${id} was not published.</b> The records could not be written. ${P.published ? `RAM still shows ${P.published.run} from ${P.published.at}.` : 'RAM shows nothing yet.'}</div><button data-again>Try again</button></div>` : ''}
        ${on && changed.length ? '<div class="note warn"><div><b>The configuration changed after this run started.</b> New prompts use the latest one. Saved drafts keep what they were built with.</div></div>' : ''}
        <div class="card"><dl class="kv"><dt>Status</dt><dd>${badge(r.status)}</dd><dt>Started</dt><dd>${r.started}, by ${esc(r.by)}</dd><dt>Chunks validated</dt><dd class="num">${docs.length ? progress(r) : 'None yet'}</dd><dt>Last published</dt><dd id="pub">${pub}</dd></dl></div>
        ${docs.length ? docs.map(([type, code, rev, chunks, href]) => `<section class="card"><h2>${type} <span class="tag mono">${code}</span> <span class="tag">${rev}</span> <a class="small" href="#/runs/${id}/read/${code}">Read<span class="sr"> ${type} of ${id}</span></a></h2><div class="chunks">${chunks.map(c => chunk(c, href)).join('')}</div></section>`).join('')
          : state(on ? { title: 'No documents yet', text: 'Documents appear here once the first draft is saved. The vision canvas is the first step.', action: '<a class="btn primary" href="#/vision">Open the vision canvas</a>' } : { title: 'No documents in this run', text: 'Nothing was saved in it.' })}
        <section class="card"><h2>Configuration</h2><div class="scroll"><table><thead><tr><th>Part</th><th>When the run started</th><th>Now</th><th>Result</th></tr></thead><tbody>${PARTS.map(([k, n]) => `<tr><td>${n}</td><td>${esc(r.conf[k])}</td><td>${esc(conf[k])}</td><td>${conf[k] === r.conf[k] ? '<span class="muted">Same</span>' : '<b>Changed</b>'}</td></tr>`).join('')}</tbody></table></div></section>
        <section class="card"><h2>Recent activity</h2><ul class="list small">${(P.events[id] || []).slice(0, 8).map(e => `<li>${esc(e)}</li>`).join('')}</ul><p class="small" style="margin-top:8px"><a href="#/activity">All activity</a></p></section>`;
      return page;
    }
    function runEvents(v, r, st) {
      retry(v);
      const on = (id, fn) => { const b = v.querySelector(id); if (b) b.onclick = fn; };
      on('#on', () => activate(r)); on('#off', () => deactivate(r));
      on('#del', () => remove(r, () => { location.hash = '#/runs'; }));
      const publish = () => {
        const drafts = chunksOf(r).filter(c => c[2] !== V && c[2] !== 'Not started').length, other = P.published && !inRam(r) ? ` It replaces ${P.published.run} there.` : '';
        dialog({
          title: `Publish ${r.id}?`, confirm: 'Publish',
          body: `<p>RAM will show this run as it is now: ${plural(r.docs.length, 'document')}, ${progress(r)} chunks validated.${other}</p>${drafts ? `<p>${plural(drafts, 'chunk')} not validated yet ${drafts === 1 ? 'is' : 'are'} included and marked with ${drafts === 1 ? 'its' : 'their'} status.</p>` : ''}`,
          onConfirm: () => {
            if (st === 'Publish failed') return v.querySelector('[role=alert]').scrollIntoView({ block: 'center' });
            P.published = { run: r.id, at: `${today}, 10:30`, by: 'Rajesh V', since: 0 }; log(r, 'published the run'); again(`${r.id} published.`);
          }
        });
      };
      on('#publish', publish); on('[data-again]', publish);
    }

    /* ---- One document, to read. Also in an inactive run ---- */
    function readPage({ params: [id, code], state: st }) {
      const r = find(id), d = r?.docs.find(x => x[1] === code);
      if (!d) return null;
      const page = { crumbs: ['Work', ['Runs', '#/runs'], [id, `#/runs/${id}`], d[0]], title: d[0], intro: `${code} ${d[2]} · ${id}. To read only.`, after: retry };
      page.html = common(st === 'Empty' ? '' : st, d[0]) || `<section class="card">${d[3].map(([c, title, s]) => `<h2>${c}: ${esc(title)} ${badge(s)}</h2><p style="margin:8px 0 20px">${r.text[`${d[0]} ${c}`] ? esc(r.text[`${d[0]} ${c}`]) : '<span class="muted">No text yet</span>'}</p>`).join('')}</section><a class="btn" href="#/runs/${id}">Back to ${id}</a>`;
      return page;
    }

    /* ---- Two runs side by side: the lower number on the left ---- */
    function comparePage({ params: [x, y], state: st }) {
      const a = find(x), b = find(y);
      if (!a || !b || a === b) return null;
      const page = { crumbs: ['Work', ['Runs', '#/runs'], 'Compare'], title: `Compare ${x} and ${y}`, intro: 'Nothing is changed here.', after: compareEvents };
      page.html = common(st === 'Empty' ? '' : st, 'The comparison');
      if (page.html) return page;
      const cost = r => r.tokens ? `${r.tokens.toLocaleString('en-GB')} tokens, $${r.cost.toFixed(2)}` : 'Not measured yet';
      const facts = [['Purpose', r => esc(r.purpose)], ['Status', r => badge(r.status) + (inRam(r) ? ' <span class="tag">In RAM</span>' : '')], ['Started', r => r.started], ['Documents', r => r.docs.length], ['Chunks validated', progress], ['Usage', cost], ...PARTS.map(([k, n]) => [n, r => esc(r.conf[k])])];
      const types = [...new Set([...a.docs, ...b.docs].map(d => d[0]))];
      let same = 0, different = 0, only = 0;
      const docs = types.map(type => {
        const A = a.docs.find(d => d[0] === type), B = b.docs.find(d => d[0] === type), ids = [...new Map([...(A?.[3] || []), ...(B?.[3] || [])].map(c => [c[0], c[1]]))];
        const cell = d => d ? `${esc(d[1])} ${d[2]}` : 'not in this run';
        return `<section class="card"><h2>${type}</h2><p class="small muted" style="margin-bottom:8px">${x}: ${cell(A)} · ${y}: ${cell(B)}</p>${ids.map(([id, title]) => {
          const c = [A, B].map(d => d?.[3].find(k => k[0] === id)), t = [a, b].map(r => r.text[`${type} ${id}`]);
          const kind = t[0] && t[1] ? (t[0] === t[1] ? 'Same text' : 'Different text') : t[0] || t[1] ? `Text only in ${t[0] ? x : y}` : 'No text to compare';
          if (kind === 'Same text') same++; else if (kind === 'Different text') different++; else if (t[0] || t[1]) only++;
          const col = (r, i) => `<div><p class="row small"><b>${r.id}</b>${c[i] ? badge(c[i][2]) : '<span class="muted">Not in this run</span>'}</p><p>${t[i] ? esc(t[i]) : '<span class="muted">No text</span>'}</p></div>`;
          return `<details class="diff" data-kind="${kind === 'Same text' ? 'same' : 'other'}"><summary><b>${id}</b> ${esc(title)} <span class="tag">${kind}</span></summary><div class="two">${col(a, 0)}${col(b, 1)}</div></details>`;
        }).join('')}</section>`;
      }).join('');
      page.html = `<div class="card"><div class="scroll"><table><thead><tr><th>At a glance</th><th><a href="#/runs/${x}">${x}</a></th><th><a href="#/runs/${y}">${y}</a></th></tr></thead><tbody>${facts.map(([n, f]) => `<tr><th scope="row">${n}</th><td>${f(a)}</td><td>${f(b)}</td></tr>`).join('')}</tbody></table></div></div>
        ${types.length ? `<div class="row" style="margin-bottom:12px"><span><b>Chunks:</b> ${different} different, ${same} the same, ${only} only in one run.</span><label class="pick"><input type="checkbox" id="diffonly"><span>Hide chunks with the same text</span></label></div>${docs}` : state({ title: 'Nothing to compare yet', text: 'Neither run has a document.', action: '<a class="btn" href="#/runs">Back to runs</a>' })}`;
      return page;
    }
    function compareEvents(v) {
      retry(v);
      const f = v.querySelector('#diffonly');
      if (f) f.onchange = () => v.querySelectorAll('[data-kind=same]').forEach(d => { d.hidden = f.checked; });
    }

    /* An archived project has no active run */
    const stop = name => (data[name]?.runs || []).forEach(r => { if (r.status === 'Active') r.status = 'Inactive'; });
    return { use, active, touch, stop, routes: [[/^\/runs$/, listPage], [/^\/runs\/(RUN-\d{3,})$/, runPage], [/^\/runs\/(RUN-\d{3,})\/read\/([A-Z0-9-]+)$/, readPage], [/^\/runs\/compare\/(RUN-\d{3,})\/(RUN-\d{3,})$/, comparePage]] };
  };
})();
